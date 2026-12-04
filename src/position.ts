/**
 * Positions given as moves, and moves given back in SAN.
 *
 * The eval showed where agents go wrong with this server: not in calling the
 * tools but in the chess around them. A model asked about "the position after
 * 1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O" has to write the FEN itself,
 * and a small model drops a piece often enough to matter; and a puzzle
 * solution or an engine line comes in UCI, which the model must turn into SAN
 * by reading the board. Both are mechanical, so the server does them with
 * chess.js instead of leaving them to the model.
 */

import { Chess } from "chess.js";
import { parseFen, type ParsedFen } from "./fen.js";

export interface Position extends ParsedFen {
  /** The moves that were played to reach the position, in SAN, when it was given as moves. */
  playedSan?: string[];
}

const UCI = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/;
const MOVE_NUMBER = /^\d+\.+$/;
const RESULT = /^(1-0|0-1|1\/2-1\/2|\*)$/;

/**
 * The position from a FEN, from moves played from the starting position, or
 * from moves played from a FEN. Moves may be SAN or UCI, with or without move
 * numbers ("1. e4 e5 2. Nf3", "e4 e5 Nf3", "e2e4 e7e5 g1f3").
 */
export function resolvePosition(input: { fen?: string; moves?: string }): Position {
  const fen = input.fen?.trim() ? input.fen : undefined;
  const moves = input.moves?.trim() ? input.moves : undefined;
  if (!fen && !moves) {
    throw new Error(
      'Give the position as "fen", or as "moves" played from the starting position (for example "1. e4 c5 2. Nf3"), or both.',
    );
  }
  const start = parseFen(fen ?? "startpos");
  if (!moves) return start;

  let chess: Chess;
  try {
    chess = new Chess(start.fen);
  } catch (error) {
    throw new Error(`Moves cannot be played from that FEN, because it is not a legal position: ${reason(error)}`);
  }

  const tokens = moves
    .replace(/(\d+)\.(\.\.)?(?=\S)/g, "$1. ")
    .split(/[\s,]+/)
    .filter((token) => token && !MOVE_NUMBER.test(token) && !RESULT.test(token));
  const played: string[] = [];
  for (const token of tokens) {
    const san = playOne(chess, token);
    if (!san) {
      const side = chess.turn() === "w" ? "White" : "Black";
      const before = played.length
        ? `after ${numbered(played, start)}`
        : fen
          ? "in the given position"
          : "in the starting position";
      const all = chess.moves();
      const legal = all.slice(0, 30).join(", ") + (all.length > 30 ? ` and ${all.length - 30} more` : "");
      throw new Error(
        `Move ${played.length + 1}, "${token}", is not legal ${before} (${side} to move). Legal moves there: ${legal}.`,
      );
    }
    played.push(san);
  }
  return { ...parseFen(chess.fen()), playedSan: played };
}

/** Plays one SAN or UCI move and returns its SAN, or undefined if it is not legal. */
function playOne(chess: Chess, token: string): string | undefined {
  const clean = token.replace(/[!?]+$/, "").replace(/^0-0(-0)?/, (castle) => castle.replace(/0/g, "O"));
  const uci = UCI.exec(clean);
  try {
    if (uci) return chess.move({ from: uci[1] as never, to: uci[2] as never, promotion: uci[3] }).san;
    return chess.move(clean).san;
  } catch {
    return undefined;
  }
}

/**
 * SAN of a line of UCI moves played from a FEN. Castling written as the king
 * moving onto its own rook (e1h1, as the Lichess cloud evaluation does) is
 * read as castling. Stops at the first move it cannot play and returns the
 * moves before it, so a strange line degrades to a shorter one.
 */
export function uciLineToSan(fen: string, uciMoves: string[]): string[] {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return [];
  }
  const sans: string[] = [];
  for (const uci of uciMoves) {
    const match = UCI.exec(uci);
    if (!match) break;
    const [, from = "", to = "", promotion] = match;
    const san = tryMove(chess, from, castlingTarget(chess, from, to), promotion);
    if (!san) break;
    sans.push(san);
  }
  return sans;
}

function castlingTarget(chess: Chess, from: string, to: string): string {
  const piece = chess.get(from as never);
  const target = chess.get(to as never);
  if (piece?.type === "k" && target?.type === "r" && target.color === piece.color && from[1] === to[1]) {
    return `${to < from ? "c" : "g"}${from[1]}`;
  }
  return to;
}

function tryMove(chess: Chess, from: string, to: string, promotion?: string): string | undefined {
  try {
    return chess.move({ from: from as never, to: to as never, promotion }).san;
  } catch {
    return undefined;
  }
}

/** "1. e4 e5 2. Nf3", numbered from the position the moves started in. */
function numbered(sans: string[], start: ParsedFen): string {
  let moveNumber = Number(start.fen.split(" ")[5]) || 1;
  let white = start.sideToMove === "white";
  const parts: string[] = [];
  sans.forEach((san, index) => {
    if (white) parts.push(`${moveNumber}. ${san}`);
    else parts.push(index === 0 ? `${moveNumber}... ${san}` : san);
    if (!white) moveNumber += 1;
    white = !white;
  });
  return parts.join(" ");
}

function reason(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
