import { describe, expect, it } from "vitest";
import { resolvePosition, uciLineToSan } from "../src/position.js";

const RUY_CASTLED = "r1bqkb1r/1ppp1ppp/p1n2n2/4p3/B3P3/5N2/PPPP1PPP/RNBQ1RK1 b kq - 3 5";

describe("resolvePosition", () => {
  it("plays numbered SAN from the starting position", () => {
    const position = resolvePosition({ moves: "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O" });
    expect(position.fen).toBe(RUY_CASTLED);
    expect(position.sideToMove).toBe("black");
    expect(position.playedSan).toEqual(["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "Nf6", "O-O"]);
  });

  it("accepts UCI, move numbers without spaces, zeros for castling and a result at the end", () => {
    expect(resolvePosition({ moves: "e2e4 e7e5 g1f3" }).playedSan).toEqual(["e4", "e5", "Nf3"]);
    expect(resolvePosition({ moves: "1.e4 c5 2.Nf3 d6 3.d4 *" }).fen).toBe(
      "rnbqkbnr/pp2pppp/3p4/2p5/3PP3/5N2/PPP2PPP/RNBQKB1R b KQkq - 0 3",
    );
    expect(resolvePosition({ fen: "r3k3/8/8/8/8/8/8/4K2R w Kq - 0 30", moves: "0-0 O-O-O" }).playedSan).toEqual([
      "O-O",
      "O-O-O",
    ]);
  });

  it("returns a FEN as given when there are no moves", () => {
    expect(resolvePosition({ fen: RUY_CASTLED })).toEqual({ fen: RUY_CASTLED, sideToMove: "black", pieceCount: 32 });
  });

  it("names the illegal move, the line before it and the legal moves", () => {
    expect(() => resolvePosition({ moves: "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bb4" })).toThrow(
      /Move 7, "Bb4", is not legal after 1\. e4 e5 2\. Nf3 Nc6 3\. Bb5 a6 \(White to move\)\. Legal moves there: Bxa6,/,
    );
    expect(() => resolvePosition({ moves: "e5" })).toThrow(/in the starting position/);
  });

  it("refuses to play moves from a position that is not legal", () => {
    expect(() => resolvePosition({ fen: "8/8/8/8/8/8/8/8 w - - 0 1", moves: "e4" })).toThrow(/not a legal position/);
  });

  it("asks for a position when it gets neither a FEN nor moves", () => {
    expect(() => resolvePosition({})).toThrow(/Give the position/);
    expect(() => resolvePosition({ fen: " ", moves: "" })).toThrow(/Give the position/);
  });
});

describe("uciLineToSan", () => {
  it("writes checks, captures and promotions", () => {
    expect(uciLineToSan("r1b1r1k1/pp3qb1/5nQR/3p2p1/3P4/3BP1P1/PPP2PP1/R3K3 w Q - 1 1", ["h6h8", "g8h8", "g6f7"])).toEqual([
      "Rh8+",
      "Kxh8",
      "Qxf7",
    ]);
    expect(uciLineToSan("8/4P1k1/8/8/8/8/8/4K3 w - - 0 1", ["e7e8q"])).toEqual(["e8=Q"]);
  });

  it("reads the king moving onto its own rook as castling", () => {
    expect(uciLineToSan("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", ["e1h1", "e8a8"])).toEqual(["O-O", "O-O-O"]);
    expect(uciLineToSan("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", ["e1g1", "e8c8"])).toEqual(["O-O", "O-O-O"]);
  });

  it("stops at the first move it cannot play", () => {
    expect(uciLineToSan("8/4P1k1/8/8/8/8/8/4K3 w - - 0 1", ["e7e8q", "g7f6", "zz", "e1e2"])).toEqual(["e8=Q", "Kf6"]);
    expect(uciLineToSan("not a fen", ["e2e4"])).toEqual([]);
  });
});
