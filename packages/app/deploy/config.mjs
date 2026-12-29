// Writes dist/wrangler.json: the committed worker.json plus the Secrets Store ID, which
// stays out of the repo. Run by `deploy:app`. It never prints the ID. The template is not named
// wrangler.json: Wrangler would load it for every command and fail on the missing store ID.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

/** A copy of `template` with the store ID filled in and `main`, given from the package root, relative to `dist/`. */
export function deployConfig(template, storeId) {
  const id = storeId?.trim();
  if (!id) throw new Error("Set SECRETS_STORE_ID to the ID of the Secrets Store.");
  return {
    ...template,
    main: `../${template.main}`,
    secrets_store_secrets: template.secrets_store_secrets.map((secret) => ({
      ...secret,
      store_id: id,
    })),
  };
}

if (import.meta.main) {
  const template = JSON.parse(readFileSync(new URL("./worker.json", import.meta.url), "utf8"));
  const config = deployConfig(template, process.env.SECRETS_STORE_ID);
  mkdirSync(new URL("../dist/", import.meta.url), { recursive: true });
  writeFileSync(new URL("../dist/wrangler.json", import.meta.url), JSON.stringify(config, null, 2));
}
