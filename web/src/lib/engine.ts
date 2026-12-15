/**
 * Stockfish 19 (lite, single-threaded WASM) in a Web Worker, spoken to over UCI.
 * Single-threaded needs no cross-origin isolation, so it runs on GitHub Pages as-is.
 */

export type Level = "easy" | "intermediate" | "hard";

/** Same settings as the terminal edition: Stockfish skill level and think time in ms. */
export const LEVELS: Record<Level, { label: string; skill: number; movetime: number }> = {
  easy: { label: "Easy", skill: 0, movetime: 200 },
  intermediate: { label: "Intermediate", skill: 10, movetime: 500 },
  hard: { label: "Hard", skill: 20, movetime: 1000 },
};

const ENGINE_URL = `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`;
const TIMEOUT_MS = 20_000;

export class Engine {
  private worker: Worker | null = null;
  private waiters: { prefix: string; resolve: (line: string) => void }[] = [];
  private ready: Promise<void> | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  /** Loads the engine once; later calls reuse it. */
  start(): Promise<void> {
    if (!this.ready) {
      this.ready = (async () => {
        const worker = new Worker(ENGINE_URL);
        this.worker = worker;
        worker.onmessage = (e: MessageEvent) => this.onLine(String(e.data));
        worker.onerror = () => this.fail();
        this.send("uci");
        await this.waitFor("uciok");
        await this.sync();
      })().catch((err) => {
        this.ready = null;
        this.terminate();
        throw err;
      });
    }
    return this.ready;
  }

  /** Picks a move for `fen`. Calls are serialised so a new game can't interleave with a search. */
  bestMove(fen: string, level: Level): Promise<string> {
    const run = async () => {
      await this.start();
      const { skill, movetime } = LEVELS[level];
      this.send(`setoption name Skill Level value ${skill}`);
      this.send(`position fen ${fen}`);
      this.send(`go movetime ${movetime}`);
      const line = await this.waitFor("bestmove");
      const uci = line.split(/\s+/)[1] ?? "";
      if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) throw new Error(`Stockfish returned "${line}"`);
      return uci;
    };
    const result = this.queue.then(run, run);
    this.queue = result.catch(() => undefined);
    return result;
  }

  /** Clears the engine's hash between games. */
  newGame(): void {
    if (!this.worker) return;
    this.send("stop");
    this.send("ucinewgame");
  }

  terminate(): void {
    this.worker?.terminate();
    this.worker = null;
    this.ready = null;
    this.fail();
  }

  private async sync() {
    this.send("isready");
    await this.waitFor("readyok");
  }

  private send(cmd: string) {
    this.worker?.postMessage(cmd);
  }

  private onLine(line: string) {
    const i = this.waiters.findIndex((w) => line.startsWith(w.prefix));
    if (i >= 0) this.waiters.splice(i, 1)[0].resolve(line);
  }

  private fail() {
    const waiting = this.waiters;
    this.waiters = [];
    for (const w of waiting) w.resolve("");
  }

  private waitFor(prefix: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiters = this.waiters.filter((w) => w !== waiter);
        reject(new Error(`Stockfish timed out waiting for ${prefix}`));
      }, TIMEOUT_MS);
      const waiter = {
        prefix,
        resolve: (line: string) => {
          clearTimeout(timer);
          if (line) resolve(line);
          else reject(new Error("Stockfish stopped"));
        },
      };
      this.waiters.push(waiter);
    });
  }
}
