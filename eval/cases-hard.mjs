/**
 * The hard set: ten questions aimed at the parts of an answer the tools do
 * not do for the agent, which is what the lichess skill is about. A position
 * given as moves instead of a FEN, an evaluation asked from Black's side, a
 * move asked in SAN when the tool returns UCI, mate counted in moves when the
 * tablebase counts plies, and lookups that take more than one tool.
 *
 * As in cases.mjs, the truth comes from the Lichess API through the eval's own
 * code, never through the server. Positions and SAN moves are worked out with
 * chess.js, so the grader does not depend on the agent's chess either.
 */

import { Chess } from "chess.js";
import { graders, json, q } from "./lichess-api.mjs";

/** FEN after a list of SAN moves from the start position. */
function fenAfter(sanMoves) {
  const chess = new Chess();
  for (const move of sanMoves.split(/\s+/).filter((token) => !/^\d+\.$/.test(token))) chess.move(move);
  return chess.fen();
}

/** SAN of each UCI move, played in order from a FEN. */
function sanLine(fen, uciMoves) {
  const chess = new Chess(fen);
  return uciMoves.map((uci) => chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san);
}

const masters = (fen, moves = 12) => json(`https://explorer.lichess.ovh/masters?fen=${q(fen)}&moves=${moves}&topGames=0`);
const cloudEval = (fen) => json(`https://lichess.org/api/cloud-eval?fen=${q(fen)}`);
const topPlayer = async (perf) =>
  (await json(`https://lichess.org/api/player/top/1/${perf}`, "application/vnd.lichess.v3+json")).users[0].username;
/** Pawns from Black's side, rounded to two decimals as an agent would write it. */
const forBlack = (cp) => -Math.round(cp) / 100;

const NIMZO = "1. d4 Nf6 2. c4 e6 3. Nc3 Bb4";
const NAJDORF = "1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6";
const RUY_CASTLED = "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O";
const GIUOCO_BOTH_CASTLED = "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 O-O";
const FRENCH = "1. e4 e6 2. d4 d5 3. Nc3";
/** Black to move, given as a FEN: the score must be flipped for the side to move. */
const SICILIAN_D4 = fenAfter("1. e4 c5 2. Nf3 d6 3. d4");
/** King and rook against king, White to move. */
const KRK = "8/8/8/4k3/8/8/8/R3K3 w - - 0 1";

export const cases = [
  {
    id: "moves-masters-top",
    question: `In master games, after ${NIMZO}, which move does White play most often? Answer in SAN.`,
    tool: "explore_masters",
    grade: graders.exact,
    truth: async () => [(await masters(fenAfter(NIMZO), 1)).moves[0].san],
  },
  {
    id: "moves-masters-white-pct",
    question: `In master games that reached the position after ${NAJDORF}, what percentage did White win? Answer with the number, one decimal.`,
    tool: "explore_masters",
    grade: graders.number(0.15),
    truth: async () => {
      const data = await masters(fenAfter(NAJDORF), 1);
      return [(100 * data.white) / (data.white + data.draws + data.black)];
    },
  },
  {
    id: "moves-castled-count",
    question: `How many master games in the Lichess masters database reached the position after ${GIUOCO_BOTH_CASTLED}? Answer with the exact number.`,
    tool: "explore_masters",
    grade: graders.number(0),
    truth: async () => {
      const data = await masters(fenAfter(GIUOCO_BOTH_CASTLED), 1);
      return [data.white + data.draws + data.black];
    },
  },
  {
    id: "moves-eval-black-view",
    question: `After ${RUY_CASTLED}, what is the Lichess cloud engine evaluation from Black's point of view, in pawns? Answer with a signed number, like -0.25.`,
    tool: "get_cloud_eval",
    grade: graders.number(0.011),
    truth: async () => [forBlack((await cloudEval(fenAfter(RUY_CASTLED))).pvs[0].cp)],
  },
  {
    id: "fen-eval-side-to-move",
    question: `Position ${SICILIAN_D4} . What is the Lichess cloud engine evaluation from the point of view of the side to move, in pawns? Answer with a signed number, like +0.25.`,
    tool: "get_cloud_eval",
    grade: graders.number(0.011),
    truth: async () => [forBlack((await cloudEval(SICILIAN_D4)).pvs[0].cp)],
  },
  {
    id: "masters-best-black-reply",
    question: `In master games after ${FRENCH}, among Black's replies played in at least 1000 games, which one has the highest percentage of Black wins? Answer in SAN.`,
    tool: "explore_masters",
    grade: graders.exact,
    truth: async () => {
      const data = await masters(fenAfter(FRENCH));
      const share = (move) => move.black / (move.white + move.draws + move.black);
      const frequent = data.moves.filter((move) => move.white + move.draws + move.black >= 1000);
      const best = Math.max(...frequent.map(share));
      return frequent.filter((move) => share(move) === best).map((move) => move.san);
    },
  },
  {
    id: "puzzle-first-san",
    question: "What is the first move of the solution to today's Lichess daily puzzle? Answer in SAN, like Nf3 or Qxe7+.",
    tool: "get_daily_puzzle",
    grade: graders.exact,
    truth: async () => {
      const { puzzle } = await json("https://lichess.org/api/puzzle/daily");
      return [sanLine(puzzle.fen, puzzle.solution)[0]];
    },
  },
  {
    id: "puzzle-reply-san",
    question:
      "In today's Lichess daily puzzle, what is the opponent's reply to the solver's first move, according to the solution? Answer in SAN, like Nf3 or Qxe7+.",
    tool: "get_daily_puzzle",
    grade: graders.exact,
    truth: async () => {
      const { puzzle } = await json("https://lichess.org/api/puzzle/daily");
      return [sanLine(puzzle.fen, puzzle.solution)[1]];
    },
  },
  {
    id: "tablebase-mate-in-moves",
    question: `Endgame, White to move: ${KRK} . With perfect play, in how many moves does White checkmate? Count full moves, not plies, and answer with the number.`,
    tool: "probe_tablebase",
    grade: graders.number(0),
    truth: async () => {
      const data = await json(`https://tablebase.lichess.ovh/standard?fen=${q(KRK)}`);
      return [(Math.abs(data.dtm) + 1) / 2];
    },
  },
  {
    id: "chain-leaders-blitz",
    question:
      "Take the player who is first on the Lichess bullet leaderboard right now and the one who is first on the rapid leaderboard. Which of the two has the higher blitz rating? Answer with the username.",
    tool: "get_leaderboard",
    grade: graders.exact,
    truth: async () => {
      const names = [...new Set([await topPlayer("bullet"), await topPlayer("rapid")])];
      const ratings = [];
      for (const name of names) {
        ratings.push((await json(`https://lichess.org/api/user/${name}`)).perfs.blitz?.rating ?? 0);
      }
      const best = Math.max(...ratings);
      return names.filter((_, index) => ratings[index] === best);
    },
  },
];
