import { inspect } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { monthlyBudget } from "../src/budget.js";
import { handlePriceCheck } from "../src/handler.js";
import { marketCheckSearch } from "../src/marketcheck.js";

const KEY = "made-up-marketcheck-key"; // credential-scan: allow
const RAW = "raw-reply-text";
const TIMEOUT_MS = 20;

const corolla = {
  make: "Toyota",
  model: "Corolla",
  trim: "LE",
  year: "2025",
  miles: "45141",
  zip: "84058",
};

/** A store with no count yet, so the monthly limit lets every search through. */
const budget = monthlyBudget({ get: () => Promise.resolve(null), put: () => Promise.resolve() });

const urlWithKey = (input: unknown) => `failed: ${String(input)}`;

/** Every made-up reply has a usable count, so the monthly limit logs nothing. */
const headers = { "Quota-Remaining": "400" };

const reply =
  (body: string, status = 200): typeof fetch =>
  () =>
    Promise.resolve(new Response(body, { status, headers }));

/** Never answers. It settles only when its signal aborts, as `fetch` does. */
const silent: typeof fetch = (input, init) =>
  new Promise((_, reject) => {
    init?.signal?.addEventListener("abort", () => reject(new Error(urlWithKey(input))));
  });

/** Sends the headers and the start of the body, then nothing until its signal aborts. */
const stalled: typeof fetch = (input, init) => {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{"num_found": 1, "listings": ['));
      init?.signal?.addEventListener("abort", () => controller.error(new Error(urlWithKey(input))));
    },
  });
  return Promise.resolve(new Response(body, { status: 200, headers }));
};

type Failure = [string, typeof fetch, (() => Promise<string>)?];

const failures: Failure[] = [
  ["MarketCheck does not answer in time", silent],
  ["the reply stalls after the headers", stalled],
  ["the error reply contains the key", reply(`{"message":"${RAW}: bad api_key ${KEY}"}`, 401)],
  ["MarketCheck replies with a server error", reply(`${RAW} ${KEY}`, 500)],
  [
    "the network fails",
    (input) =>
      Promise.reject(new TypeError(urlWithKey(input), { cause: new Error(urlWithKey(input)) })),
  ],
  [
    "the key cannot be read",
    reply('{"num_found":0,"listings":[]}'),
    () => Promise.reject(new Error(`secret store: ${KEY}`)),
  ],
  [
    "the key lookup never answers",
    reply('{"num_found":0,"listings":[]}'),
    () => new Promise<string>(() => {}),
  ],
  ["the reply is not JSON", reply(`${KEY} ${RAW}`)],
  ["the reply is null", reply("null")],
  ["the reply has no listings", reply(`{"message":"${RAW} ${KEY}"}`)],
  ["the listings are not a list", reply(`{"num_found":1,"listings":"${RAW} ${KEY}"}`)],
];

/** Everything written to any console method, with causes and stacks. */
let logged: { method: string; text: string }[] = [];

beforeEach(() => {
  logged = [];
  const methods = console as unknown as Record<string, (...args: unknown[]) => void>;
  for (const method of Object.keys(methods)) {
    if (typeof methods[method] !== "function") continue;
    vi.spyOn(methods, method).mockImplementation((...args) => {
      logged.push({ method, text: args.map((arg) => inspect(arg, { depth: 10 })).join(" ") });
    });
  }
});

afterEach(() => {
  vi.restoreAllMocks();
});

function expectNoSecrets(text: string) {
  expect(text).not.toContain(KEY);
  expect(text).not.toContain(RAW);
  expect(text).not.toContain("api_key");
  expect(text).not.toContain("api.marketcheck.com");
}

/** Fails with a plain message, not a test timeout, when nothing ever settles. */
function within<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("no answer after 1 s: no time limit")), 1_000);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

describe("price-check", () => {
  it("AC-6: cancels the request to MarketCheck when time runs out", async () => {
    let signal: AbortSignal | null | undefined;
    const search = marketCheckSearch(
      () => Promise.resolve(KEY),
      budget,
      (input, init) => {
        signal = init?.signal;
        return silent(input, init);
      },
      TIMEOUT_MS,
    );
    await expect(within(search({ ...corolla, year: 2025, miles: 45_141 }))).rejects.toThrow();
    expect(signal?.aborted).toBe(true);
  });

  it.each(failures)(
    "AC-6: answers 502 and keeps the key off the page and the logs when %s",
    async (_, fetcher, getApiKey = () => Promise.resolve(KEY)) => {
      const search = marketCheckSearch(getApiKey, budget, fetcher, TIMEOUT_MS);
      const request = new Request("https://app.example/", {
        method: "POST",
        body: new URLSearchParams(corolla),
      });

      const response = await within(handlePriceCheck(request, search));
      const page = await response.text();

      expect(response.status).toBe(502);
      expect(page).toMatch(/could not get listings/i);
      expectNoSecrets(page);
      expect(logged.map((line) => line.method)).toEqual(["error"]);
      expectNoSecrets(logged[0]!.text);

      // The error itself is clean too, so no other caller can leak it.
      const error = await within(
        search({ ...corolla, year: 2025, miles: 45_141 }).then(
          () => null,
          (reason: unknown) => reason,
        ),
      );
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).cause).toBeUndefined();
      expectNoSecrets(inspect(error, { depth: 10 }));
    },
  );
});
