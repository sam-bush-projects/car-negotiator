// The committed Worker config, and the step that fills in the store ID at deploy time.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const committed = () => readFileSync(new URL("../deploy/worker.json", import.meta.url), "utf8");

type Config = { main: string; secrets_store_secrets: Record<string, string>[] };
type DeployConfig = (template: Config, storeId: string | undefined) => Config;

/** Loaded by address, because a `.mjs` file has no types. */
async function deployConfig(): Promise<DeployConfig> {
  const url = new URL("../deploy/config.mjs", import.meta.url).href;
  return ((await import(url)) as { deployConfig: DeployConfig }).deployConfig;
}

const STORE_ID = "made-up-store-id";

describe("price-check", () => {
  it("AC-10: the committed config names the bindings and holds no IDs", () => {
    const text = committed();
    const config = JSON.parse(text) as Record<string, unknown>;
    expect(config).toMatchObject({
      name: "price-check",
      main: "src/worker.ts",
      compatibility_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });
    expect(config["kv_namespaces"]).toEqual([{ binding: "QUOTA" }]);
    expect(config["secrets_store_secrets"]).toEqual([
      { binding: "MARKETCHECK_API_KEY", secret_name: expect.any(String) },
    ]);
    expect(text).not.toMatch(/account_id|store_id|[0-9a-f]{32}/i);
  });

  it("AC-10: the committed config has no preview addresses, request logs or traces", () => {
    expect(JSON.parse(committed())).toMatchObject({
      workers_dev: true,
      preview_urls: false,
      observability: {
        redact_query_string: true,
        logs: { enabled: true, invocation_logs: false },
        traces: { enabled: false },
      },
    });
  });

  it("AC-10: the deploy config gets the store ID and leaves the template alone", async () => {
    const fill = await deployConfig();
    const template = JSON.parse(committed()) as Config;
    const filled = fill(template, STORE_ID);
    expect(filled).toEqual({
      ...template,
      main: "../src/worker.ts",
      secrets_store_secrets: [{ ...template.secrets_store_secrets[0], store_id: STORE_ID }],
    });
    expect(template).toEqual(JSON.parse(committed()));
  });

  it.each([undefined, "", "  "])("AC-10: refuses a store ID of %j", async (storeId) => {
    const fill = await deployConfig();
    const template = JSON.parse(committed()) as Config;
    expect(() => fill(template, storeId)).toThrow("Set SECRETS_STORE_ID");
  });
});
