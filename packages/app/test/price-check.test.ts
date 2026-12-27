import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { handlePriceCheck } from "../src/handler.js";
import { marketCheckSearch } from "../src/marketcheck.js";

const reply = readFileSync(
  new URL("fixtures/marketcheck/corolla-search.json", import.meta.url),
  "utf8",
);

function submit(fields: Record<string, string>, body = reply) {
  const calls: URL[] = [];
  const search = marketCheckSearch(
    () => Promise.resolve("test-key"),
    (input) => {
      calls.push(new URL(input as URL));
      return Promise.resolve(new Response(body, { status: 200 }));
    },
  );
  const request = new Request("https://app.example/", {
    method: "POST",
    body: new URLSearchParams(fields),
  });
  return handlePriceCheck(request, search).then(async (response) => ({
    status: response.status,
    page: await response.text(),
    calls,
  }));
}

const corolla = {
  make: "Toyota",
  model: "Corolla",
  trim: "LE",
  year: "2025",
  miles: "45,141",
  zip: "84058",
  price: "$20,633",
  vin: "TESTVIN0000000001",
};

describe("price-check", () => {
  it("AC-3: shows the estimate, the gap and the cars", async () => {
    const { status, page } = await submit(corolla);
    expect(status).toBe(200);
    // 5 cars count: the buyer's own car and the hybrid are left out.
    expect(page).toContain("Estimate: $20,300");
    expect(page).toContain("middle price of 5 similar cars");
    expect(page).toContain("The asking price of $20,633 is $333 above the estimate.");
    expect(page.match(/<tr><td>/g)).toHaveLength(5);
    expect(page).toContain('href="https://dealer2.example/cars/2"');
    expect(page).toContain("<td>$19,200</td><td>45,400</td>");
    expect(page).toContain("<td>Sampletown</td>");
    expect(page).not.toContain("uses only the first");
  });

  it("AC-3: escapes text that comes from listings", async () => {
    const { page } = await submit(corolla);
    expect(page).toContain("Smith &amp; Sons &lt;Autos&gt;");
    expect(page).not.toContain("<Autos>");
  });

  it("AC-3: runs one search near the buyer and keeps the key off the page", async () => {
    const { page, calls } = await submit(corolla);
    expect(calls).toHaveLength(1);
    // The only MarketCheck service the app may call (spec, Decisions).
    expect(calls[0]!.origin + calls[0]!.pathname).toBe(
      "https://api.marketcheck.com/v2/search/car/active",
    );
    expect(Object.fromEntries(calls[0]!.searchParams)).toMatchObject({
      make: "Toyota",
      model: "Corolla",
      trim: "LE",
      year: "2025",
      zip: "84058",
      radius: "60",
      car_type: "used",
      miles_range: "35141-55141",
    });
    expect(page).not.toContain("test-key");
  });

  it("AC-3: says so when the asking price is below the estimate, or not given", async () => {
    expect((await submit({ ...corolla, price: "20000" })).page).toContain(
      "$300 below the estimate",
    );
    expect((await submit({ ...corolla, price: "" })).page).not.toContain("asking price of");
  });

  it("AC-3: treats an asking price that is not a number as not given", async () => {
    const { status, page } = await submit({ ...corolla, price: "abc" });
    expect(status).toBe(200);
    expect(page).not.toContain("NaN");
    expect(page).not.toContain("asking price of");
  });

  it("AC-3: says so when MarketCheck returns only some of the matches", async () => {
    const cut = JSON.stringify({ ...(JSON.parse(reply) as object), num_found: 80 });
    expect((await submit(corolla, cut)).page).toContain(
      "MarketCheck found 80 listings. This estimate uses only the first 7.",
    );
  });

  it("AC-2: a buyer who ticks hybrid is not priced against other cars", async () => {
    const { page } = await submit({ ...corolla, hybrid: "on" });
    expect(page).toContain("Too few similar cars");
    expect(page).not.toContain("Estimate:");
  });

  it("AC-3: shows the form on a first visit", async () => {
    const response = await handlePriceCheck(new Request("https://app.example/"), () => {
      throw new Error("no search expected");
    });
    expect(await response.text()).toContain('name="miles"');
  });
});
