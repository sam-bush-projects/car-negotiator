// Handler of price-check: checks the form, runs one search and shows the domain module's estimate.
import { MonthlyLimitError } from "./budget.js";
import { estimatePrice, similarCars } from "./estimate.js";
import { readForm } from "./form.js";
import type { SearchListings, SearchResult } from "./marketcheck.js";
import { errorPage, estimatePage, formPage, limitPage, noEstimatePage } from "./page.js";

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

export async function handlePriceCheck(
  request: Request,
  search: SearchListings,
): Promise<Response> {
  if (new URL(request.url).pathname !== "/") return new Response("Not found", { status: 404 });
  if (request.method === "GET") return html(formPage());
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const fields = new URLSearchParams(await request.text());
  const form = readForm(fields);
  if (!form.ok) return html(formPage(fields, form.errors), 400);

  let result: SearchResult;
  try {
    result = await search(form.search);
  } catch (error) {
    if (error instanceof MonthlyLimitError) return html(limitPage(), 429);
    // Fixed text only: an error could carry the key.
    console.error("price-check: the listings search failed");
    return html(errorPage(), 502);
  }

  const { found, returned, listings } = result;
  const subject = { vin: form.vin, miles: form.search.miles, hybrid: form.hybrid };
  const cutOff = found > returned ? { searched: returned, found } : null;
  const estimate = estimatePrice(subject, listings);
  if (!estimate) return html(noEstimatePage(similarCars(subject, listings), cutOff));
  return html(estimatePage(estimate, form.askingPrice, cutOff));
}
