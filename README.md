# car-negotiator

A website that helps people buy a used car from a dealer for less. It finds local comparisons, works out a fair price and negotiates with dealers by email. The customer approves every email before it is sent.

Status: no product code yet. This repository holds the development harness, copied from [ai-bootstrap](https://github.com/sam-bush-projects/ai-bootstrap).

- Start here: [`AGENTS.md`](AGENTS.md)
- Specs: [`docs/specs/`](docs/specs/README.md)
- Human setup and its state: [`docs/setup.md`](docs/setup.md)
- How the harness was built: [`docs/harness-plan.md`](docs/harness-plan.md)
- Lessons so far: [`docs/retros/`](docs/retros/README.md)

## Work on it

1. Install and check: `pnpm install`, then `pnpm check`.
2. Do the human setup in [`docs/setup.md`](docs/setup.md) **before** the first feature. Verify each row and set its state.
3. Start your first feature by describing it. A new idea starts with the `grill-me` interview, unless you say skip, and `write-spec` then drafts the spec from the agreed brief.
4. When a feature adds a sensitive folder, such as one that fetches other sites, add its path to `.github/security-paths.txt`. A change to a listed path needs a security review before the push.

## Keep it improving

Every Monday `retro.yml` opens a `Retro: week of <date>` issue. Run the `retro` skill on it. Lessons that apply to any repo go into [`docs/harness-bootstrap-prompt.md`](docs/harness-bootstrap-prompt.md) as well as this repo's rules.
