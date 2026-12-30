---
spec: none
---

# template-handoffs: handoff

## Next session

Start line: `Delete the template's own handoffs from docs/handoffs/`, in a new session from latest main, once the human has said yes.

Now: branch none, uncommitted none, last `pnpm check` passed, next action ask the human, then delete the five files below and this one in one PR.

Read: this file, and path A step 5 of the README in `sam-bush-projects/ai-bootstrap`.

Lessons:

- Five handoffs came with the template copy and are its open work: `approval-rules`, `cross-pr-conflicts`, `grill-me`, `model-selection` and `template-sync`. None was changed here. The template still tracks all five; its `cross-pr-conflicts` is newer (ai-bootstrap #138 added open follow-ups). The template now tells a copy to delete them.
- `session-per-slice.md` stays: a test needs it.
