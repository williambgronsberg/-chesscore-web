import { Chess, SQUARES, type Square, type PieceSymbol } from "chess.js";
import type { Key } from "chessground/types";

export type Color = "w" | "b";
export type CgColor = "white" | "black";
export type Promotion = "q" | "r" | "b" | "n";

export const toCg = (c: Color): CgColor => (c === "w" ? "white" : "black");
export const other = (c: Color): Color => (c === "w" ? "b" : "w");
export const colorName = (c: Color) => (c === "w" ? "White" : "Black");

/** Legal destinations in chessground's format: { e2: ["e3", "e4"], ... }. */
export function dests(chess: Chess): Map<Key, Key[]> {
  const map = new Map<Key, Key[]>();
  for (const s of SQUARES) {
    const moves = chess.moves({ square: s, verbose: true });
    if (moves.length) map.set(s, moves.map((m) => m.to));
  }
  return map;
}

export function isPromotion(chess: Chess, from: string, to: string): boolean {
  const piece = chess.get(from as Square);
  return !!piece && piece.type === "p" && (to[1] === "8" || to[1] === "1");
}

/** Replays a list of UCI moves ("e2e4", "e7e8q") from the start position. Stops at the first bad move. */
export function fromUci(history: readonly string[]): Chess {
  const chess = new Chess();
  for (const uci of history) {
    try {
      chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    } catch {
      break;
    }
  }
  return chess;
}

export const toUci = (m: { from: string; to: string; promotion?: string }) =>
  m.from + m.to + (m.promotion ?? "");

export function lastMove(chess: Chess): [Key, Key] | undefined {
  const h = chess.history({ verbose: true });
  const m = h[h.length - 1];
  return m ? [m.from, m.to] : undefined;
}

const START: Record<string, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 };
const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const ORDER = ["q", "r", "b", "n", "p"] as const;

export interface Captured {
  /** Pieces this color has taken from the opponent, most valuable first. */
  pieces: PieceSymbol[];
  /** Material lead over the opponent (0 if behind or level). */
  lead: number;
}

export function captured(chess: Chess): Record<Color, Captured> {
  const count: Record<Color, Record<string, number>> = { w: {}, b: {} };
  for (const row of chess.board()) {
    for (const sq of row) if (sq) count[sq.color][sq.type] = (count[sq.color][sq.type] ?? 0) + 1;
  }
  const material = (c: Color) => ORDER.reduce((sum, t) => sum + (count[c][t] ?? 0) * VALUE[t], 0);
  const takenFrom = (c: Color): PieceSymbol[] =>
    ORDER.flatMap((t) => Array(Math.max(0, START[t] - (count[c][t] ?? 0))).fill(t));
  const diff = material("w") - material("b");
  return {
    w: { pieces: takenFrom("b"), lead: Math.max(0, diff) },
    b: { pieces: takenFrom("w"), lead: Math.max(0, -diff) },
  };
}

export type Status = "playing" | "check" | "checkmate" | "stalemate" | "draw";

export function status(chess: Chess): Status {
  if (chess.isCheckmate()) return "checkmate";
  if (chess.isStalemate()) return "stalemate";
  if (chess.isDraw()) return "draw";
  return chess.inCheck() ? "check" : "playing";
}

export function drawReason(chess: Chess): string {
  if (chess.isInsufficientMaterial()) return "insufficient material";
  if (chess.isThreefoldRepetition()) return "threefold repetition";
  return "the fifty-move rule";
}

export const GLYPH: Record<Color, Record<PieceSymbol, string>> = {
  w: { k: "♔", q: "♕", r: "♖", b: "♗", n: "♘", p: "♙" },
  b: { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" },
};
