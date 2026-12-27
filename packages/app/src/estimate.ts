// Domain rules of price-check: which cars count as similar, and the local market estimate.
// The rules live here and only here. The handler imports them.

export type Listing = {
  vin: string;
  price: number | null;
  miles: number | null;
  hybrid: boolean;
  dealer: string;
  city: string;
  url: string | null;
  /** True only when the listing says so. */
  priceIncludesFees: boolean;
  cleanTitle: boolean;
};

export type SimilarCar = Listing & { price: number; miles: number };

export type Subject = { vin: string | null; miles: number; hybrid: boolean };

export type Estimate = { marketPrice: number; cars: SimilarCar[] };

/** The search looks this far from the buyer's ZIP code. */
export const RADIUS_MILES = 60;

/** A similar car's mileage is at most this far from the buyer's car. */
export const MAX_MILES_APART = 10_000;

/** Fewer similar cars than this give no estimate. */
export const MIN_SIMILAR_CARS = 5;

/** The cars that count for the estimate, cheapest first. */
export function similarCars(subject: Subject, listings: Listing[]): SimilarCar[] {
  const seen = new Set<string>(subject.vin ? [subject.vin.toUpperCase()] : []);
  const cars: SimilarCar[] = [];
  for (const listing of listings) {
    const { price, miles } = listing;
    if (price === null || price <= 0 || miles === null) continue;
    if (listing.hybrid !== subject.hybrid) continue;
    if (Math.abs(miles - subject.miles) > MAX_MILES_APART) continue;
    const vin = listing.vin.toUpperCase();
    if (seen.has(vin)) continue;
    seen.add(vin);
    cars.push({ ...listing, price, miles });
  }
  return cars.sort((a, b) => a.price - b.price);
}

/** The median price of the similar cars in whole dollars, or null when there are too few. */
export function estimatePrice(subject: Subject, listings: Listing[]): Estimate | null {
  const cars = similarCars(subject, listings);
  if (cars.length < MIN_SIMILAR_CARS) return null;
  const upper = cars[Math.floor(cars.length / 2)]!.price;
  const lower = cars[Math.ceil(cars.length / 2) - 1]!.price;
  return { marketPrice: Math.round((lower + upper) / 2), cars };
}
