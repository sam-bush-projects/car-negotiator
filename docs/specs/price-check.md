---
status: approved
phase: product
packages: [app]
evidence-date: 2026-12-27
---

# price-check: find similar used cars nearby and estimate a fair price

## Problem

A buyer looking at a used car can't easily tell whether the dealer's price is fair. They need the prices of similar cars near them, and one estimate they can trust. Every later step, such as counteroffers, depends on this estimate.

## Scope

**In:**

- A web page where the buyer enters a car, its mileage, its price and a ZIP code.
- One MarketCheck search for similar used cars at dealers.
- A local market estimate, with the cars behind it.
- A monthly limit on MarketCheck calls.

**Out:** (each item says where it goes instead)

- Emails to dealers → a later `dealer-emails` spec.
- KSL links pasted by the buyer → a later `ksl-listings` spec.
- Checking the price on the dealer's own page → a later `dealer-page-check` spec.
- Trade-ins → a later `trade-in` spec.
- Accounts and billing → after the free pilot and the lawyer's answer.

## Behaviour

- **Input:** make, model, trim, year, mileage, ZIP code, whether it is a hybrid, and optionally the asking price and VIN.
- **Search:** used cars of the same make, model, trim and year within 60 miles.
- **Similar cars:** mileage within 10,000 miles of the buyer's car. The car itself, repeated VINs, and cars with no price or mileage are left out. Hybrids are compared only with hybrids.
- **Estimate:** the middle price (median) of the similar cars. It needs at least 5 cars. MarketCheck returns at most 50 listings per call; when it found more, the page says the estimate uses only part of them.
- **Too few cars:** the page shows the cars it found and says there are too few for an estimate. It never guesses.
- **Output:** the estimate, how many cars it uses, how far the asking price is above or below it, and a table of the cars with price, mileage, dealer, city and link.
- **Notes on each car:** the table says when a price may not include dealer fees, and when a clean title is not shown.
- **Errors:** when MarketCheck fails, or the monthly limit is reached, the page says so in plain words. It never shows the key or the raw reply.
- **Rule location:** the estimate lives in one domain module. The page calls it and never repeats the rule.
- **Secrets:** the MarketCheck key is read from Cloudflare Secrets Store when the app runs. The key and the Cloudflare account and store IDs never go in the repo.

## Acceptance criteria

- **AC-1:** Given 5 or more similar cars, when the estimate runs, then it returns their median price and how many cars it used. — `packages/app/test/estimate.test.ts`
- **AC-2:** Given results that include the buyer's own VIN, a repeated VIN, a hybrid, a car with no price and a car more than 10,000 miles apart, when a non-hybrid is priced, then none of them count, and an ordinary similar car does. — `packages/app/test/estimate.test.ts`
- **AC-3:** Given a saved MarketCheck-style reply, when the buyer submits the form, then the page shows the estimate, the gap to the asking price and the table of cars. — `packages/app/test/price-check.test.ts`
- **AC-4:** Given fewer than 5 similar cars, when the form is submitted, then the page shows those cars and "Too few similar cars for an estimate", and no estimate. — `packages/app/test/price-check.test.ts`
- **AC-5:** Given a missing model, a mileage below 0 or a ZIP code that is not 5 digits, when the form is submitted, then the response is 400, names the field, and MarketCheck is not called. — `packages/app/test/price-check.test.ts`
- **AC-6:** Given MarketCheck times out or replies with an error that contains the key, when the form is submitted, then the response is 502 with a plain message, and neither the page nor the logs contain the key. — `packages/app/test/marketcheck.test.ts`
- **AC-7:** Given a car whose price excludes fees, or whose clean title is not shown, when the table renders, then its row says so. — `packages/app/test/price-check.test.ts`
- **AC-8:** Given MarketCheck's last reply this calendar month said 50 or fewer free calls remain, when the form is submitted, then the response is 429 with "Monthly search limit reached", and MarketCheck is not called. — `packages/app/test/budget.test.ts`
- ~~**AC-9:** Given the same search within 24 hours, when the form is submitted again, then the saved result is used and the call count does not change. — `packages/app/test/budget.test.ts`~~ Dropped 2026-12-29: MarketCheck's terms do not allow it (see Decisions).
- **AC-10 (live procedure):** Given the app is deployed, when a person who is not on the pilot list opens it, then they get the sign-in page and not the form. When a person on the list signs in and searches for a 2025 Toyota Corolla LE with 45,141 miles near 84058, then an estimate with at least 5 cars appears. — results recorded below after merge. The slice 4 PR adds the exact commands.

## Slices

| #   | ACs                    | What ships                                                                                      | Est. core lines |
| --- | ---------------------- | ----------------------------------------------------------------------------------------------- | --------------- |
| 1   | AC-1, AC-2, AC-3       | Walking skeleton: the estimate rule, the MarketCheck search and the page that shows the result. | 350             |
| 2   | AC-4, AC-5, AC-6, AC-7 | Honest answers: too few cars, bad input, MarketCheck errors and notes on each car.              | 220             |
| 3   | AC-8                   | The monthly call limit.                                                                         | 180             |
| 4   | AC-10                  | The Cloudflare deployment, open only to people on the pilot list.                               | 100             |

## Open questions

None open.

## Decisions

From the agreed brief, 2026-12-27:

- Used cars from dealers, between Provo and Ogden, with a free pilot first.
- Listings come from MarketCheck. Prices are looked up, not kept in the RAG.
- Spend stays under $50 a month, so the app stays on MarketCheck's 500 free calls.
- It is a website.

From the review of this spec, 2026-12-27:

- The spec is approved, with slices 1 to 4 in this order.
- Only people on an email list can open the pilot app.
- A similar car is within 10,000 miles of the buyer's car.
- Never go over MarketCheck's free plan. The app stops at 450 of the 500 monthly calls, counted by MarketCheck's own `Quota-Remaining` header, so calls from every tool on the account count. MarketCheck blocks calls past 500 and does not bill them (https://docs.marketcheck.com/docs/get-started/api/quota-and-rate-limits). The limit ships before any tester gets access.
- The app calls only MarketCheck's Inventory Search. Any other MarketCheck service needs the product owner's agreement first, because those have per-call fees on paid plans.

From the slice 1 review, 2026-12-27, dated here because they were added while it was built:

- The form asks whether the car is a hybrid, because hybrids are compared only with hybrids.
- MarketCheck returns at most 50 listings per call. When it found more, the page says how many it found and how many were searched.

From the check of MarketCheck's terms:

- 2026-12-29: The product owner chose to drop AC-9, so every search uses one call, even a repeat. MarketCheck's developer terms (https://developers.marketcheck.com/terms, updated 2026-10-20, read 2026-12-27) ban caching beyond what one end-user request needs (7.1), and what is held for one request must not answer later ones (7.2). Only Enterprise customers can negotiate this (7.4).

## Dependencies

- The agreed brief: https://claude.ai/artifact/6GkN8GZaBVpfoCNSTQbfAT
- The repo setup PR, which adds the checks this spec relies on.
- MarketCheck's terms: results can't be kept for later searches (see Decisions). Saved test replies use made-up cars and dealers, because the repo is public.

## Live procedure results

None yet. AC-10 is run after merge: see "price-check pilot" in `docs/setup.md` for the exact steps and commands.
