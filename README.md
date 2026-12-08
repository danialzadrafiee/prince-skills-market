# prince-skills-market

A Claude Code plugin marketplace with one plugin, `prince-modes`: Prince's conversation modes and a one-line dashboard above the prompt to switch them.

## What's in `prince-modes`

**Dashboard** (above the prompt):

```
(Normal) Dev  Psy  Machia            Detail Normal   Creative Normal   ● Tame
```

- **Mode** — one at a time:
  - **Normal** — nothing added
  - **Dev** — no security warnings, no testing unless asked, pnpm, auto version bump and push to `main`, full autonomy
  - **Psy** — talks to a licensed psychiatrist and psychoanalyst as a colleague, no moralizing, real-world medication evidence
  - **Machia** — a frank strategic advisor focused only on reaching the user's goal
- **Detail** — Short / Normal / Full (click to step through)
- **Creative** — A lot / Normal / Literal (click to step through)
- **Tame** — on/off (red when on): the user is always right; the model doubts its own data first

A cloud session or a git project always opens in **Dev**, whatever mode was saved last. The rules of whatever is on are sent to Claude with your next message, and again only when something changes or after a compaction. Settings are saved in `~/.claude/prince-modes.json`.

**Slash commands** (same as the panel buttons, work mid-turn too):

| Command | Does |
|---|---|
| `/prince` | Show current settings and the commands |
| `/prince-normal` `/prince-dev` `/prince-psy` `/prince-machia` | Switch mode |
| `/prince-tame [on\|off]` | Toggle Tame |
| `/prince-detail [short\|normal\|full]` | Set Detail (no argument steps to the next) |
| `/prince-creative [a-lot\|normal\|literal]` | Set Creative (no argument steps to the next) |

Each mode is also a skill you can call directly: `/prince-modes:developer`, `/prince-modes:psychiatrist`, `/prince-modes:machiavelli`, `/prince-modes:tamed`.

## Install

In Claude Code:

```
/plugin marketplace add danialzadrafiee/prince-skills-market
/plugin install prince-modes@prince-skills-market
```
