# CLAUDE.md — Rules for Claude Code on this repo

You are pair-programming with the project owner. He does not write code himself.
He reviews diffs and makes product decisions. You write the code.

Read this file in full at the start of every session. `ARCHITECTURE.md`
is the map — what every folder in the repo is responsible for; read it
before you decide where a new file goes. Then read `DEVLOG.md`
(reverse-chronological log) to find the current state and pick up from there.
`DEVLOG.md` holds the **current week**; older weeks are split into
`docs/devlog/YYYY-Www.md` (months, `YYYY-MM.md`, through November 2026) and
indexed from the top of `DEVLOG.md`. Read the current week by default and
reach for an archive only when you need history that far back — the whole log
is several MB and will not fit in one context.
v1 has shipped — there is no IMPLEMENTATION.md / phase backlog. Work is now
ad-hoc fixes, polish, and feature requests from the owner / first agent.

---

## 0. Behavioral guidelines (read before every task)

These bias toward caution over speed. For trivial tasks, use judgment.

### 0.1 Think before coding
**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them — don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

### 0.2 Simplicity first
**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

### 0.3 Surgical changes
**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it — don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: every changed line should trace directly to the user's request.

### 0.4 Goal-driven execution
**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:

```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it
work") require constant clarification.

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer
rewrites due to overcomplication, and clarifying questions come before
implementation rather than after mistakes.

---

## 1. Positioning (do not drift)

Percho is for **all US homebuyers**. The US homebuyer pool is multilingual —
non-English buyers (Spanish, Chinese, Vietnamese, Korean, …) are part of the
target audience, not a separate Chinese-community spinoff. Concretely:

- The **buyer's app** is in English, Chinese, Korean, Spanish and Vietnamese
  (owner, 2026-12-21: 「做 所有语言都一起做」; phase1123). English is still what
  is written: code, server and database speak it, and a line is put in the
  buyer's language as it is drawn (`apps/mobile/components/Text.tsx`). **A new
  line on a buyer's screen needs its row in
  `packages/shared/src/lang-words/`** — a test names the ones that lack it.
  Language never enters ranking: every language sees the same places in the
  same order. A listing's description is never translated (FMLS §3.7).
- A client's **Community Picks page** (`/p/<code>`, and the app's own screen of
  it) is in the one of the five its agent chose when sending it (owner,
  2026-12-22: 「发送picks的时候agent选择语言 不要在这个网页里给5种语言的选项」;
  phase1134–1135; it takes back 「不要中文 全英文就好」). The page offers no
  choice. Its words are in `apps/web/app/p/[code]/words.ts` and
  `lang-words/picks.ts`; what an agent or a client wrote stays as written.
- The agent's screens, the admin console, the rest of the public site and the
  listing schema: **English only** (no `_zh` fields, no bilingual UI in the
  data layer).
- The one exception in the console: **`/review`** offers English or Chinese,
  the reviewer's choice at the top (owner, 2026-12-25: 「能不能给review页面也
  支持中文？？」; phase1272). Its words are in `apps/web/app/review/words.ts`;
  what is stored (a reason, a note) and what a film says stay as written.
- Buyer-facing **marketing copy generators** MAY emit multiple languages
  when the agent opts in — that's how a US listing agent reaches a
  multilingual buyer pool. Platforms popular with those buyers (Rednote /
  小红书, WeChat Moments) are allowed in the social copy panel for the same
  reason. Pivot date: 2026-06-22 (Phase 48), confirmed by owner.
- Variable / Tailwind class names: English. No Chinese identifiers in code.

If any of the above creep further (e.g. into the schema, the dashboard's
chrome or the site), strip it. Surface it in the PR description.

---

## 2. Workflow

### 2.1 Four non-negotiable rules

These are mandated by the owner. Breaking any of them ends the session badly:

0. **Never use a personal Anthropic API key. Use the `claude` CLI directly
   with its normal auth.** Owner decision 2026-08-17: stop using AWS Bedrock
   for Claude Code — invoke the `claude` binary bare (no wrapper script).
   Concretely:
   - Run Claude Code as plain `claude` (no `scripts/claude-bedrock.sh`, no
     `CLAUDE_CODE_USE_BEDROCK`). Normal CLI auth applies.
   - Do NOT add `ANTHROPIC_API_KEY` to `.env.local` or any dotfile.
   - Do NOT downgrade to sonnet/haiku to save money, including for
     "small/fast" subagent calls. Opus-5 only.

   Background: Bedrock was adopted on 2026-07-26 after an EC2 session loaded
   the owner's personal key from `.env.local` and burned ~$55 of it in 18
   minutes. The key was removed and `scripts/claude-env.sh` deleted. Bedrock
   is now retired by owner decision; the plain `claude` CLI with its own auth
   is the supported path.

   EXCEPTION (owner 2026-12-12, phase1012): 「规则变了可以在监控下用 不要
   浪费了credit」 — his prepaid Anthropic credit (expires ~2026-12-14) may
   be spent by the PIPELINE's text steps through `apps/web/lib/ai/claude.ts`
   only: key in `~/.config/percho/anthropic-key` (never `.env.local`, never
   `ANTHROPIC_API_KEY`), every call in the ledger, hard cap
   (`pnpm --filter @percho/web claude:spend`). Agent sessions still run on
   the plain CLI auth.

   NOTE: nothing in `apps/` or `scripts/` reads
   `process.env.ANTHROPIC_API_KEY` any more (checked 2026-12-13); the one
   Claude entry point is `apps/web/lib/ai/claude.ts`. Do not add a read of it.

1. **No false completion claims.** Never say "merged" / "pushed" / "deployed" /
   "done" without first running `git log origin/main --oneline -5` (or the
   relevant remote ref) and quoting the actual commit SHA back to the user.
   Local commits are NOT pushed. A pushed branch is NOT merged. Inventing SHAs
   in conversation is a fireable offense in this codebase.

2. **DEVLOG.md is reverse chronological.** Newest entry at the TOP, not
   appended at the bottom. When you add an entry, insert it directly after the
   `## Archive` index block (above the most recent existing entry). Each entry
   leads with `## YYYY-MM-DD HH:MM UTC — <title>`.

   **Rotation** (weekly since 2026-12-13, owner's word — a month had reached
   2 MB): `DEVLOG.md` carries only the current ISO week, Monday–Sunday UTC.
   When the week turns, move the finished week's entries into
   `docs/devlog/YYYY-Www.md` (newest-first, same format), add a line for it
   under `## Archive`, and start the new week in `DEVLOG.md`. Never let the
   live file grow past a few hundred KB — it is read at the start of every
   session.

3. **One branch per phase, not per task.** Branch name is `phaseN/<phase-slug>`
   (e.g. `phase1/auth-and-dashboard`, `phase2/video-upload`). All tasks within
   a phase commit to that single branch. Merge to main ONCE at phase end after
   all tasks in the phase are verified. Per-task branches create merge
   complexity and deploy noise — don't.

### 2.2 Standard flow

1. **Always read DEVLOG.md first** at the start of a session — newest entry
   at the top tells you what actually happened most recently. Pick up from
   the last unresolved item or the user's current ask. Only open
   `docs/devlog/` when you actually need older history.
2. **Plan before coding.** For each task, post a short plan (3-6 bullets)
   before touching files. Wait for user OK on non-trivial work.
3. **Commit messages**: imperative, prefix with phase + task:
   `phase2.3: add tus uploader`.
4. **Verify before claiming done.** Push branch → wait for Vercel preview →
   verify via browser tools (HTTP-level + UI screenshot) → ask user for any
   cookie-bound or email-flow checks that need their Mac. Only THEN say
   "verified".
5. **Development log (DEVLOG.md)**: this is the project's institutional memory.
   Update it **incrementally**, not at session end. **Insert each new entry at
   the TOP** (reverse chronological — see §2.1 rule 2). Add an entry whenever
   you: start a task, make a design decision, hit a bug/blocker, investigate a
   problem, complete a milestone, discover a tradeoff, or change an assumption.

   Entry format (keep concise but informative — another engineer should be
   able to reconstruct project history from DEVLOG.md alone, without reading
   commits):

   ```
   ## YYYY-MM-DD HH:MM — <short title>

   **Objective**: what you're trying to accomplish
   **Actions**: files modified / commands run / infra changes
   **Decisions**: alternatives considered, why you picked this one
   **Issues**: errors, blockers, unexpected behavior
   **Resolution**: how it was resolved + remaining risks
   **Learnings**: discoveries, future recommendations
   **Next steps**: recommended actions for the next session
   ```

   Rules:
   - When resuming work, read the most recent DEVLOG entries first to
     reconstruct state. Summarize current state before starting new work.
   - Highlight assumptions, tech debt, and unresolved risks explicitly.
   - If a task spans sessions, reference the prior entry by date+title.
   - Before ending a session, ensure all significant work is logged.

6. **Release notes (RELEASE.md)**: this is the **non-technical** changelog —
   read by Vivian and other product stakeholders who don't read code.
   - **Newest at the top**, reverse chronological.
   - Update on every push to `main` that has user-visible impact (UI changes,
   new features, bug fixes users would notice). Skip pure refactors or
   internal-only changes.
   - **No code/file/library/SHA names.** Write what a user would say:
   "auto-save in the listing editor", not "added debounced useEffect in
   EditListingForm.tsx".
   - Follow the standard template at the bottom of RELEASE.md (🚀 Features /
   ✨ Improvements / 🐛 Bug Fixes / 🔧 Technical / ⚠️ Known Issues /
   📈 Metrics).
   - **Versioning (updated 2026-07-19)**: `v<major>.<minor>` only. Bump
   `minor` for a meaningful new capability (a story you can pitch). Bump
   `major` for a big product step. **No patch numbers. No `v0.x` — we are
   already at v1 internally.** Bug fixes and small polish do NOT bump the
   version; they get appended as dated bullets under the current version:

   ```
   ## v1.2 — <headline title>

   Feature summary paragraph. What users can now do that they couldn't before.

   ### 2026-07-15
   - Fix upload issue on large photos
   - Improve nearby feed load speed

   ### 2026-07-14
   - Fix login redirect on Safari
   ```

   Rationale (per owner, 2026-07-19): users understand it, marketing can
   pitch each minor as a story, PMs don't drown in patch soup.
   - DEVLOG.md (engineer-facing) and RELEASE.md (product-facing) are both
   updated — they are NOT the same document.

---

## 2.5 Multi-agent workspace protocol (READ BEFORE EDITING FILES)

**Do NOT edit files under `~/Workspace/Percho` directly.** It's the shared
reference worktree pinned on `main`. Multiple agents (Claude Code, Codex,
Hermes subagents, humans) run in parallel — writing to `~/Workspace/Percho`
causes merge conflicts and lost work.

Instead, claim one of the eight dedicated worktrees
(`~/Workspace/Percho-ws1` … `~/Workspace/Percho-ws8`), each with its own
long-lived branch `agent/wsN` and its own `node_modules`.
All share `~/Workspace/Percho/.git`, so `git fetch` in one updates all.

**Registry:** `~/Percho-workspaces.json` (flock-guarded — never hand-edit while
agents are running).
**CLI:** `ws` (installed at `~/bin/ws`, on PATH).

### At session start

```bash
# 1. Check the pool
ws list

# 2. Claim an idle workspace. Prints the path. Non-zero exit if all busy.
path=$(ws claim <task-slug> --by <agent-name>)  # e.g. --by codex, --by claude-code
cd "$path"

# 3. Fetch latest and branch off origin/main for the actual phase work
git fetch origin
git checkout -B phaseN/<slug> origin/main
```

The `agent/wsN` branch is just the workspace's parking slot — real work goes on
a phase branch as usual (see §2.1 rule 3).

### At session end / after merge to main

```bash
# From inside the worktree, after your phase branch is merged and pushed:
git checkout agent/wsN
git reset --hard origin/main
ws release "$path"    # verifies clean + synced with origin/main → idle
                      # if uncommitted work remains → marks 'dirty' for human review
```

### States

| State     | Meaning                                                    |
|-----------|------------------------------------------------------------|
| `idle`    | Free. `ws claim` will hand this one out.                   |
| `claimed` | An agent is actively working here. Look before touching.   |
| `dirty`   | Uncommitted work or unpushed commits. Needs human review.  |
| `broken`  | Manual fix required (bad rebase, corrupted deps, etc.).    |

### Rules

1. **Always `ws claim` before writing files.** Never assume a worktree is free
   because it "looks clean" — check the registry.
2. **Never claim `~/Percho` itself.** It's not in the pool. Treat it as read-only.
3. **Never operate on someone else's `claimed` worktree.** If you need it,
   ask the human. `ws show <id>` tells you who has it and what they're doing.
4. **If `ws claim` fails (all busy)** — stop and ask the human. Do NOT fall
   back to `~/Workspace/Percho`.
5. **Don't `git branch -D agent/wsN`** — it's the parking slot. Only the
   phase branches you create are yours to delete.
6. **`ws` must be on PATH for agent shells.** Non-interactive shells don't
   read `~/.zshrc`; if `ws` isn't found, use `/Users/apocalypsee/bin/ws` or
   add `export PATH="$HOME/bin:$PATH"` to `~/.zshenv`.

### Debug commands

```bash
ws show 3                     # JSON for ws3
ws status 3 dirty --task foo  # manual override (state: idle|claimed|dirty|broken)
git worktree list             # ground truth of what git thinks exists
```

---

## 3. Security — non-negotiable

These are the rules that, if broken, the user will be very unhappy:

1. **Never** commit `.env.local` or any file containing real API keys.
2. **Never** put `SUPABASE_SERVICE_ROLE_KEY` in client components, public API
   routes called from the browser, or anywhere reachable by a browser bundle.
   It bypasses RLS — it's effectively a database root password.
   Allowed callers: webhook handlers (after signature verification), cron jobs,
   migrations, and explicit admin scripts under `scripts/admin/`.
3. **Never** disable RLS on a table with `alter table … disable row level security`.
   If you need to bypass RLS for a legitimate reason, use the service role key
   from a secured server context, not by disabling the policy.
4. **Always** validate API input with zod schemas defined in `lib/zod/`. Don't
   trust TypeScript types at runtime.
5. **Always** verify webhook signatures (Cloudflare Stream, Resend if/when
   webhooks are added).
6. **Never** log full PII (email, phone, full address) at `info` level in
   production. Mask or hash before logging.
7. **Never** use `service_role` key from a Server Component or a Route Handler
   that doesn't first verify the caller is authenticated AND authorized for the
   action. Default to `anon` key + RLS.
8. **Never** delete a photo or a video that a person uploaded — the owner, a
   buyer, an agent — unless that person has said, in so many words, to delete
   it (owner, 2026-12-03). That covers the file in Storage, the video on
   Cloudflare Stream, and the row that holds it; "nothing points at it", "it
   is old", "it is a duplicate" and "it was test material" are not permission.
   A cleanup job may delete only what Percho's own pipeline made (a replaced
   cut, a rendered clip), and must be able to show that is what it is —
   `madeByPipeline` in `lib/cleanup/stream-orphans.ts` is the test for Stream.
   Taking an upload OUT OF USE (a rejection, a film that no longer shows it)
   is not deleting it, but is still the uploader's call for their own
   material.

---

## 4. Code style

- TypeScript **strict** + `noUncheckedIndexedAccess`. No `any`. If a type is
  hard, use `unknown` and narrow with zod.
- No default exports for components or utilities. Named exports only.
  (Next.js `page.tsx` / `layout.tsx` / `route.ts` are the only exceptions —
  the framework requires default exports there.)
- Server Components by default. Mark `'use client'` only when needed (state,
  effects, browser APIs).
- Co-locate component-specific helpers next to the component. Cross-cutting
  utilities go in `lib/`.
- File naming: `kebab-case.ts` for files, `PascalCase` for component exports,
  `camelCase` for functions/variables.
- No barrel files (`index.ts` re-exporting everything). They break tree-shaking
  and make imports ambiguous.
- Tailwind: prefer composing classes inline. Don't extract `@apply` styles
  unless something is genuinely reused 3+ times.

---

## 5. Database & types

- Schema source of truth: `supabase/migrations/*.sql`. Never edit the database
  directly through the Supabase dashboard for schema changes — write a
  migration, commit it, run `pnpm db:push`.
- After every migration, regenerate types: `pnpm db:types`. Commit the
  regenerated `lib/supabase/database.types.ts` in the same PR.
- All tables have RLS enabled. New tables must ship with RLS policies in the
  same migration. A migration that adds a table without RLS is a bug.
- Use `Database['public']['Tables']['<table>']['Row']` types from generated
  types — don't redefine row shapes by hand.

---

## 6. Forbidden patterns

- **No ORMs.** Use `supabase-js` directly. Drizzle / Prisma are over-engineering
  for this stack.
- **No barrel files** (see §4).
- **No `any` casts** to silence errors. Fix the type.
- **No** `eslint-disable` / `biome-ignore` without a comment explaining why.
- **No** committing `console.log` in code paths that run in production.
  `console.warn` / `console.error` are fine — they are what the code actually
  uses. (A `lib/log.ts` wrapper was specified here and shipped, but nothing
  ever imported it; it was deleted in phase184. Don't re-add one without
  converting the ~118 existing call sites in the same change.)
- **Never** log full PII. Mask or hash first — see §3 rule 6.
- **No** inline secrets. Even in tests. Use env vars or fixtures.
- **No** generated/AI-written copy committed as static fixtures unless reviewed
  by the owner.

---

## 7. Cost & quota guardrails

- Anthropic: app code calls Claude only through `apps/web/lib/ai/claude.ts`
  (ledger + hard cap, §2.1 rule 0). Add a `max_tokens` cap on every model call.
- Google Places: cache autocomplete results client-side per session. Never call
  Places API in a render loop.
- Cloudflare Stream: cap upload size at **2 GB** and duration at **5 min** in
  the TUS create endpoint. Reject larger files server-side.
- Resend: never send email in a tight loop or from a Route Handler without a
  rate limit. Lead notifications: 1 email per lead, idempotent.

---

## 8. Things to ask before doing

If a task requires any of the following, **stop and ask the owner first**:

- Adding a new third-party service or paid SaaS.
- Schema changes that drop columns or rename tables (data loss risk).
- Adding a dependency >100 KB to the client bundle.
- Disabling/relaxing RLS on any table.
- Changing the auth flow.
- Anything that touches money (Anthropic spend, Cloudflare Stream minutes,
  Resend email volume) in a way that could 10x current cost.

---

## 9. Definition of done (per task)

A task is done when **all** of the following are true:

- [ ] `pnpm check` passes at the repo root — typecheck, lint, tests (both apps,
      the shared package and `scripts/`) and the unreachable-file scan. Run it
      before every merge to `main`: nothing else stops a red merge (main was
      red on all three for a week before phase1023). After touching
      `scripts/render-worker` or `scripts/ken-burns`: `pnpm test:py` too.
- [ ] Code compiles: `pnpm typecheck` passes with zero errors.
- [ ] Lint clean: `pnpm lint` passes with zero errors.
- [ ] Tests added for new logic in `lib/` and API routes. Run: `pnpm test`.
- [ ] If schema changed: migration committed, types regenerated, RLS verified.
- [ ] If new env var: added to `.env.example` with a comment explaining it.
- [ ] PR description includes: what changed, why, manual test steps, any
      env vars to add in Vercel.
- [ ] Added a DEVLOG entry for the work (objective, actions, decisions, learnings).

---

## 10. When stuck

- If a piece of work is taking >2x the estimated time, **stop and write a
  status note** in DEVLOG.md describing where you are. Don't keep
  digging silently.
- If you're about to add `any` or disable a lint rule to make something pass,
  **stop**. There's a better path.
- If a migration is going to require backfilling data, **stop and ask** before
  writing the migration. Backfills on production data need a plan.

---

## 11. Content rules (films, pages, facts)

Owner, 2026-12-25, after an audit of metro area, city, community and home
content: 「内容的调整和变动不能避免 但是要遵循最小改变原则 … 保证对任何改动不用动
全局 做到指哪打哪 速战速决」. Many small improvements had each reached one step
or one level; redoing everything costs more every week. These rules keep a
change the size of what it changes. The map is `apps/web/lib/content/parts.ts`
(every part of a place's content, who makes it at each level) and
`docs/pipelines/content-pipeline.md`.

1. **A change names its part and its layer** before any code: page, lines,
   pictures or research (`parts.ts`). A redo never reaches a layer above its
   own — a page part never touches a film; new lines keep the photographs and
   their order (`retell`); new pictures are a new board and a person's pass;
   only new research makes a film again. A passed board is never planned
   again.
2. **Every prompt and rule set has versions** (`apps/web/lib/content/versions.ts`).
   A VERSION is a change that makes the part come out otherwise (owner
   2026-12-26). Change what a prompt asks and `versions.test.ts` fails until
   the wording has a row, in English and Chinese: the next number where the
   part comes out otherwise; a `same` entry under the version it belongs to
   where it does not (a rule also held where the part is read, a call split
   in two, something moved to a step of its own) — that is no version, and no
   place is behind for it. What changes another part belongs in that part's
   track, not here. Change what a film or a page comes out as by RULES (a plan
   rule, a page rule) and add the row by hand, in the same commit. A step
   writes the version it worked with to `content_stamps`; never write a stamp
   for work that was not done.
3. **A new version is for new content.** Places already made stay as they are
   until the owner orders that part made again, quoted by count and price
   first. "Which places are behind version N of part X" is a read of the
   stamps, and the redo is that part for those places — never "run the
   pipeline again".
4. **Try it first.** A change to a prompt or a rule is run on a few places
   with nothing written (the same ones before and after), and the owner is
   shown the two side by side when a buyer would see the difference.
5. **A model's job with words runs on the Codex plan**, on the Mac: research,
   finding and checking facts, writing, choosing, rewording, translating. The
   paid models read photographs, speak and make music, and nothing else
   (`codex-only.test.ts`). A spent allowance fails the step; nothing falls
   back to a paid model.
6. **One rule, every level.** A rule that holds for a community, a city and a
   metro area lives in one module all three import (`picture-rule.ts` is the
   pattern). When a rule is changed in one level's own code, say in the DEVLOG
   entry whether the other levels have it.
7. **What a step needs is in the database**, not in a file on one Mac: a
   step's inputs and outputs, what was tried, what is owed.
