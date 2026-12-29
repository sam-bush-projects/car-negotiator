// Builds the deploy config the way `deploy:app` does, and lets Wrangler check and bundle it.
// It works in a temporary copy and never deploys.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { cleanEnv } from "@ai-bootstrap/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const app = fileURLToPath(new URL("..", import.meta.url));
const STORE_ID = "0123456789abcdef".repeat(2); // made up

let dir = "";
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "price-check-deploy-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** No Cloudflare sign-in, and a dead proxy: the network guard doesn't cover child processes. */
function offlineEnv(): NodeJS.ProcessEnv {
  const env = Object.entries(cleanEnv()).filter(([key]) => !/^(CLOUDFLARE|CF)_/.test(key));
  return {
    ...Object.fromEntries(env),
    HOME: dir,
    XDG_CONFIG_HOME: dir,
    HTTP_PROXY: "http://127.0.0.1:9",
    HTTPS_PROXY: "http://127.0.0.1:9",
    WRANGLER_SEND_METRICS: "false",
    SECRETS_STORE_ID: STORE_ID,
  };
}

const run = (command: string, args: string[]) =>
  execFileSync(command, args, { cwd: dir, env: offlineEnv(), encoding: "utf8", stdio: "pipe" });

describe("price-check", () => {
  it("AC-10: Wrangler accepts the deploy config and bundles the Worker", () => {
    for (const path of ["src", "deploy", "wrangler.json"]) {
      cpSync(join(app, path), join(dir, path), { recursive: true });
    }
    expect(run("node", ["deploy/config.mjs"])).not.toContain(STORE_ID);
    expect(readFileSync(join(dir, "dist/wrangler.json"), "utf8")).toContain(STORE_ID);

    const wrangler = join(app, "node_modules/.bin/wrangler");
    // Wrangler reads a relative --outdir from the config's folder, not from the working one.
    const args = [
      "deploy",
      "--dry-run",
      "--config",
      "dist/wrangler.json",
      "--outdir",
      join(dir, "out"),
    ];
    const output = run(wrangler, args);
    expect(output).toContain("QUOTA");
    expect(output).toContain("MARKETCHECK_API_KEY");
    expect(output).not.toMatch(/unexpected field/i);
    expect(existsSync(join(dir, "out/worker.js"))).toBe(true);
  });
});
