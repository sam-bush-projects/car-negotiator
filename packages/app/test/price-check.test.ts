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

/** Texts on the page that start with a field's label and say more than the label. */
const messagesFor = (page: string, label: string) =>
  page
    .split(/<[^>]*>/)
    .map((text) => text.trim())
    .filter((text) => text.startsWith(label) && text.length > label.length);

const LABELS = ["Make", "Model", "Trim", "Year", "Mileage", "ZIP code"];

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

  it.each([
    ["a missing model", "model", undefined, "Model"],
    ["a blank model", "model", "   ", "Model"],
    ["a blank make", "make", "", "Make"],
    ["a blank trim", "trim", "", "Trim"],
    ["a year that is not 4 digits", "year", "25", "Year"],
    ["a mileage below 0", "miles", "-1", "Mileage"],
    ["a blank mileage", "miles", "", "Mileage"],
    ["a mileage that is not a number", "miles", "lots", "Mileage"],
    ["a mileage that is not whole", "miles", "45.5", "Mileage"],
    ["a 4-digit ZIP code", "zip", "8405", "ZIP code"],
    ["a 6-digit ZIP code", "zip", "840580", "ZIP code"],
    ["a ZIP code with letters", "zip", "8405a", "ZIP code"],
  ])("AC-5: refuses %s, names the field and does not search", async (_, name, value, label) => {
    // JSON drops an undefined value, so that field is left out of the form.
    const fields = JSON.stringify({ ...corolla, [name]: value });
    const { status, page, calls } = await submit(JSON.parse(fields) as Record<string, string>);
    expect(status).toBe(400);
    expect(messagesFor(page, label)).toHaveLength(1);
    for (const other of LABELS.filter((l) => l !== label)) {
      expect(messagesFor(page, other)).toEqual([]);
    }
    expect(page).toContain("<form");
    expect(calls).toHaveLength(0);
  });

  it("AC-5: names every bad field", async () => {
    const { status, page, calls } = await submit({ ...corolla, model: "", miles: "-5", zip: "1" });
    expect(status).toBe(400);
    for (const label of ["Model", "Mileage", "ZIP code"]) {
      expect(messagesFor(page, label)).toHaveLength(1);
    }
    expect(calls).toHaveLength(0);
  });

  it("AC-5: keeps what the buyer typed, escaped", async () => {
    const attack = '"><script>x</script>';
    const escaped = "&quot;&gt;&lt;script&gt;x&lt;/script&gt;";
    const { status, page } = await submit({
      ...corolla,
      make: attack,
      zip: "8405",
      vin: attack,
      hybrid: "on",
    });
    expect(status).toBe(400);
    expect(page).not.toContain("<script>");
    expect(page.split(`value="${escaped}"`)).toHaveLength(3); // make and VIN
    for (const typed of ["Corolla", "LE", "2025", "45,141", "8405", "$20,633"]) {
      expect(page).toContain(`value="${typed}"`);
    }
    expect(/<input[^>]*name="hybrid"[^>]*>/.exec(page)?.[0]).toContain("checked");
  });

  it("AC-5: takes a mileage of 0", async () => {
    const zero = await submit({ ...corolla, miles: "0" });
    expect(zero.status).toBe(200);
    expect(zero.calls).toHaveLength(1);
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
