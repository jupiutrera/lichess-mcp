# The skill experiment

Before version 0.2.0, the plan was to ship this server as a Claude Code plugin together with a skill: [`SKILL.md`](SKILL.md), a page of instructions on when to use each tool, how to turn a list of moves into a FEN, how to read scores from the right side, how to convert UCI moves to SAN, and what to do when a tool fails. The eval was run with and without it before shipping. The skill did not make the answers more accurate and cost more, so it was not shipped. This folder keeps it, and its results, so the experiment can be read and repeated.

## Setup

- The 10 questions of the hard set, [`../cases-hard.mjs`](../cases-hard.mjs), three runs each.
- **with-server**: the server as the agent's only tool.
- **with-skill**: the same server, plus the skill loaded as a plugin (`--plugin-dir`) with the Skill tool available. Nothing tells the agent to use the skill; it decides from the skill's description, as it would after installing the plugin.
- The tools of that version took positions as a FEN only and returned engine lines and puzzle solutions in UCI only: the agent had to build FENs and convert moves itself, which is what the skill taught.
- Run on 4 December 2026 with Claude Code 2.1.332. `sonnet` resolved to `claude-sonnet-5-5`, `haiku` to `claude-haiku-5-5`. Raw rows in [`results/`](results).

## Results

| 30 answers per cell | Sonnet, server | Sonnet, server + skill | Haiku, server | Haiku, server + skill |
|---|---|---|---|---|
| **Correct** | **30** | **30** | **29** | **27** |
| Loaded the skill | n/a | 26 | n/a | 30 |
| Calls to Lichess tools | 39 | 44 | 49 | 57 |
| Agent turns | 69 | 126 | 79 | 147 |
| Median time per question | 6.5 s | 8.0 s | 7.2 s | 10.3 s |
| Cost of the 30 answers, as reported by the CLI | $0.28 | $1.07 | $0.035 | $0.090 |

## What it showed

- **No gain in accuracy.** Sonnet answered everything with or without the skill. Haiku got two fewer right with it; with 30 answers per cell that difference can be noise, but it is not an improvement.
- **The cost went up 2.6 to 3.8 times.** Loading the skill is an extra turn, and its text then stays in the context of every turn after it.
- **The failures were the ones the skill was written for, and it did not fix them.** Asked about the position after 1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O, Haiku built a FEN with a piece missing in three of six runs. Without the skill the engine lookup failed and it answered `UNKNOWN`. With the skill it followed the advice to check the FEN against the master database, saw that no master game had reached that position, and still answered `UNKNOWN` instead of finding the missing piece. The check found the mistake; the model did not repair it. In one run with the skill it also gave the fourth move of the puzzle solution instead of the second.

## What was done instead

Building a FEN from moves and converting UCI to SAN are mechanical, so the server does them: since 0.2.0 the tools that take a position also accept the moves that lead to it, and engine lines and puzzle solutions come in SAN as well as UCI. The results of the hard set against that version are in the main [README](../../README.md#eval).

Reproduce this experiment with `npm run eval -- --model haiku --set hard --skill --skip-baseline --repeat 3`. Against the current server, the skill's advice on FENs and UCI is out of date, since the tools now do both.
