// Handler of price-check: reads the form, runs one search and shows the domain module's estimate.
import { estimatePrice } from "./estimate.js";
import type { SearchListings } from "./marketcheck.js";
import { estimatePage, formPage, noEstimatePage } from "./page.js";

function html(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy":
        "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    },
  });
}

/** "$20,633" and "20633" both read as 20633. */
const toNumber = (text: string) => Number(text.replace(/[$,\s]/g, ""));

export async function handlePriceCheck(
  request: Request,
  search: SearchListings,
): Promise<Response> {
  if (new URL(request.url).pathname !== "/") return new Response("Not found", { status: 404 });
  if (request.method === "GET") return html(formPage());
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const form = new URLSearchParams(await request.text());
  const field = (name: string) => (form.get(name) ?? "").trim();
  const miles = toNumber(field("miles"));

  const listings = await search({
    make: field("make"),
    model: field("model"),
    trim: field("trim"),
    year: toNumber(field("year")),
    miles,
    zip: field("zip"),
  });
  const subject = {
    vin: field("vin") || null,
    miles,
    hybrid: form.has("hybrid"),
  };
  const estimate = estimatePrice(subject, listings);
  if (!estimate) return html(noEstimatePage());
  return html(estimatePage(estimate, field("price") ? toNumber(field("price")) : null));
}
