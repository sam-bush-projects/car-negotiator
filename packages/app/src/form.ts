// Reads and checks the form of price-check. It holds no pricing rules.
import type { CarSearch } from "./marketcheck.js";

export type FormResult =
  | {
      ok: true;
      search: CarSearch;
      vin: string | null;
      hybrid: boolean;
      askingPrice: number | null;
    }
  | { ok: false; errors: string[] };

/** "$20,633" and "20633" both read as 20633. */
const toNumber = (text: string) => Number(text.replace(/[$,\s]/g, ""));

export function readForm(form: URLSearchParams): FormResult {
  const raw = (name: string) => form.get(name) ?? "";
  const make = raw("make").trim();
  const model = raw("model").trim();
  const trim = raw("trim").trim();
  const year = raw("year").trim();
  const zip = raw("zip").trim();
  // Commas and spaces are fine in a mileage; a blank one is not 0.
  const miles = raw("miles").replace(/[,\s]/g, "");

  const errors: string[] = [];
  if (!make) errors.push("Make is missing.");
  if (!model) errors.push("Model is missing.");
  if (!trim) errors.push("Trim is missing.");
  if (!/^\d{4}$/.test(year)) errors.push("Year must be 4 digits.");
  if (!/^\d{1,7}$/.test(miles))
    errors.push("Mileage must be a whole number with at most 7 digits.");
  if (!/^\d{5}$/.test(zip)) errors.push("ZIP code must be 5 digits.");
  if (errors.length > 0) return { ok: false, errors };

  const price = toNumber(raw("price"));
  return {
    ok: true,
    search: { make, model, trim, year: Number(year), miles: Number(miles), zip },
    vin: raw("vin").trim() || null,
    hybrid: form.has("hybrid"),
    askingPrice: price > 0 && Number.isFinite(price) ? price : null,
  };
}
