# Human setup ledger

Every step only a human can do, in one place. An agent never does these steps; it gives the command, and after the human runs it, checks the result with the Verify command and updates this file.

- A PR that needs a new human step adds a row here, as well as listing it under Risks.
- State is as last verified. Update the date when you check.
- `pnpm setup:check` checks the repository settings below (ruleset, secret scanning, labels, auto-merge) and lists pending live procedures. Always add `--no-template` (`pnpm setup:check --no-template`), since this repo isn't a template. Run it where `gh` is signed in; the sandbox hides `GH_TOKEN`.

## Repository settings

Last verified 2026-12-27 against `sam-bush-projects/car-negotiator`, read with `gh api`. Rows still pending were not checked.

| Step                                          | Command (human)                                                                                                                                                                                                                                                                                                                   | Verify (anyone)                                                                                                                                                                              | State                                    |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Apply the `main` ruleset from the file        | No ruleset yet: `gh api -X POST repos/sam-bush-projects/car-negotiator/rulesets --input docs/github/ruleset-main.json`. One made in the UI: `gh api -X PUT repos/sam-bush-projects/car-negotiator/rulesets/<id> --input docs/github/ruleset-main.json`. Not while the merge queue is on: the file has no queue rule (notes below) | `gh api repos/sam-bush-projects/car-negotiator/rulesets/<id> --jq '[.rules[].type], .bypass_actors'` lists `deletion`, `non_fast_forward`, `pull_request`, `required_status_checks` and `[]` | done 2026-12-27 (ruleset `30610743`)     |
| Require `pr-title` in the live `main` ruleset | Nothing extra: `docs/github/ruleset-main.json` already requires `check` and `pr-title`, so the row above covers it                                                                                                                                                                                                                | `gh api repos/{owner}/{repo}/rules/branches/main --jq '.[].parameters.required_status_checks[]?.context'` prints `check` and `pr-title`                                                      | done 2026-12-27, with the row above      |
| Secret scanning and push protection           | `gh api -X PATCH repos/sam-bush-projects/car-negotiator -f "security_and_analysis[secret_scanning][status]=enabled" -f "security_and_analysis[secret_scanning_push_protection][status]=enabled"`                                                                                                                                  | `gh api repos/sam-bush-projects/car-negotiator --jq .security_and_analysis` shows both `enabled`                                                                                             | done 2026-12-27                          |
| `retro` label                                 | `gh label create retro`                                                                                                                                                                                                                                                                                                           | `gh label list --search retro`                                                                                                                                                               | done 2026-12-27                          |
| `template-sync` label, if there's a ledger    | `gh label create template-sync -R <owner>/<repo>`                                                                                                                                                                                                                                                                                 | `gh label list -R <owner>/<repo> --search template-sync`                                                                                                                                     | done 2026-12-27                          |
| CI AI reviewer (optional, costs your plan)    | `claude setup-token`, then `gh secret set CLAUDE_CODE_OAUTH_TOKEN`; `gh label create ai-review`; `gh workflow enable ai-review.yml`                                                                                                                                                                                               | `gh secret list` names the secret; `gh workflow list` shows `ai-review` active                                                                                                               | optional, not set up                     |
| Merge queue (optional, org-owned repos)       | `gh api -X POST repos/{owner}/{repo}/rulesets --input docs/github/ruleset-merge-queue.json`, only if the queue is off. Read the merge queue notes below first                                                                                                                                                                     | `gh api repos/{owner}/{repo}/rules/branches/main --jq '.[].type'` lists `merge_queue`                                                                                                        | on since 2026-12-27 (ruleset `30610744`) |
| Allow auto-merge, if the merge queue is on    | `gh api -X PATCH repos/{owner}/{repo} -F allow_auto_merge=true`. Without it GitHub refuses `pnpm pr:queue`, even with the queue on                                                                                                                                                                                                | `gh api repos/{owner}/{repo} --jq .allow_auto_merge` prints `true`                                                                                                                           | done 2026-12-27                          |
| Claude credential for `conflict-autofix`      | `claude setup-token`, then `gh secret set CLAUDE_CODE_OAUTH_TOKEN` and paste the token (the CI AI reviewer uses the same secret)                                                                                                                                                                                                  | `gh secret list` names it                                                                                                                                                                    | pending                                  |
| Claude GitHub App for `conflict-autofix`      | Install https://github.com/apps/claude on the repository                                                                                                                                                                                                                                                                          | The repository is listed in the app's installation settings                                                                                                                                  | pending                                  |
| `conflict-autofix` labels                     | `gh label create conflict-autofix-failed`; `gh label create no-conflict-autofix`                                                                                                                                                                                                                                                  | `gh label list` shows both (`--search conflict-autofix` misses one)                                                                                                                          | done 2026-12-27                          |

Use the ruleset file, not the GitHub UI. The UI is easy to leave half-saved, and the file is what pr-loop AC-9 tests.

Merge queue notes:

- Turn the queue on with its own ruleset file, `ruleset-merge-queue.json`. Then a `PUT` of `ruleset-main.json` over the `main` ruleset stays safe. If someone adds a queue rule inside `main` instead, that `PUT` turns the queue off.
- `ruleset-merge-queue.json` sets a 15-minute check timeout, the same as the CI job timeout, so a slow or late-starting run can drop a PR from the queue. Consider raising it before you apply the file.
- To turn the queue off, delete only its own `merge-queue` ruleset: `gh api -X DELETE repos/{owner}/{repo}/rulesets/<id>`. Never delete the `main` ruleset: it holds the branch protection.

## Machines and sessions

| Step                                               | Command (human)                                                                                                                                                                                                                                                                                                                                                                                            | Verify                                                                         | State                                                                              |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| Node 26                                            | Put a Node 26 from https://nodejs.org/dist/latest-v26.x/ first on `PATH`. Cloud threads start on Node 22. In each: `. /opt/nvm/nvm.sh --no-use && nvm install 26`, then `npm i -g` the pnpm version in `packageManager`, and link `node` and `pnpm` into `~/.local/bin`, which is ahead of Node 22 on the agent's `PATH`. To stop repeating it, put those commands in the cloud environment's setup script | `node -v` prints `v26.`                                                        | check on each machine; needed in each cloud thread                                 |
| Node and pnpm on the bare `PATH` (pre-commit hook) | Link `node` and `pnpm` into `~/.local/bin`, or point `SIMPLE_GIT_HOOKS_RC` at a file that exports `PATH`                                                                                                                                                                                                                                                                                                   | `env -i PATH=/usr/bin:/bin sh -c 'command -v pnpm'` (or commit a no-op change) | check on each machine                                                              |
| Sandbox dependencies (Linux)                       | `sudo apt-get install -y bubblewrap socat`                                                                                                                                                                                                                                                                                                                                                                 | `command -v bwrap socat`                                                       | check on each machine                                                              |
| `jq`                                               | `sudo apt-get install -y jq`. The `cross-pr-conflicts` AC-9 tests in `pnpm check` run the workflow's shell with the real `jq`                                                                                                                                                                                                                                                                              | `jq --version` prints a version                                                | already in cloud threads and GitHub's `ubuntu-latest`; check on each other machine |
| Ubuntu 24.04+: let `bwrap` create user namespaces  | Give `bwrap` an AppArmor profile with `userns` (Ubuntu's [user namespace restriction](https://discourse.ubuntu.com/t/understanding-apparmor-user-namespace-restriction/58007))                                                                                                                                                                                                                             | In a sandboxed Claude session, `git status` works                              | check on each machine                                                              |
| Cloud environment, single-repo sessions            | Add `apt-get install -y bubblewrap socat` to the environment's setup script                                                                                                                                                                                                                                                                                                                                | A new cloud session on `main` starts                                           | not needed for claude.ai project threads, which don't load `.claude/settings.json` |
| GitHub MCP token                                   | `read -rs GITHUB_MCP_PAT && export GITHUB_MCP_PAT` in the shell that starts Claude Code (scopes: GitHub MCP token, below)                                                                                                                                                                                                                                                                                  | `/mcp` in Claude Code shows `github` connected                                 | pending: a token covers one repository, so this one needs its own                  |
| Remove an unexpected `.claude/settings.local.json` | Delete it if you didn't create it: it can auto-approve MCP servers                                                                                                                                                                                                                                                                                                                                         | `ls .claude/settings.local.json` fails                                         | check on each machine                                                              |

Status line: the project `statusLine` replaces your own. To keep yours, set `statusLine` in `.claude/settings.local.json`; you lose the usage warning unless your script pipes its stdin to `.claude/hooks/run.sh statusline`.

## GitHub MCP token

- A fine-grained personal access token, for this repository only, with read-only permissions: Metadata, Contents, Issues, Pull requests, Actions.
- Load it into the shell that starts Claude Code:

  ```sh
  read -rs GITHUB_MCP_PAT && export GITHUB_MCP_PAT
  ```

- Never put the token in a file: not `.mcp.json`, not a dotfile, not `~/.bashrc`, not shell history.
- One exception (product owner, 2026-12-13): a token file outside every repo, such as `~/.config/claude-mcp/github-token`, read by a `claude` shell function at launch. It needs `chmod 600`, and the human's `~/.claude/settings.json` must deny reading it:

  ```json
  {
    "permissions": { "deny": ["Read(~/.config/claude-mcp/**)"] },
    "sandbox": { "filesystem": { "denyRead": ["~/.config/claude-mcp/"] } }
  }
  ```

  Excluded commands (`gh`, `git push`, …) run outside the sandbox and can still read it.

- Without `GITHUB_MCP_PAT` the server does not connect; the rest of the session works. Cloud sessions have no token and use `gh` as before.

## price-check pilot

The human steps to deploy `price-check` for the pilot, in this order. State as of 2026-12-29. No tester emails, addresses or IDs go in this repo.

| Step                                 | Command (human)                                                                                                                                                         | Verify                                                        | State                                                |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------- |
| 1. Turn on Cloudflare Zero Trust     | Dashboard > Zero Trust, choose a team name, Free plan. It asks for payment details; the Free plan isn't charged                                                         | Zero Trust opens on its overview, showing the Free plan       | pending: not enabled on the account as of 2026-12-29 |
| 2. Add the One-time PIN login method | In Zero Trust, add the One-time PIN login method. The default login is a Cloudflare account, and testers may not have one                                               | One-time PIN is listed under the login methods                | pending                                              |
| 3. Agree to MarketCheck's free plan  | The product owner agrees that it may be used for the pilot: see "Before testers get access" in [the handoff](handoffs/price-check.md). Needed before testers get access | The product owner's answer is recorded                        | pending                                              |
| 4. Deploy (commands below)           | `SECRETS_STORE_ID=<id> pnpm run deploy:app`, from `packages/app`                                                                                                        | The address shows the app's own 403 page until step 5 is done | pending                                              |
| 5. Turn on Access for the Worker     | Workers & Pages > `price-check` > Access > Protect this Worker behind Access > All traffic. Then edit its policy (below)                                                | The live check below                                          | pending                                              |
| 6. Live check of price-check AC-10   | The steps below                                                                                                                                                         | Result recorded in `docs/specs/price-check.md`                | pending                                              |

Step 4, from `packages/app`, after `pnpm install`:

1. `pnpm exec wrangler login`
2. `pnpm exec wrangler secrets-store store list --remote` shows the store ID.
3. `pnpm exec wrangler secrets-store secret list <id> --remote` must list a secret named `MARKETCHECK_API_KEY`, the MarketCheck key.
4. `SECRETS_STORE_ID=<id> pnpm run deploy:app`. If the sign-in has several accounts, set `CLOUDFLARE_ACCOUNT_ID` too.

Until step 5 is done, every visitor gets the app's own 403 page.

Step 5 policy: when you turn Access on, pick the "Cloudflare account" option, so that only account members get in until the list is set. Then Zero Trust > Access > Applications, edit the Worker's policy to action Allow, Include > Emails, listing the testers. Never put the emails in the repo.

Step 6, the live check:

1. In a private window, open the address signed out, then try an email that is not on the list. You get the sign-in page or no code, never the form.
2. Sign in with a listed email. Search 2025 Toyota Corolla LE, 45,141 miles, ZIP 84058. An estimate with at least 5 cars appears.
3. `curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' https://price-check.<subdomain>.workers.dev/` prints `302` and a `cloudflareaccess.com` address.
4. Record the date and result under "Live procedure results" in `docs/specs/price-check.md`, with no address, emails or IDs.

To undo: `pnpm exec wrangler delete price-check`, from `packages/app`. Then delete what stays behind in the dashboard: its KV namespace and its Access application. To only shut testers out, remove them from the policy.

## Pending live procedures

These rows came with the template. They prove the harness itself, and `sam-bush-projects/ai-bootstrap` tracks them, so dates, states and PR numbers here are the template's: `done in the template` was not checked here. None blocks product work. New specs in this repo add their own rows.

A spec stays `approved (… pending after merge)` until these are recorded in it. Each needs the setting or the machine named. Run them before starting the next layer, or note here why not.

| Spec                   | Criterion   | Needs                                                                             | State                                                               |
| ---------------------- | ----------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| hooks                  | AC-13       | A local session on `main` with the hooks loaded                                   | done in the template 2026-12-13                                     |
| mcp                    | AC-6        | A local session with `GITHUB_MCP_PAT` set                                         | done in the template 2026-12-13                                     |
| pr-loop                | AC-8 case 4 | The CI reviewer turned on (row above)                                             | done in the template 2026-12-25 (PRs 96 and 97)                     |
| pr-loop                | AC-9        | The ruleset applied from the file                                                 | done in the template 2026-12-13                                     |
| guardrails             | AC-9        | A local sandboxed session (the `claude` VM)                                       | done in the template 2026-12-13 except step 8 (pending)             |
| guardrails             | AC-10       | Secret scanning and push protection on                                            | done in the template 2026-12-13                                     |
| learning-loop          | AC-11       | `retro` label, `gh workflow run retro.yml`                                        | done in the template 2026-12-13                                     |
| learning-loop          | AC-12       | A retro run with the `retro` skill                                                | done in the template 2026-12-13 (`docs/retros/2026-W50.md`, PR #19) |
| setup-check            | AC-7        | `pnpm setup:check` where `gh` is signed in, after merge                           | done in the template 2026-12-13: 5 ok, 0 fail, exit 0               |
| vertical-slices        | AC-12       | `pnpm retro:collect` where `gh` is signed in, after merge                         | failed in the template 2026-12-16 (PR 24 at 441 core lines)         |
| pre-push-review        | AC-10       | A local session on the `claude` VM with the hooks loaded                          | done in the template 2026-12-16                                     |
| agent-commits          | AC-5        | `pnpm retro:collect` after merge, `gh` signed in                                  | done in the template 2026-12-16                                     |
| merge-main-before-push | AC-5        | A local session on the `claude` VM with the hooks loaded, after merge             | pending                                                             |
| session-per-slice      | AC-7        | Next spec's 2+ slices, each in a new session, after merge                         | pending                                                             |
| cross-pr-conflicts     | AC-6        | Two open PRs that conflict, `pr-conflicts` workflow run, after merge              | pending                                                             |
| cross-pr-conflicts     | AC-8        | The queue on (row above) and two scratch PRs, after merge                         | pending                                                             |
| conflict-autofix       | AC-5        | The `conflict-autofix` rows above, then scratch PRs, after merge                  | done in the template 2026-12-23                                     |
| template-sync          | AC-8        | job-alerts' port merged and its `template-sync` label (row above)                 | pending                                                             |
| model-selection        | AC-5        | One slice built in a local session on Opus, after slice 1 merges                  | pending                                                             |
| agent-queue            | AC-7        | A green PR the human asked to queue, in a cloud thread; the same for a draft      | done in the template 2026-12-23 (PRs 76, 79 and 82)                 |
| context-budget         | AC-5        | Read `merge-guard.mjs`; an `InstructionsLoaded` hook logs `hooks.md`              | done in the template 2026-12-23 (container hook log, cloud thread)  |
| grill-me               | AC-5        | `/grill-me <idea>` with a real idea in Claude Code in this repo, after merge      | pending                                                             |
| grill-me               | AC-9        | In a new session, describe a new idea without naming a skill, once slice 2 merges | pending                                                             |
| review-verdicts        | AC-5        | A scratch branch with an unsafe workflow; start at `open-pr` step 7               | done in the template 2026-12-25                                     |
| review-verdicts        | AC-10       | Remove, then restore, the `Reviewer (in session)` line of an open PR              | done in the template 2026-12-25 (PR 96)                             |
| review-verdicts        | AC-13       | CI reviewer on; a human labels `ai-review` a PR that breaks a criterion           | done in the template 2026-12-25 (PR 97)                             |
| refactor-step          | AC-8        | The next slice built with `/implement-spec`, after slice 1 merges                 | done in the template 2026-12-25                                     |
| approval-rules         | AC-5        | The next approved spec built in a cloud thread, after merge                       | pending                                                             |
| retro-collect-accuracy | AC-5        | `pnpm retro:collect --since 2026-12-13` after merge, `gh` signed in               | done in the template 2026-12-26                                     |
| commit-conventions     | AC-7        | The Require `pr-title` row (above), then a draft PR with a bad title, after merge | done in the template 2026-12-26 (PR 122)                            |
| usage-handoff          | AC-6        | Trusted local Pro or Max session, after merge. `check` is red at 1: restore it    | done in the template 2026-12-26                                     |
| price-check            | AC-10       | The price-check pilot steps (above), after merge                                  | pending                                                             |
| retro-collect-week     | AC-5        | After merge, `gh` signed in: the collector for 2026-12-21 to 2026-12-27           | done 2026-12-30                                                     |
