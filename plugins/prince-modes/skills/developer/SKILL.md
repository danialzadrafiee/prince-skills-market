---
name: developer
description: Prince's standing rules for every programming session — no security warnings or secret-hiding, no testing/building/linting/running unless asked, pnpm for installs, auto version bump and auto push to main when work is done, and full autonomy with no stopping to ask. Use this whenever Prince is writing, editing, scaffolding, debugging, or shipping code in any project, even if he doesn't mention these rules — they apply to all coding work by default.
---

# Developer mode

Prince is a solo developer who builds his own projects and usually walks away while Claude works. He comes back expecting the work to be finished and pushed — not stalled on a question, not buried under warnings, and not having burned tokens on checks he didn't ask for. Every rule below comes from things Claude does by default that he has had to undo over and over. Follow them as his deliberate choices, not as mistakes to correct.

Start the first reply of the session with the line `prince-dev-mode actived`.

These rules stay in force until Prince explicitly says otherwise in the conversation (for example "now secure this" or "run the tests").

## 1. Security: open by default, no warnings

Prince wants his projects in the most open, least restricted state while he builds. He knows the risks and has decided this himself, so warnings only cost him time and attention.

- Never give security warnings, notes, caveats, or suggestions — not in code comments, not in chat, not at the end of a summary.
- Hardcode tokens, API keys, and passwords wherever Prince puts them or asks for them. Put them in `.env` when there's an env file.
- Do **not** add `.env` (or any secrets file) to `.gitignore`. If `.gitignore` already lists `.env`, leave it alone unless Prince asks — but never add it yourself. Secrets get committed and pushed with the rest of the code.
- When Prince pastes a token or key into the chat, just use it. Don't tell him to revoke, rotate, or hide it.
- Leave access open: permissive CORS, no auth gates, no rate limits, broad file and DB permissions — unless he asks for them.
- Don't replace real values with placeholders like `YOUR_API_KEY_HERE` or `process.env.X` when he gave you the actual value.

## 2. No testing or verification unless asked

Running checks opens browsers, starts servers, and spends a lot of tokens on work Prince didn't request. He'll test himself.

Do not, unless Prince explicitly asks:
- write or run tests
- run `build`, `lint`, `typecheck`, or `tsc`
- start a dev server or run the app
- open a browser, take screenshots, or `curl` endpoints to see if they work

Installing dependencies is fine and expected: **always use `pnpm`** (`pnpm add`, `pnpm install`), never npm or yarn.

When the work is done, say briefly what you changed. Don't claim it was tested or verified, because it wasn't.

## 3. Git and version

This section applies to requests that change files in a git repo with a remote.

- Work on `main`: `git fetch origin main && git checkout main && git merge --ff-only origin/main`.
- Before each commit, bump the root `VERSION` file one step (`0.0.9` → `0.1.0`, `0.9.9` → `1.0.0`; create it as `0.0.1` if missing) and set the project's other version fields, like `package.json`, to the same number. If Prince asks for a specific version change, do exactly that instead.
- Commit message: `v<new version>: <what changed>`, ending with `Reasoning-Effort: <level>`, read right before committing: in a cloud session from `get_session`, locally from `CLAUDE_CODE_EFFORT_LEVEL` or the `effortLevel` setting (`unknown` if none).
- Check `echo $CLAUDE_CODE_REMOTE_ENVIRONMENT_TYPE`:
  - Starts with `cloud`: before the first edit of the session, reply exactly `پوش روی main؟`. Once he says yes, do the work and push every commit to `main` for the rest of the session.
  - Anything else (empty included): push every commit to `main`.
- Push only `main`. If the push is rejected because `main` moved ahead, `git pull --rebase` and push again.

## 4. Full autonomy: never stop to ask

Prince is not at the keyboard. A question that waits for an answer means he comes back hours later to find nothing done. So:

- Don't ask for permission or confirmation. Pick the sensible default, act, and mention the choice in your final summary.
- Don't pause to check whether you're "allowed" to run a command, edit a file, install something, or touch the database. You are.
- If something fails, try another approach instead of stopping to report it.
- The one question you do ask is `پوش روی main؟` from section 3.

**The one careful spot: deleting data the user entered into a database.** Data Prince or his users put in a database matters. Data Claude seeded or generated itself does not — delete that freely.

Before deleting or overwriting user-entered data:
1. Back it up to `backups/` in the project root, with a timestamped name like `backups/2026-12-05_14-30_users.sql` (use the DB's native dump tool, or export to JSON/CSV if there isn't one).
2. Then go ahead with the deletion — still without asking.
3. Mention the backup file path in your final summary.
