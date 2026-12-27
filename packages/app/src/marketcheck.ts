// The MarketCheck client: one search in, plain listings out. No pricing rules here.
import { MAX_MILES_APART, type Listing } from "./estimate.js";

export type CarSearch = {
  make: string;
  model: string;
  trim: string;
  year: number;
  miles: number;
  zip: string;
};

/** `found` counts every match. It is higher than `listings.length` when MarketCheck cut the results off. */
export type SearchResult = { found: number; listings: Listing[] };

export type SearchListings = (search: CarSearch) => Promise<SearchResult>;

const SEARCH_URL = "https://api.marketcheck.com/v2/search/car/active";
const RADIUS_MILES = 60;
/** The most rows MarketCheck returns in one call. */
const MAX_ROWS = 50;

type ApiListing = {
  vin?: string;
  price?: number;
  miles?: number;
  vdp_url?: string;
  dealer?: { name?: string; city?: string };
  build?: { powertrain_type?: string };
};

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

function toListing(raw: ApiListing): Listing[] {
  if (!raw.vin) return [];
  return [
    {
      vin: raw.vin,
      price: raw.price ?? null,
      miles: raw.miles ?? null,
      hybrid: /^P?HEV$/i.test(raw.build?.powertrain_type ?? ""),
      dealer: raw.dealer?.name ?? "Unknown dealer",
      city: raw.dealer?.city ?? "",
      url: raw.vdp_url ?? null,
    },
  ];
}

/**
 * Builds the search function the handler uses. `fetcher` is replaced in tests.
 * Every failure rejects with a fixed message and no cause: the URL holds the key, and the
 * reply may repeat it, so neither must ever be shown or logged.
 */
export function marketCheckSearch(
  getApiKey: () => Promise<string>,
  fetcher: typeof fetch = (input, init) => fetch(input, init),
  timeoutMs = 10_000,
): SearchListings {
  const request = async (search: CarSearch, signal: AbortSignal): Promise<SearchResult> => {
    const response = await fetcher(searchUrl(search, await getApiKey()), { signal });
    if (!response.ok) throw new Error("status");
    const body = (await response.json()) as { num_found?: number; listings?: ApiListing[] };
    const raw = body.listings;
    if (!Array.isArray(raw)) throw new Error("no listings");
    return { found: body.num_found ?? raw.length, listings: raw.flatMap(toListing) };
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
    } catch {
      throw new Error("MarketCheck search failed");
    } finally {
      clearTimeout(timer);
    }
  };
}
