// The HTML of price-check. It shows results and holds no pricing rules.
import type { Estimate } from "./estimate.js";

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);
}

const dollars = (amount: number) => `$${amount.toLocaleString("en-US")}`;

function layout(body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Used car price check</title>
<style>
body { font: 16px/1.5 system-ui, sans-serif; max-width: 52rem; margin: 0 auto; padding: 1.5rem; }
form { display: grid; gap: .75rem; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); }
label { display: grid; gap: .25rem; }
input, button { font: inherit; padding: .5rem; }
.table { overflow-x: auto; }
table { border-collapse: collapse; width: 100%; }
th, td { border-bottom: 1px solid #ccc; padding: .5rem; text-align: left; }
</style>
</head>
<body>
<main>
<h1>Used car price check</h1>
${body}
</main>
</body>
</html>`;
}

export function formPage(form = new URLSearchParams(), errors: string[] = []): string {
  const input = (name: string, label: string, extra = "") =>
    `<label>${label} <input name="${name}" value="${escapeHtml(form.get(name) ?? "")}"${extra}></label>`;
  const numeric = ' inputmode="numeric"';
  const alert = errors.length
    ? `<div role="alert">\n${errors.map((error) => `<p>${error}</p>`).join("\n")}\n</div>\n`
    : "";
  return layout(`${alert}<form method="post" action="/">
${input("make", "Make", " required")}
${input("model", "Model", " required")}
${input("trim", "Trim", " required")}
${input("year", "Year", `${numeric} required`)}
${input("miles", "Mileage", `${numeric} required`)}
${input("zip", "ZIP code", `${numeric} required`)}
${input("price", "Asking price (optional)", numeric)}
${input("vin", "VIN (optional)")}
<label>Hybrid <input name="hybrid" type="checkbox"${form.has("hybrid") ? " checked" : ""}></label>
<button>Check the price</button>
</form>`);
}

const CHECK_ANOTHER = '<p><a href="/">Check another car</a></p>';

export function errorPage(): string {
  return layout(`<p>We could not get listings. Please try again later.</p>
${CHECK_ANOTHER}`);
}

function gapText(askingPrice: number, marketPrice: number): string {
  const gap = askingPrice - marketPrice;
  if (gap === 0) return "The asking price matches the estimate.";
  return `The asking price of ${dollars(askingPrice)} is ${dollars(Math.abs(gap))} ${gap > 0 ? "above" : "below"} the estimate.`;
}

function carRow(car: Estimate["cars"][number]): string {
  const dealer = escapeHtml(car.dealer);
  // Only web links: a listing's address comes from outside and could be a script.
  const link =
    car.url && /^https?:\/\//i.test(car.url)
      ? `<a href="${escapeHtml(car.url)}" rel="noreferrer">${dealer}</a>`
      : dealer;
  return `<tr><td>${dollars(car.price)}</td><td>${car.miles.toLocaleString("en-US")}</td><td>${link}</td><td>${escapeHtml(car.city)}</td></tr>`;
}

export function estimatePage(
  estimate: Estimate,
  askingPrice: number | null,
  cutOffAt: { shown: number; found: number } | null,
): string {
  const cutOff = cutOffAt
    ? `<p>MarketCheck found ${cutOffAt.found} listings. This estimate uses only the first ${cutOffAt.shown}.</p>`
    : "";
  const gap = askingPrice === null ? "" : `<p>${gapText(askingPrice, estimate.marketPrice)}</p>`;
  return layout(`<h2>Estimate: ${dollars(estimate.marketPrice)}</h2>
<p>The middle price of ${estimate.cars.length} similar cars at dealers within 60 miles.</p>
${gap}
${cutOff}
<div class="table"><table>
<thead><tr><th>Price</th><th>Miles</th><th>Dealer</th><th>City</th></tr></thead>
<tbody>${estimate.cars.map(carRow).join("\n")}</tbody>
</table></div>
${CHECK_ANOTHER}`);
}

export function noEstimatePage(): string {
  return layout(`<p>Too few similar cars for an estimate.</p>
${CHECK_ANOTHER}`);
}
