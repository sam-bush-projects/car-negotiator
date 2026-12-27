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

/** Builds the search function the handler uses. `fetcher` is replaced in tests. */
export function marketCheckSearch(
  getApiKey: () => Promise<string>,
  fetcher: typeof fetch = (input, init) => fetch(input, init),
): SearchListings {
  return async (search) => {
    const response = await fetcher(searchUrl(search, await getApiKey()));
    // The message names only the status: the URL holds the key and must never be shown or logged.
    if (!response.ok) throw new Error(`MarketCheck replied with status ${response.status}`);
    const body = (await response.json()) as { num_found?: number; listings?: ApiListing[] };
    const raw = body.listings ?? [];
    return { found: body.num_found ?? raw.length, listings: raw.flatMap(toListing) };
  };
}
