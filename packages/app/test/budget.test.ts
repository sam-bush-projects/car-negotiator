import { readFileSync } from "node:fs";
import { inspect } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { monthlyBudget } from "../src/budget.js";
import { handlePriceCheck } from "../src/handler.js";
import { marketCheckSearch } from "../src/marketcheck.js";

const reply = readFileSync(
  new URL("fixtures/marketcheck/corolla-search.json", import.meta.url),
  "utf8",
);
const corolla = {
  make: "Toyota",
  model: "Corolla",
  trim: "LE",
  year: "2025",
  miles: "45141",
  zip: "84058",
};
const RESET = "2027-01-01T06:00:00Z";

/** MarketCheck's quota headers. An undefined one is not sent. */
const quota = (remaining?: string, reset?: string): Record<string, string> => ({
  ...(remaining === undefined ? {} : { "Quota-Remaining": remaining }),
  ...(reset === undefined ? {} : { "Quota-Reset-Time": reset }),
});

/** The app with a made-up store and clock. `submit` says what MarketCheck would reply. */
function app() {
  const data = new Map<string, string>();
  const clock = { now: "2026-12-27T12:00:00Z" };
  const store = {
    get: (key: string): Promise<string | null> => Promise.resolve(data.get(key) ?? null),
    put: (key: string, value: string): Promise<void> => {
      data.set(key, value);
      return Promise.resolve();
    },
  };
  const budget = monthlyBudget(store, () => new Date(clock.now));
  const submit = async (headers: Record<string, string> = {}, status = 200) => {
    const getApiKey = vi.fn(() => Promise.resolve("test-key"));
    const fetcher = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response(reply, { status, headers })),
    );
    const search = marketCheckSearch(getApiKey, budget, fetcher, 20);
    const request = new Request("https://app.example/", {
      method: "POST",
      body: new URLSearchParams(corolla),
    });
    const response = await handlePriceCheck(request, search);
    return {
      status: response.status,
      page: await response.text(),
      keyReads: getApiKey.mock.calls.length,
      calls: fetcher.mock.calls.length,
    };
  };
  return { data, clock, store, submit };
}

let logged: string[] = [];
beforeEach(() => {
  logged = [];
  for (const method of ["debug", "log", "info", "warn", "error"] as const) {
    vi.spyOn(console, method).mockImplementation((...args) => {
      logged.push(`${method}: ${args.map((arg) => inspect(arg)).join(" ")}`);
    });
  }
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("price-check", () => {
  it.each(["50", "12", "0"])(
    "AC-8: after a reply with %s calls left, answers 429 without calling MarketCheck",
    async (remaining) => {
      const { submit } = app();
      expect((await submit(quota(remaining, RESET))).status).toBe(200);
      const blocked = await submit();
      expect(blocked).toMatchObject({ status: 429, keyReads: 0, calls: 0 });
      expect(blocked.page).toContain("Monthly search limit reached");
      expect(logged).toEqual([]);
    },
  );

  it("AC-8: searches while 51 calls are left", async () => {
    const { submit } = app();
    await submit(quota("51", RESET));
    expect(await submit()).toMatchObject({ status: 200, calls: 1 });
  });

  it.each([401, 429, 500])("AC-8: counts the headers of a %i error reply", async (status) => {
    const { submit } = app();
    expect((await submit(quota("50", RESET), status)).status).toBe(502);
    expect(await submit()).toMatchObject({ status: 429, calls: 0 });
  });

  it.each([
    ["until MarketCheck's reset time", RESET, "2027-01-01T05:59:59Z", 429],
    ["no longer at the reset time", RESET, "2027-01-01T06:00:00Z", 200],
    ["to the month's end with no reset time", undefined, "2026-12-31T23:59:59Z", 429],
    ["not into next month with no reset time", undefined, "2027-01-01T00:00:00Z", 200],
    ["to the month's end with an unreadable one", "soon", "2026-12-31T23:59:59Z", 429],
    ["not into next month with an unreadable one", "soon", "2027-01-01T00:00:00Z", 200],
    ["to the month's end with a past one", "2026-12-01T00:00:00Z", "2026-12-31T23:59:59Z", 429],
    ["not into next month with a past one", "2026-12-01T00:00:00Z", "2027-01-01T00:00:00Z", 200],
    // Date.parse reads "86400" as the year 86400.
    ["to the month's end with a number of seconds", "86400", "2026-12-31T23:59:59Z", 429],
    ["not into next month with a number of seconds", "86400", "2027-01-01T00:00:00Z", 200],
    [
      "to the month's end with a far-ahead one",
      "2027-06-15T00:00:00Z",
      "2026-12-31T23:59:59Z",
      429,
    ],
    [
      "not into next month with a far-ahead one",
      "2027-06-15T00:00:00Z",
      "2027-01-01T00:00:00Z",
      200,
    ],
    // The latest reset time that counts is 1 day into next month.
    ["until a reset 1 day into next month", "2027-01-02T00:00:00Z", "2027-01-01T23:59:59Z", 429],
    ["not into next month past that day", "2027-01-02T00:00:01Z", "2027-01-01T00:00:00Z", 200],
  ])("AC-8: a low count blocks %s", async (_, reset, later, status) => {
    const { clock, submit } = app();
    await submit(quota("50", reset));
    clock.now = later;
    expect((await submit()).status).toBe(status);
  });

  it("AC-8: keeps a reset time later on the first day of the month", async () => {
    const { clock, submit } = app();
    clock.now = "2027-01-01T01:00:00Z";
    await submit(quota("50", RESET));
    clock.now = "2027-01-01T05:59:00Z";
    expect(await submit()).toMatchObject({ status: 429, calls: 0 });
    clock.now = "2027-01-01T06:00:00Z";
    expect(await submit()).toMatchObject({ status: 200, calls: 1 });
  });

  it.each([undefined, "", "-1", "12.5", "lots"])(
    "AC-8: keeps the stored count when Quota-Remaining is %j",
    async (remaining) => {
      const { data, submit } = app();
      await submit(quota("51", RESET));
      const before = [...data];
      expect(before).toHaveLength(1);
      expect(logged).toEqual([]);
      await submit(quota(remaining, "2027-02-01T00:00:00Z"));
      expect([...data]).toEqual(before);
      expect(logged).toHaveLength(1);
      expect(logged[0]).toMatch(/^error: /);
      // The line is fixed: another unusable count logs the same words.
      await submit(quota("other-unusable"));
      expect(logged).toEqual([logged[0], logged[0]]);
    },
  );

  it.each(["not JSON", "null", "{}"])("AC-8: searches when the store holds %j", async (saved) => {
    const { store, submit } = app();
    store.get = () => Promise.resolve(saved);
    expect(await submit()).toMatchObject({ status: 200, calls: 1 });
  });

  it.each([
    ["fails", () => Promise.reject(new Error("store-detail"))],
    ["never answers", () => new Promise<never>(() => {})],
  ])("AC-8: answers 502 without a call when reading the store %s", async (_, get) => {
    const { store, submit } = app();
    store.get = get;
    expect(await submit()).toMatchObject({ status: 502, keyReads: 0, calls: 0 });
  });

  it("AC-8: shows the result and logs one fixed line when the store can't be written", async () => {
    const { store, submit } = app();
    store.put = () => Promise.reject(new Error("store-detail"));
    const result = await submit(quota("50", RESET));
    expect(result.status).toBe(200);
    expect(result.page).toContain("Estimate: $");
    expect(logged).toHaveLength(1);
    expect(logged[0]).toMatch(/^error: /);
    expect(logged[0]).not.toContain("store-detail");
  });

  it("AC-8: stores nothing from the listings", async () => {
    const { data, submit } = app();
    await submit(quota("400", RESET));
    expect(data.size).toBe(1);
    expect(JSON.stringify([...data])).not.toMatch(
      /TESTVIN|Motors|Sampletown|dealer|Toyota|Corolla|84058|19200/i,
    );
  });
});
