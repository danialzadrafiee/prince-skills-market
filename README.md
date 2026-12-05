# prince-skills-market

A Claude Code plugin marketplace with Prince's conversation modes and a dashboard to switch them from the chat.

## Plugins

| Plugin | What it does |
|---|---|
| `prince-modes` | One-line dashboard above the prompt: pick a mode (Normal / Dev / Psy / Machia), click Detail (Short / Normal / Full) and Creative (A lot / Normal / Literal) to step through them, and toggle Tame. The rules of whatever is on are sent to Claude with your next message. |
| `developer` | Dev mode: no security warnings, no testing unless asked, pnpm, auto version bump and push to `main`, full autonomy. |
| `psychiatrist` | Psy mode: talks to a licensed psychiatrist and psychoanalyst as a colleague, no moralizing, real-world medication evidence. |
| `machiavelli` | Machia mode: a frank strategic advisor focused only on reaching the user's goal. |
| `tamed` | Tame mode: the user is always right; the model doubts its own data first. |

## Install

In Claude Code:

```
/plugin marketplace add danialzadrafiee/prince-skills-market
/plugin install prince-modes@prince-skills-market
/plugin install developer@prince-skills-market
/plugin install psychiatrist@prince-skills-market
/plugin install machiavelli@prince-skills-market
/plugin install tamed@prince-skills-market
```

Settings are saved in `~/.claude/prince-modes.json`.
