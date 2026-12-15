/**
 * Browser client for chess_server.py: the same protocol the terminal edition speaks.
 * Keeps the seat token so a dropped connection (or a page reload) rejoins the room.
 */

import type { Color } from "./chess";

export const SERVER_URL: string = import.meta.env.VITE_ONLINE_SERVER || "ws://localhost:8765";

/** The server forfeits a player who stays away 60 s, so stop retrying a little before that. */
const RECONNECT_WINDOW_MS = 50_000;
const TOKEN_KEY = "chesscore.online.token";

export const TIME_CONTROLS = [
  { label: "No clock", minutes: 0, increment: 0 },
  { label: "3 min", minutes: 3, increment: 0 },
  { label: "5 min", minutes: 5, increment: 0 },
  { label: "10 min", minutes: 10, increment: 0 },
  { label: "15 + 10", minutes: 15, increment: 10 },
] as const;

export interface ServerGame {
  board: string[][];
  turn: Color;
  history: string[];
}

export interface Result {
  winner: Color | null;
  reason: "checkmate" | "stalemate" | "draw" | "resignation" | "timeout" | "abandonment" | "agreement";
}

export type ServerMessage =
  | { type: "room"; code: string; color: Color; token: string; minutes: number; increment: number }
  | {
      type: "state";
      color: Color;
      state: ServerGame;
      status: "playing" | "check" | "checkmate" | "stalemate" | "draw";
      started: boolean;
      clocks: Record<Color, number> | null;
      running: Color | null;
      opponent_connected: boolean;
      draw_offer: Color | null;
      result: Result | null;
    }
  | { type: "chat"; from: Color; text: string }
  | { type: "notice"; text: string }
  | { type: "error"; message: string; fatal?: boolean };

export type ClientEvent =
  | ServerMessage
  | { type: "connection"; connected: boolean }
  | { type: "gave_up"; reason: string };

export type Hello =
  | { type: "create"; minutes: number; increment: number; color?: Color }
  | { type: "join"; code: string }
  | { type: "rejoin"; token: string };

/** The seat this tab last held (per tab, so two tabs can play each other). */
export function savedSeat(): { token: string; code: string } | null {
  try {
    const seat = JSON.parse(sessionStorage.getItem(TOKEN_KEY) ?? "null");
    return seat && typeof seat.token === "string" && typeof seat.code === "string" ? seat : null;
  } catch {
    return null;
  }
}

export function forgetToken(): void {
  sessionStorage.removeItem(TOKEN_KEY);
}

/** Render's free plan sleeps when idle; an HTTP hit on /health starts waking it before we connect. */
export function wakeServer(): void {
  const health = SERVER_URL.replace(/^ws/, "http").replace(/\/$/, "") + "/health";
  fetch(health, { mode: "no-cors", cache: "no-store" }).catch(() => undefined);
}

export class OnlineClient {
  private ws: WebSocket | null = null;
  private token: string | null = null;
  private closing = false;
  private lostAt: number | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private hello: Hello,
    private onEvent: (e: ClientEvent) => void,
    private url = SERVER_URL,
  ) {
    if (hello.type === "rejoin") this.token = hello.token;
  }

  start(): void {
    this.connect();
  }

  send(payload: Record<string, unknown>): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(payload));
    return true;
  }

  close(): void {
    this.closing = true;
    clearTimeout(this.retryTimer);
    this.ws?.close();
    this.ws = null;
  }

  private connect() {
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url);
    } catch {
      this.onEvent({ type: "gave_up", reason: `The server address ${this.url} is not valid.` });
      return;
    }
    this.ws = ws;
    let opened = false;

    ws.onopen = () => {
      opened = true;
      ws.send(JSON.stringify(this.token ? { type: "rejoin", token: this.token } : this.hello));
    };

    ws.onmessage = (e) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(e.data));
      } catch {
        return;
      }
      if (!msg || typeof msg !== "object") return;
      if (this.lostAt !== null) {
        this.lostAt = null;
        this.onEvent({ type: "connection", connected: true });
      }
      if (msg.type === "room") {
        this.token = msg.token;
        sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ token: msg.token, code: msg.code }));
      }
      if (msg.type === "error" && msg.fatal) {
        forgetToken();
        this.closing = true;
      }
      this.onEvent(msg);
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.closing) return;
      if (this.token === null) {
        this.onEvent({
          type: "gave_up",
          reason: opened
            ? "The server closed the connection."
            : "Couldn't reach the online server. It may be starting up; try again in a minute.",
        });
        return;
      }
      const now = Date.now();
      if (this.lostAt === null) {
        this.lostAt = now;
        this.onEvent({ type: "connection", connected: false });
      } else if (now - this.lostAt > RECONNECT_WINDOW_MS) {
        forgetToken();
        this.onEvent({ type: "gave_up", reason: "Connection lost and couldn't be restored." });
        return;
      }
      this.retryTimer = setTimeout(() => this.connect(), 1500);
    };
  }
}
