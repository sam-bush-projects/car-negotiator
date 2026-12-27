// Cloudflare Worker entry. The key comes from Secrets Store at run time and is never in the repo.
import { handlePriceCheck } from "./handler.js";
import { marketCheckSearch } from "./marketcheck.js";

type Env = { MARKETCHECK_API_KEY: { get(): Promise<string> } };

export default {
  fetch: (request: Request, env: Env): Promise<Response> =>
    handlePriceCheck(
      request,
      marketCheckSearch(() => env.MARKETCHECK_API_KEY.get()),
    ),
};
