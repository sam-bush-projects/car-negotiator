import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { monthlyBudget } from "../src/budget.js";
import { handlePriceCheck } from "../src/handler.js";
import { marketCheckSearch } from "../src/marketcheck.js";

const reply = readFileSync(
  new URL("fixtures/marketcheck/corolla-search.json", import.meta.url),
  "utf8",
);

/** A store with no count yet, so the monthly limit lets every search through. */
const budget = monthlyBudget({ get: () => Promise.resolve(null), put: () => Promise.resolve() });

function submit(fields: Record<string, string>, body = reply) {
  const calls: URL[] = [];
  const search = marketCheckSearch(
    () => Promise.resolve("test-key"),
    budget,
    (input) => {
      calls.push(new URL(input as URL));
      const headers = { "Quota-Remaining": "400" };
      return Promise.resolve(new Response(body, { status: 200, headers }));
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

type Row = Record<string, unknown>;

/** The saved reply with other rows or counts. */
function replyWith(change: (rows: Row[]) => Row[], extra: Row = {}) {
  const saved = JSON.parse(reply) as { listings: Row[] };
  return JSON.stringify({ ...saved, listings: change(saved.listings), ...extra });
}

/** 4 similar cars: the first row is the buyer's own car. */
const fourCars = (rows: Row[]) => rows.slice(0, 5);

const tableRows = (page: string) => page.match(/<tr>\s*<td[\s\S]*?<\/tr>/g) ?? [];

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
    expect(page).not.toContain("MarketCheck found");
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
      "MarketCheck found 80 listings. Only the first 7 were searched.",
    );
  });

  it("AC-3: asks for 50 rows and no key in the reply's links", async () => {
    const { calls } = await submit(corolla);
    expect(calls[0]!.searchParams.get("rows")).toBe("50");
    expect(calls[0]!.searchParams.get("append_api_key")).toBe("false");
  });

  it("AC-3: does not link a listing address that is a script", async () => {
    const body = replyWith((rows) =>
      rows.map((row) => ({ ...row, vdp_url: "javascript:alert(1)" })),
    );
    const { page } = await submit(corolla, body);
    expect(page).toContain("Example Motors 2");
    expect(page).not.toContain("javascript:");
    expect(page).not.toContain('rel="noreferrer"');
  });

  it("AC-3: says nothing was cut off when only a listing without a VIN was dropped", async () => {
    const body = replyWith((rows) =>
      rows.map((row, i) => (i === 6 ? { ...row, vin: undefined } : row)),
    );
    const { page } = await submit(corolla, body);
    expect(page).toContain("Estimate: $20,300");
    expect(page).not.toContain("MarketCheck found");
  });

  it("AC-3: drops listing fields of the wrong type", async () => {
    const attack = "<img src=x onerror=alert(1)>";
    const body = replyWith((rows) => [
      ...rows,
      { ...rows[1], vin: 12345 },
      {
        ...rows[1],
        vin: "TESTVIN0000000008",
        dealer: { name: 5, city: { town: "x" } },
        build: { powertrain_type: 7 },
        vdp_url: ["https://dealer8.example/cars/8"],
      },
      { ...rows[1], vin: "TESTVIN0000000009", price: attack },
      { ...rows[1], vin: "TESTVIN0000000010", miles: attack },
    ]).replace('"price":19900', '"price":1e999');
    const { status, page } = await submit(corolla, body);
    expect(status).toBe(200);
    expect(page).toContain("Unknown dealer");
    expect(page).not.toContain("[object Object]");
    expect(page).not.toContain("∞");
    expect(page).not.toContain("dealer8.example");
    // Rows 2, 4, 5, 6 and the new dealer-less row.
    expect(page).toContain("middle price of 5 similar cars");
    expect(page).not.toContain("<img");

    // A count sent as text is not a count.
    const textCount = replyWith((rows) => rows, { num_found: "80" });
    expect((await submit(corolla, textCount)).page).not.toContain("MarketCheck found");
  });

  it("AC-4: shows the cars it found, says there are too few and gives no estimate", async () => {
    const { status, page } = await submit(corolla, replyWith(fourCars, { num_found: 5 }));
    expect(status).toBe(200);
    expect(page).toContain("Too few similar cars for an estimate");
    expect(tableRows(page)).toHaveLength(4);
    expect(page).toContain("$19,200");
    expect(page).toContain('href="https://dealer2.example/cars/2"');
    expect(page).not.toContain("Estimate:");
    expect(page).not.toContain("middle price");
    expect(page).not.toContain("the estimate.");
    expect(page).not.toContain("asking price of");
    expect(page).not.toContain("MarketCheck found");
  });

  it("AC-4: says when MarketCheck cut the results off, with too few cars too", async () => {
    const { page } = await submit(corolla, replyWith(fourCars, { num_found: 80 }));
    expect(page).toContain("Too few similar cars for an estimate");
    expect(page).toContain("MarketCheck found 80 listings. Only the first 5 were searched.");
  });

  it("AC-4: shows no table when no car is similar", async () => {
    const none = await submit(corolla, JSON.stringify({ num_found: 0, listings: [] }));
    expect(none.status).toBe(200);
    expect(none.page).toContain("Too few similar cars for an estimate");
    expect(none.page).not.toContain("<table");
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
    ["a mileage that is too long", "miles", "12345678", "Mileage"],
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

  it("AC-7: marks a price that may not include fees and a clean title that is not shown", async () => {
    // Only exactly `true` counts: false, a missing field and the text "true" do not.
    const changes: Record<number, Row> = {
      1: { price_includes_fees: false },
      2: { carfax_clean_title: false },
      3: { price_includes_fees: undefined, carfax_clean_title: undefined },
      4: { price_includes_fees: "true", carfax_clean_title: "true" },
    };
    const body = replyWith((rows) => rows.map((row, i) => ({ ...row, ...changes[i] })));
    const { page } = await submit(corolla, body);
    const notes = (dealer: string) => {
      const row = tableRows(page).find((r) => r.includes(dealer)) ?? "";
      expect(row).not.toBe("");
      return [
        row.includes("Price may not include dealer fees"),
        row.includes("Clean title not shown"),
      ];
    };
    expect(page).toMatch(/<th[^>]*>Notes<\/th>/);
    expect(notes("Example Motors 2")).toEqual([true, false]);
    expect(notes("Smith &amp; Sons")).toEqual([false, true]);
    expect(notes("Example Motors 4")).toEqual([true, true]);
    expect(notes("Example Motors 5")).toEqual([true, true]);
    expect(notes("Example Motors 6")).toEqual([false, false]);
  });

  it("AC-7: has the notes in the table when only one car is similar", async () => {
    const body = replyWith((rows) =>
      rows.slice(1, 2).map((row) => ({ ...row, price_includes_fees: false })),
    );
    const { page } = await submit(corolla, body);
    expect(page.match(/Price may not include dealer fees/g)).toHaveLength(1);
    expect(page).not.toContain("Clean title not shown");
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
