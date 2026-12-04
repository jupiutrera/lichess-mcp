---
name: lichess
description: How to answer chess questions with the Lichess MCP tools (get_player, get_recent_games, get_game, get_daily_puzzle, get_cloud_eval, explore_masters, probe_tablebase, get_leaderboard). Load it before the first Lichess tool call whenever a question involves a Lichess player, rating, game, puzzle, opening, engine evaluation, endgame or leaderboard, and above all when the position is given as a list of moves instead of a FEN, when a move must be given in SAN, or when an evaluation is asked from Black's or the side to move's point of view.
---

# Answering chess questions with the Lichess tools

The Lichess MCP server gives read-only access to public Lichess data. Its tools are named below by their short name; the full name your client shows has a prefix that depends on how the server was installed (`mcp__lichess__get_player` when added by hand, `mcp__plugin_lichess_lichess__get_player` from the plugin). Use the names in your tool list. The tools are small and exact; most wrong answers come from what happens around them: a FEN built by hand with a mistake, a score read from the wrong side, a move given in the wrong notation. This file covers those parts.

## Never answer live data from memory

Ratings, leaderboards, recent games and the daily puzzle change every day. Look them up, even for famous players. If a tool fails and there is no other way to get the value, say that you could not look it up; do not fill the gap with a remembered number.

## Which tool

| The question is about | Tool |
|---|---|
| A player's title, ratings, number of games, join date | `get_player` |
| What someone played lately, their results, their openings | `get_recent_games` (filters: `perfType`, `rated`, `color`; `max` up to 20) |
| The moves of one game | `get_game` (id or URL) |
| Today's puzzle | `get_daily_puzzle` |
| Who is better in a position, the best move by engine | `get_cloud_eval` |
| What masters play in an opening, how often it wins | `explore_masters` |
| An endgame with 7 pieces or fewer, kings included | `probe_tablebase` (exact, prefer it to the engine) |
| The top players of a time control | `get_leaderboard` |

Call the tools **one at a time**, never in parallel: Lichess rate-limits clients that send several requests at once, and a 429 costs a minute. When an answer needs several lookups, make them in sequence.

## Turning a list of moves into a FEN

`get_cloud_eval`, `explore_masters` and `probe_tablebase` take a FEN, and questions often give moves instead ("after 1. e4 c5 2. Nf3 d6 3. d4"). No tool converts moves to a FEN, so build it yourself, slowly:

1. Start from `rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1`.
2. Write the board as 8 ranks after **every** move, rank 8 first, not only at the end. Most mistakes are a piece left on its old square or put on a neighbouring file.
3. Keep the four other fields up to date:
   - **Side to move**: `w` after Black's move, `b` after White's.
   - **Castling**: remove `K`/`Q` when White's king or the matching rook moves (or the rook is captured), `k`/`q` likewise for Black; `-` when none are left. Castling short moves the king e1→g1 and the rook h1→f1 (e8→g8, h8→f8 for Black); castling long moves the king to c1 and the rook a1→d1.
   - **En passant**: after a two-square pawn move, the square the pawn jumped over (e4 → `e3`, c5 → `c6`); otherwise `-`. Writing `-` instead is accepted by every tool.
   - **Counters**: halfmove clock and move number do not matter to the tools; `0 N` with any N is fine.
4. Run-length encode each rank (`3p4`), separate ranks with `/`. Every rank must add up to 8 squares, and the total must be the right number of pieces.
5. **Check it.** For an opening line, call `explore_masters` on your FEN: a mainstream line with 0 master games, or an `opening` name that does not match the line you were given, means the FEN is wrong. Find the mistake before going on.

## Reading the results

- **Engine scores are from White's point of view.** `+0.35` means White is better. When the question asks from Black's point of view, or from the side to move's and Black is to move, flip the sign: `+0.35` for White is `-0.35` for Black. `White mates in 3` is `Black is mated in 3`.
- **Pawns, not centipawns.** `centipawns: 35` is `0.35` pawns. Answer in pawns unless asked otherwise.
- **Tablebase results are already from the right side.** `resultForSideToMove` is for the player to move; each move's `resultForMover` is for the player who makes it. The best move for the side to move is the first in the list.
- **Plies, not moves.** The tablebase counts mate distance in plies (one move by one side). Mate in N moves is `2N - 1` plies, so `pliesToMate: 9` is mate in 5. With `pliesToMateAfterMove`, the move itself is not counted: mate in N moves = (pliesToMateAfterMove + 2) / 2.
- **UCI to SAN.** `get_cloud_eval` and `get_daily_puzzle` give moves in UCI (`g1f3`, `e7e8q`). People expect SAN (`Nf3`, `e8=Q`). To convert, look at which piece stands on the from-square in the current position: a pawn is written with the destination only (`e4`), or with its file and `x` when it captures (`exd5`); a piece is its letter plus the destination (`Nf3`), with `x` for a capture (`Bxf7`); add a file or rank when two identical pieces could reach the square (`Nbd2`); `+` for check, `#` for mate. Castling in UCI is either the king's two-square move (`e1g1`, `e1c1`) or, in `get_cloud_eval`, the king moving onto its own rook (`e1h1` is `O-O`, `e1a1` is `O-O-O`; the same on rank 8 for Black).
- **Puzzles alternate.** In `solutionUci`, the first move is the solver's (the side in `sideToMove`), the second the forced reply, and so on. Each move is played on the position left by the one before it, so to give the reply in SAN, apply the first move to the board first.

## Recipes

- **Scout an opponent**: `get_player` for their ratings, then `get_recent_games` with the colour and time control in question (`max: 20`). Count the `opening` field yourself and give the counts, not just the top one.
- **Review a game**: `get_game`, build the FEN at the moment that matters (method above), then `get_cloud_eval`. If the position has 7 pieces or fewer, use `probe_tablebase` instead.
- **Check an opening line**: FEN of the line, then `explore_masters`. `playedPct` is the share of master games with that move; `whiteWinsPct`, `drawsPct` and `blackWinsPct` are results after it, always named by colour, not by the side that moves.

## When a tool fails

- **Player not found**: say the account does not exist (or is closed); do not guess another spelling unless the question invites it.
- **No cloud evaluation**: the position is not in Lichess's database; do not retry. With 7 pieces or fewer, use `probe_tablebase`; for an opening position, `explore_masters` shows results in practice. Otherwise say no engine evaluation is available.
- **Rate limited (429)**: wait a minute, then continue one call at a time.
- **FEN rejected**: the message says which part is wrong; fix that part and call again.

When you answer, name the source and the time control ("his blitz rating on Lichess is 3196"), and remember that live values are as of now.
