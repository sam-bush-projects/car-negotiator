// The Cloudflare Worker entry. Nothing is served unless Cloudflare Access let the request in.
import { monthlyBudget, type BudgetStore } from "./budget.js";
import { handlePriceCheck } from "./handler.js";
import { marketCheckSearch } from "./marketcheck.js";
import { html, signInPage } from "./page.js";

/** The bindings in `deploy/worker.json`. */
type Env = {
  MARKETCHECK_API_KEY: { get(): Promise<string> };
  QUOTA: BudgetStore;
};

export default {
  async fetch(request: Request, env: Env, ctx: { access?: unknown }): Promise<Response> {
    // `ctx.access` is set only when Access is on for the Worker and it let this request in.
    if (!ctx.access) return html(signInPage(), 403);
    const budget = monthlyBudget(env.QUOTA);
    const search = marketCheckSearch(() => env.MARKETCHECK_API_KEY.get(), budget);
    return handlePriceCheck(request, search);
  },
};
