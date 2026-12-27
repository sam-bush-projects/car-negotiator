// The monthly limit on MarketCheck calls. The only copy of the rule.
// It stores the quota count and its reset time, and nothing else from a reply.

/** Calls held back from MarketCheck's free plan: at this many left, searching stops. */
const MIN_CALLS_LEFT = 50;
const KEY = "marketcheck-quota";
const DAY_MS = 86_400_000;

/** A Cloudflare KV binding fits this. */
export type BudgetStore = {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
};

export type MonthlyBudget = {
  /** Rejects with `MonthlyLimitError` at the limit, or another error if the store can't be read. */
  check(): Promise<void>;
  /** Saves the count from a MarketCheck reply's headers. Never rejects. */
  record(headers: Headers): Promise<void>;
};

export class MonthlyLimitError extends Error {}

type Quota = { remaining: number; resetAt: string };

function readQuota(saved: string | null): Quota | null {
  try {
    const value = JSON.parse(saved ?? "null") as Partial<Quota> | null;
    const { remaining, resetAt } = value ?? {};
    return typeof remaining === "number" && typeof resetAt === "string"
      ? { remaining, resetAt }
      : null;
  } catch {
    return null;
  }
}

/**
 * The start of next month in UTC, or MarketCheck's own reset time when it is ahead and at most
 * a day later (its time zone). A wrong time further ahead would block every search until then.
 */
function resetTime(header: string | null, now: Date): Date {
  const nextMonth = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1);
  const reset = Date.parse(header ?? "");
  return new Date(reset > now.getTime() && reset <= nextMonth + DAY_MS ? reset : nextMonth);
}

export function monthlyBudget(store: BudgetStore, now = () => new Date()): MonthlyBudget {
  return {
    async check() {
      const quota = readQuota(await store.get(KEY));
      if (quota && quota.remaining <= MIN_CALLS_LEFT && now() < new Date(quota.resetAt)) {
        throw new MonthlyLimitError();
      }
    },
    async record(headers) {
      // `Number("")` is 0, so only digits count.
      const remaining = headers.get("Quota-Remaining") ?? "";
      if (!/^\d+$/.test(remaining)) {
        // Without this header the limit can't work, so say it.
        console.error("price-check: MarketCheck sent no call count");
        return;
      }
      const resetAt = resetTime(headers.get("Quota-Reset-Time"), now()).toISOString();
      try {
        await store.put(KEY, JSON.stringify({ remaining: Number(remaining), resetAt }));
      } catch {
        // MarketCheck itself blocks calls past its limit, so the search goes on.
        console.error("price-check: the call count could not be saved");
      }
    },
  };
}
