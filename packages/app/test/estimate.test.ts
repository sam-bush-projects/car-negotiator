import { describe, expect, it } from "vitest";
import { estimatePrice, similarCars, type Listing } from "../src/estimate.js";

const subject = { vin: "SUBJECT", miles: 45_000, hybrid: false };
const car = (vin: string, price: number | null, extra: Partial<Listing> = {}): Listing => ({
  vin,
  price,
  miles: 45_000,
  hybrid: false,
  dealer: "Example Motors",
  city: "Sampletown",
  url: null,
  priceIncludesFees: true,
  cleanTitle: true,
  ...extra,
});

describe("price-check", () => {
  it("AC-1: returns the median price and the cars it used", () => {
    const odd = [
      car("A", 21_000),
      car("B", 19_000),
      car("C", 20_000),
      car("D", 25_000),
      car("E", 18_000),
    ];
    expect(estimatePrice(subject, odd)?.marketPrice).toBe(20_000);
    expect(estimatePrice(subject, odd)?.cars).toHaveLength(5);

    const even = [...odd, car("F", 20_500)];
    expect(estimatePrice(subject, even)?.marketPrice).toBe(20_250);
    expect(estimatePrice(subject, even)?.cars).toHaveLength(6);
  });

  it("AC-1: gives no estimate for 4 cars", () => {
    expect(
      estimatePrice(
        subject,
        ["A", "B", "C", "D"].map((vin) => car(vin, 20_000)),
      ),
    ).toBeNull();
  });

  it("AC-2: counts only similar cars", () => {
    const listings = [
      car("ORDINARY", 20_000),
      car("subject", 1),
      car("ordinary", 2),
      car("HYBRID", 3, { hybrid: true }),
      car("NOPRICE", null),
      car("NOMILES", 4, { miles: null }),
      car("TOOFAR", 5, { miles: 55_001 }),
      car("EDGE", 20_100, { miles: 55_000 }),
    ];
    expect(similarCars(subject, listings).map((c) => c.vin)).toEqual(["ORDINARY", "EDGE"]);
  });

  it("AC-2: compares a hybrid with hybrids", () => {
    const listings = [car("GAS", 20_000), car("HYBRID", 23_000, { hybrid: true })];
    expect(similarCars({ ...subject, hybrid: true }, listings).map((c) => c.vin)).toEqual([
      "HYBRID",
    ]);
  });
});
