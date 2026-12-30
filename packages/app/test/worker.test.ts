// The Worker entry: nothing without Cloudflare Access, the price check with it.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import worker from "../src/worker.js";

const reply = readFileSync(
  new URL("fixtures/marketcheck/corolla-search.json", import.meta.url),
  "utf8",
);
const corolla = {
  make: "Toyota",
  model: "Corolla",
  trim: "LE",
  year: "2025",
  miles: "45141",
  zip: "84058",
  vin: "TESTVIN0000000001",
};

/** Made-up bindings and a stubbed `fetch`. `remaining` is the count MarketCheck replies with. */
function app(remaining = "400") {
  const data = new Map<string, string>();
  const env = {
    MARKETCHECK_API_KEY: { get: vi.fn(() => Promise.resolve("test-key")) },
    QUOTA: {
      get: vi.fn((key: string) => Promise.resolve(data.get(key) ?? null)),
      put: vi.fn((key: string, value: string) => {
        data.set(key, value);
        return Promise.resolve();
      }),
    },
  };
  const fetcher = vi.fn<typeof fetch>(() =>
    Promise.resolve(new Response(reply, { headers: { "Quota-Remaining": remaining } })),
  );
  vi.stubGlobal("fetch", fetcher);
  const send = async (ctx: { access?: unknown }, method = "GET", path = "/") => {
    const body = method === "POST" ? new URLSearchParams(corolla) : null;
    const request = new Request(`https://app.example${path}`, { method, body });
    const response = await worker.fetch(request, env, ctx);
    return { status: response.status, headers: response.headers, page: await response.text() };
  };
  return { data, env, fetcher, send };
}

const signedIn = { access: { aud: "made-up-audience" } };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("price-check", () => {
  it.each([
    ["GET", "/"],
    ["POST", "/"],
    ["GET", "/other"],
  ])("AC-10: answers %s %s with 403 when Access did not let it in", async (method, path) => {
    const { env, fetcher, send } = app();
    const refused = await send({}, method, path);
    expect(refused.status).toBe(403);
    expect(refused.page).toContain("<!doctype html>");
    expect(refused.page).not.toContain("<form");
    const form = await app().send(signedIn);
    for (const name of ["content-type", "content-security-policy"]) {
      expect(refused.headers.get(name)).toBe(form.headers.get(name));
    }
    expect(env.MARKETCHECK_API_KEY.get).not.toHaveBeenCalled();
    expect(env.QUOTA.get).not.toHaveBeenCalled();
    expect(env.QUOTA.put).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("AC-10: shows the form and runs a search for a signed-in person", async () => {
    const { data, fetcher, send } = app();
    const form = await send(signedIn);
    expect(form.status).toBe(200);
    expect(form.page).toContain("<form");
    const result = await send(signedIn, "POST");
    expect(result.status).toBe(200);
    expect(result.page).toContain("Estimate: $20,300");
    expect(fetcher).toHaveBeenCalledTimes(1);
    const url = new URL(fetcher.mock.calls[0]![0] as URL);
    expect(url.searchParams.get("api_key")).toBe("test-key");
    expect([...data.values()].join()).toContain("400");
  });

  it("AC-10: keeps the monthly limit in the QUOTA store", async () => {
    const { fetcher, send } = app("50");
    expect((await send(signedIn, "POST")).status).toBe(200);
    expect((await send(signedIn, "POST")).status).toBe(429);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
