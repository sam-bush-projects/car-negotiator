// The MarketCheck client: one search in, plain listings out. No pricing rules here.
import { MonthlyLimitError, type MonthlyBudget } from "./budget.js";
import { MAX_MILES_APART, RADIUS_MILES, type Listing } from "./estimate.js";

export type CarSearch = {
  make: string;
  model: string;
  trim: string;
  year: number;
  miles: number;
  zip: string;
};

/** `found` counts every match, `returned` the rows sent. Fewer returned than found means a cut-off. */
export type SearchResult = { found: number; returned: number; listings: Listing[] };

export type SearchListings = (search: CarSearch) => Promise<SearchResult>;

const SEARCH_URL = "https://api.marketcheck.com/v2/search/car/active";
/** The most rows MarketCheck returns in one call. */
const MAX_ROWS = 50;

function searchUrl(search: CarSearch, apiKey: string): URL {
  const url = new URL(SEARCH_URL);
  const params = {
    api_key: apiKey,
    append_api_key: "false",
    car_type: "used",
    make: search.make,
    model: search.model,
    trim: search.trim,
    year: String(search.year),
    zip: search.zip,
    radius: String(RADIUS_MILES),
    miles_range: `${Math.max(0, search.miles - MAX_MILES_APART)}-${search.miles + MAX_MILES_APART}`,
    rows: String(MAX_ROWS),
  };
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  return url;
}

const text = (value: unknown) => (typeof value === "string" ? value : null);
const num = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const object = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

/** The reply comes from outside, so every field's type is checked. */
function toListing(value: unknown): Listing[] {
  const raw = object(value);
  const dealer = object(raw["dealer"]);
  const vin = text(raw["vin"]);
  if (!vin) return [];
  return [
    {
      vin,
      price: num(raw["price"]),
      miles: num(raw["miles"]),
      hybrid: /^P?HEV$/i.test(text(object(raw["build"])["powertrain_type"]) ?? ""),
      dealer: text(dealer["name"]) ?? "Unknown dealer",
      city: text(dealer["city"]) ?? "",
      url: text(raw["vdp_url"]),
      priceIncludesFees: raw["price_includes_fees"] === true,
      cleanTitle: raw["carfax_clean_title"] === true,
    },
  ];
}

/**
 * Builds the search function the handler uses. `fetcher` is replaced in tests.
 * Every search goes through `budget`, so none can skip the monthly limit: at the limit it
 * rejects with `MonthlyLimitError`. Every other failure rejects with a fixed message and no
 * cause: the URL holds the key, and the reply may repeat it, so neither must be shown or logged.
 */
export function marketCheckSearch(
  getApiKey: () => Promise<string>,
  budget: MonthlyBudget,
  fetcher: typeof fetch = (input, init) => fetch(input, init),
  timeoutMs = 10_000,
): SearchListings {
  const request = async (search: CarSearch, signal: AbortSignal): Promise<SearchResult> => {
    await budget.check();
    const response = await fetcher(searchUrl(search, await getApiKey()), { signal });
    // Before the status check: error replies count against the quota too.
    await budget.record(response.headers);
    if (!response.ok) throw new Error("status");
    const body = object(await response.json());
    const raw = body["listings"];
    if (!Array.isArray(raw)) throw new Error("no listings");
    return {
      found: num(body["num_found"]) ?? raw.length,
      returned: raw.length,
      listings: raw.flatMap(toListing),
    };
  };

  return async (search) => {
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // The race also ends a key lookup, which takes no signal.
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        abort.abort();
        reject(new Error("timeout"));
      }, timeoutMs);
    });
    try {
      return await Promise.race([request(search, abort.signal), timeout]);
    } catch (error) {
      if (error instanceof MonthlyLimitError) throw error;
      // eslint-disable-next-line preserve-caught-error -- the cause could hold the key
      throw new Error("MarketCheck search failed");
    } finally {
      clearTimeout(timer);
    }
  };
}
