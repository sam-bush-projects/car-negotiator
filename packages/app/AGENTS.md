# packages/app

The product: a website on a Cloudflare Worker. Today it checks a used car's price against similar cars nearby. It is not deployed yet.

## Commands

```sh
pnpm --filter @ai-bootstrap/app test   # its tests (also run by pnpm check)
```

## Map

| Path                        | What it is                                                             |
| --------------------------- | ---------------------------------------------------------------------- |
| `src/estimate.ts`           | Domain rules: which cars are similar, and the estimate. The only copy. |
| `src/marketcheck.ts`        | The only code that calls MarketCheck. Inventory Search only.           |
| `src/handler.ts`            | Reads the form, runs one search, shows the estimate.                   |
| `src/page.ts`               | The HTML. Escapes everything that comes from outside.                  |
| `src/worker.ts`             | Cloudflare entry. Reads the key from Secrets Store at run time.        |
| `test/fixtures/marketcheck` | Made-up cars in the shape of a real reply; see its `README.md`.        |

## Specs

- `docs/specs/price-check.md` → `test/estimate.test.ts` (AC-1, AC-2), `test/price-check.test.ts` (AC-3)

## Gotchas

- MarketCheck takes its key in the URL. Never log or show a request URL.
- The free plan allows 500 calls a month. Don't deploy the app before the monthly limit (slice 3) and the sign-in (slice 4) exist.
- Never call another MarketCheck service without the product owner's agreement: they have per-call fees on paid plans.
- The key and the Cloudflare account and store IDs never go in this repo. It is public.
