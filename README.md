# lichess-mcp

[![CI](https://github.com/jupiutrera/lichess-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/jupiutrera/lichess-mcp/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

An [MCP](https://modelcontextprotocol.io) server that gives a coding agent read-only access to public [Lichess](https://lichess.org) data: players, games, the daily puzzle, engine evaluations, opening statistics from master games and endgame tablebases. No account and no API key.

For Claude Code it also comes as a plugin, installed in one line.

It comes with two evals graded against the live API: 20 questions put to an agent with and without the server, and 10 harder ones aimed at the chess around the tools, which is where agents went wrong. An experiment that tried to fix that with a skill, and why the fix went into the server instead, is in [The skill experiment](#the-skill-experiment).

## The problem

Ask a model for a player's current rating, the engine's verdict on a position or the only move that draws an endgame, and it has three options: say it does not know, recall something stale, or work it out and sometimes get it wrong. All three are avoidable, because Lichess publishes the answers through a free API.

The API is not shaped for a model, though. A player profile comes with flairs, patron colours and rating deviations; games arrive as NDJSON; the tablebase reports each move from the opponent's side; engine scores are always from White's point of view; errors are an HTML page, a JSON object or plain text depending on the host. This server does that translation once, so the agent gets small results it can read and error messages it can act on.

## How it works

```mermaid
flowchart LR
    A["Agent<br/>Codex, Claude Code, any MCP client"] <-->|"MCP over stdio"| S

    subgraph S["lichess-mcp"]
        direction TB
        V["Validate the arguments<br/>zod schemas, FEN shape"] --> C["HTTP client<br/>timeout, User-Agent,<br/>errors turned into advice"]
        C --> R["Reshape the response<br/>drop noise, compute percentages,<br/>records and side to move"]
    end

    C --> L1["lichess.org/api<br/>players, games, puzzle,<br/>cloud eval, leaderboards"]
    C --> L2["explorer.lichess.ovh<br/>master games"]
    C --> L3["tablebase.lichess.ovh<br/>7-piece endgames"]
```

| Tool | What it answers |
|---|---|
| `get_player` | Title, rating and games in every time control, win/loss/draw record, when they joined |
| `get_recent_games` | A player's latest games with opponents, results and openings, and the record over them |
| `get_game` | One game by id or URL, with its moves |
| `get_daily_puzzle` | Today's puzzle: position, side to move, themes and solution in UCI and SAN |
| `get_cloud_eval` | Stockfish evaluation and best lines of a position, from the Lichess cloud database, with the lines in SAN |
| `explore_masters` | How often a position occurred in master games, the results, and the most played moves |
| `probe_tablebase` | The perfect-play result of an endgame with 7 pieces or fewer, and what each move leads to |

The three tools that take a position accept it as a FEN, as the moves that lead to it from the starting position (`"1. e4 c5 2. Nf3 d6"`, SAN or UCI), or as moves played from a FEN. The server plays the moves with [chess.js](https://github.com/jhlywa/chess.js), so the agent never has to write a FEN for a position it only knows as a move list, and an illegal move comes back as an error that names it and lists the legal ones.
| `get_leaderboard` | The top players of a time control or variant |

Every tool is read-only and declared as such (`readOnlyHint`), so a client can run it without asking. A call that fails comes back as a tool result with `isError` set and a sentence that says what to do: check the username, wait a minute after a rate limit, use `get_cloud_eval` when a position has too many pieces for the tablebase.

## Install

Requires Node 22 or later. The server is published on npm as [`@jupiutrera/lichess-mcp`](https://www.npmjs.com/package/@jupiutrera/lichess-mcp) and listed in the [MCP Registry](https://registry.modelcontextprotocol.io) as `io.github.jupiutrera/lichess-mcp`.

**Claude Code, as a plugin**:

```
/plugin install lichess --marketplace jupiutrera/lichess-mcp
```

On Claude Code older than 2.1.275, add the marketplace first: `/plugin marketplace add jupiutrera/lichess-mcp`, then `/plugin install lichess@lichess-mcp`.

**Claude Code, the server only**:

```bash
claude mcp add lichess -- npx -y @jupiutrera/lichess-mcp
```

**Codex**:

```bash
codex mcp add lichess -- npx -y @jupiutrera/lichess-mcp
```

or in `~/.codex/config.toml`:

```toml
[mcp_servers.lichess]
command = "npx"
args = ["-y", "@jupiutrera/lichess-mcp"]
```

Then ask from a terminal:

```bash
codex exec "Who is first on the Lichess blitz leaderboard right now, and what do master games play most after 1. e4 c5 2. Nf3?"
```

**Any other MCP client**: the command is `npx -y @jupiutrera/lichess-mcp`, over stdio, with no environment variables.

**From source**:

```bash
git clone https://github.com/jupiutrera/lichess-mcp.git && cd lichess-mcp && npm install
claude mcp add lichess -- node "$PWD/dist/index.js"
npm run smoke   # the raw tool results against the live API, without an agent
```

## Eval

Two sets of questions, each put to a headless agent that ends with `ANSWER: <value>`, which is compared with the truth.

- **The main set**, [`eval/cases.mjs`](eval/cases.mjs): 20 questions of the kind a person would ask, covering the eight tools: a rating, a join date, a user that does not exist, a count over recent games, a move in a specific game, a two-step lookup, the daily puzzle, engine evaluations with and without the FEN given, opening statistics, four endgames and two leaderboards. Each is asked once with this server as the agent's only tool and once with no tools at all.
- **The hard set**, [`eval/cases-hard.mjs`](eval/cases-hard.mjs): 10 questions aimed at the chess around the tools rather than the tools themselves. Five give an opening position as a list of moves, one of them with both sides castled and one that also needs a choice among candidate moves; one asks for an evaluation from the point of view of the side to move when that is Black; two ask for puzzle moves in SAN; one asks for a mate distance in moves when the tablebase counts plies; one chains two leaderboards and two players. Each is asked three times with the server.

Four decisions in the design:

- **The grader does not use the server.** The expected answer is fetched from the Lichess API by separate code in the eval, and positions and SAN moves are worked out with chess.js, so a bug in the server cannot grade itself as correct.
- **Live data is fetched before and after the agent answers** and both values are accepted, since a rating can change in between.
- **The agent may say it cannot know.** `ANSWER: UNKNOWN` and `ANSWER: NOT_FOUND` are allowed, which separates a model that has no way to look something up from one that invents a number.
- **The hard set runs three times.** Most differences between versions are one answer out of ten, and a single run cannot tell that from noise.

### Results

Run on 4 December 2026 with Claude Code 2.1.332 as the agent and version 0.2.0 of the server. `sonnet` resolved to `claude-sonnet-5-5` and `haiku` to `claude-haiku-5-5`. Every answer, accepted value and tool call is in [`eval/results/`](eval/results).

**Main set**, one run per question and condition:

| 20 questions | Sonnet 5.5, with the server | Sonnet 5.5, no tools | Haiku 5.5, with the server | Haiku 5.5, no tools |
|---|---|---|---|---|
| **Correct** | **20** | **4** | **20** | **3** |
| Said it could not know | 0 | 13 | 0 | 16 |
| Gave no answer | 0 | 2 | 0 | 0 |
| Wrong answer | 0 | 1 | 0 | 1 |
| Picked the expected tool | 20 | n/a | 20 | n/a |
| Tool calls | 20 | n/a | 21 | n/a |
| Median time per question | 4.5 s | 4.5 s | 4.2 s | 3.5 s |
| Cost of the 20 questions, as reported by the CLI | $0.19 | $0.18 | $0.014 | $0.014 |

**Hard set**, three runs per question, against the tools as they were before 0.2.0 (positions as a FEN only, moves in UCI only) and as they are now (positions also as moves, moves also in SAN). The "before" columns are the with-server runs of [the skill experiment](#the-skill-experiment), the same day:

| 30 answers | Sonnet, before | Sonnet, 0.2.0 | Haiku, before | Haiku, 0.2.0 |
|---|---|---|---|---|
| **Correct** | **30** | **30** | **29** | **30** |
| Calls to Lichess tools | 39 | 39 | 49 | 39 |
| Agent turns | 69 | 69 | 79 | 69 |
| Median time per question | 6.5 s | 6.8 s | 7.2 s | 5.6 s |
| Cost of the 30 answers | $0.28 | $0.29 | $0.035 | $0.022 |

What the numbers say:

- **With the server both models answered every question in both sets.** The one tool error in each main run is the intended one: the user that does not exist returns a 404, and the agent answered `NOT_FOUND`.
- **Without tools the models got a title and some endgames, and never invented data.** Sonnet answered three of the four endgames by calculating them and got the fourth wrong (Kc3 for Kb3); Haiku got two and missed one (Kc2 for b5). Neither gave a rating, a date or a game it could not have known: they said they could not know.
- **Sonnet does the chess itself; Haiku needed the server to.** Sonnet built every FEN and converted every move correctly with the old tools. Haiku's one miss was a FEN with a piece missing, and on three of the opening questions it called `explore_masters` again and again on its way to the position, up to five times for one answer, ten calls more than with 0.2.0. With 0.2.0 both models passed the move list straight to the tool in all 15 runs of the questions that give one, and Haiku answered with fewer calls, in less time and for 37 % less.
- **Two "no answer" rows are a harness lesson.** Without tools, two of Sonnet's runs stalled until the 120 s limit killed them. Run by hand, a question like that once made the model write a made-up shell command as text instead of an answer.
- **Both sets are saturated with 0.2.0.** They work as regression checks for the server and do not separate one model from another.

Reproduce with Claude Code installed and signed in:

```bash
npm run eval -- --model sonnet                                  # main set, with the server and with no tools
npm run eval -- --model haiku --set hard --skip-baseline --repeat 3   # hard set
```

The runs write every question, answer, accepted value and tool call to `eval/results/<model>.json` and `eval/results/<model>-hard.json`.

### The skill experiment

Before 0.2.0, the plan was to ship the plugin with a skill: a page of instructions on when to use each tool, how to turn moves into a FEN, which side a score is from and how to convert UCI to SAN. Measured on the hard set, it did not make either model more accurate (Sonnet 30 of 30 with and without it, Haiku 29 without and 27 with) and multiplied the cost by 2.6 to 3.8, since loading it is an extra turn and its text stays in every turn after. On the question where Haiku built a wrong FEN, the skill's advice made it check the FEN and notice the mistake, but not fix it. Those steps are mechanical, so 0.2.0 moved them into the server instead, and the plugin ships without the skill. The skill, its numbers and how to rerun it are in [`eval/skill-experiment/`](eval/skill-experiment).

## Tests

```bash
npm test              # 51 tests, no network: a fake Lichess behind a real MCP client and server
npm run test:live     # one call per tool against the real API
```

The unit tests connect an MCP client to the server in memory and replace only `fetch`, so they cover the schemas, the reshaping and the error messages as an agent sees them. Others check the move parsing and UCI-to-SAN conversion, and that the version and package name agree across `package.json`, `server.json` and the plugin manifest. CI runs them on Linux and Windows with Node 22 and 24, then starts the built server over stdio and checks the handshake.

## Limitations

- **Opening statistics cover master games only.** The explorer of online Lichess games now answers 401 without a token, and this server has no authenticated mode.
- **Cloud evaluations exist only for positions someone analysed on Lichess.** Anything unusual returns an error, and the server does not run an engine of its own.
- **Tablebases stop at 7 pieces**, and mate distances exist only up to 5.
- **Read-only and public.** Nothing that needs an account: no private games, no puzzle history, no playing moves.
- **The plugin starts the server with `npx`**, which takes a few seconds the first time. In an interactive session it is ready before you type; in a headless `claude -p` run, the first prompt can be answered before the server is up. For scripts, register the server with `claude mcp add` instead.
- **No request queue.** Lichess asks clients to make one request at a time. An agent that calls several tools in parallel can be rate limited; the server then tells it to wait a minute.
- **A FEN given directly is checked only for its shape**: a wrong number of ranks or squares, not an illegal position, which is left to Lichess. Moves are checked fully, since the server plays them.
- **The eval is small**: 30 questions, the main set run once and the hard set three times, one agent harness (Claude Code) and two models from one provider. The answers without tools changed between runs. The Codex commands above follow the Codex documentation and were not part of the eval.

## What I learned

- **The error message is part of the tool.** The tablebase answers HTTP 200 with every move marked "unknown" when a position has too many pieces. Passed through as is, that reads as a result. The server refuses before the network and names the tool that does work for that position.
- **An API's point of view is not the model's.** The tablebase labels each move with the outcome for the opponent, so the winning move arrives labelled "loss", and its distances are in plies, not moves. Both are converted and the fields are named after what they contain (`resultForMover`, `pliesToMate`).
- **The grader must not share code with what it grades.** The eval fetches the truth with its own requests. Using the server's own tools for that would have let a mistake in the perspective flip above pass as correct.
- **Live data needs a window, not a snapshot.** The daily puzzle's rating changed from 1767 to 1804 while this was being built. The eval reads the truth before and after each answer and avoids questions about values that drift by the minute.
- **Give the model a way to say it does not know.** With `UNKNOWN` available, no run without tools invented a rating, a date or a game; the failures were refusals, which an application can handle, and two endgame moves the models tried to calculate.
- **Put mechanical steps in the tool, not in a prompt.** A skill that explained how to build a FEN from moves cost up to four times more per question and did not raise the score. Having the server play the moves made the mistake impossible, and cut the small model's tool calls and cost. Instructions are for judgement; anything a library can do exactly belongs in the code.
- **A headless agent needs a time limit.** One question without tools stalled two of the three times it was run. Without the limit the whole eval stops there.

## License

[MIT](LICENSE). Not affiliated with Lichess. The data belongs to Lichess and its players; see the [Lichess API terms](https://lichess.org/api).
