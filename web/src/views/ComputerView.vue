<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import type { Chess } from "chess.js";
import type { Key } from "chessground/types";
import ChessBoard from "../components/ChessBoard.vue";
import MoveList from "../components/MoveList.vue";
import PlayerBar from "../components/PlayerBar.vue";
import PromotionPicker from "../components/PromotionPicker.vue";
import ResultDialog from "../components/ResultDialog.vue";
import {
  captured, colorName, dests, drawReason, fromUci, isPromotion, lastMove, other, status, toCg, toUci,
  type Color, type Promotion,
} from "../lib/chess";
import { Engine, LEVELS, type Level } from "../lib/engine";

const emit = defineEmits<{ exit: [] }>();

const SAVE_KEY = "chesscore.computer";

interface Saved {
  color: Color;
  level: Level;
  moves: string[];
  resigned?: boolean;
}

function load(): Saved | null {
  try {
    const data = JSON.parse(localStorage.getItem(SAVE_KEY) ?? "null");
    if (data && (data.color === "w" || data.color === "b") && data.level in LEVELS && Array.isArray(data.moves)) {
      return { color: data.color, level: data.level, moves: data.moves.filter((m: unknown) => typeof m === "string"), resigned: !!data.resigned };
    }
  } catch {
    /* ignore a broken save */
  }
  return null;
}

const saved = load();
const setup = ref(!saved);
const pickColor = ref<Color | "random">("w");
const pickLevel = ref<Level>(saved?.level ?? "intermediate");

const color = ref<Color>(saved?.color ?? "w");
const level = ref<Level>(saved?.level ?? "intermediate");
const moves = ref<string[]>(saved?.moves ?? []);
const resigned = ref(saved?.resigned ?? false);
const flipped = ref(false);
const thinking = ref(false);
const engineError = ref<string | null>(null);
const pending = ref<{ from: Key; to: Key } | null>(null);

const chess = shallowRef<Chess>(fromUci(moves.value));
watch(moves, (m) => (chess.value = fromUci(m)), { deep: true });

watch(
  [color, level, moves, resigned],
  () => {
    if (!setup.value) {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ color: color.value, level: level.value, moves: moves.value, resigned: resigned.value }));
    }
  },
  { deep: true },
);

const engine = new Engine();
let searchId = 0;
onBeforeUnmount(() => engine.terminate());

const st = computed(() => status(chess.value));
const over = computed(() => resigned.value || st.value === "checkmate" || st.value === "stalemate" || st.value === "draw");
const turn = computed<Color>(() => chess.value.turn());
// Checkmate dialog: shown once per mate; closing it leaves the final position on view.
const mateDismissed = ref(false);
watch(moves, () => (mateDismissed.value = false), { deep: true });
const showMate = computed(() => st.value === "checkmate" && !resigned.value && !mateDismissed.value && !setup.value);
const iWon = computed(() => turn.value !== color.value);

const myTurn = computed(() => !over.value && turn.value === color.value && !thinking.value);
const orientation = computed(() => toCg(flipped.value ? other(color.value) : color.value));
const caps = computed(() => captured(chess.value));
const sans = computed(() => chess.value.history());
const legal = computed(() => dests(chess.value));

const message = computed(() => {
  if (engineError.value) return { text: engineError.value, tone: "error" };
  if (resigned.value) return { text: "You resigned. Stockfish wins.", tone: "error" };
  switch (st.value) {
    case "checkmate":
      return turn.value === color.value
        ? { text: "Checkmate. Stockfish wins.", tone: "error" }
        : { text: "Checkmate! You win.", tone: "ok" };
    case "stalemate":
      return { text: "Stalemate. It's a draw.", tone: "warn" };
    case "draw":
      return { text: `Draw by ${drawReason(chess.value)}.`, tone: "warn" };
  }
  if (thinking.value) return { text: "Stockfish is thinking…", tone: "info" };
  if (st.value === "check") return { text: "Check! Your move.", tone: "warn" };
  return { text: "Your move.", tone: "info" };
});

async function engineMove() {
  if (over.value || turn.value === color.value) return;
  const id = ++searchId;
  thinking.value = true;
  engineError.value = null;
  try {
    const uci = await engine.bestMove(chess.value.fen(), level.value);
    if (id !== searchId) return;
    const next = fromUci(moves.value);
    next.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    moves.value = [...moves.value, uci];
  } catch (err) {
    if (id === searchId) engineError.value = `The engine couldn't move (${(err as Error).message}). Try Undo or a new game.`;
  } finally {
    if (id === searchId) thinking.value = false;
  }
}

watch([turn, over, setup], () => {
  if (!setup.value) void engineMove();
}, { immediate: true });

function play(from: Key, to: Key, promotion?: Promotion) {
  const next = fromUci(moves.value);
  try {
    const m = next.move({ from, to, promotion });
    moves.value = [...moves.value, toUci(m)];
  } catch {
    chess.value = fromUci(moves.value); // snap the board back
  }
}

function onMove(from: Key, to: Key) {
  if (isPromotion(chess.value, from, to)) pending.value = { from, to };
  else play(from, to);
}

function onPromote(p: Promotion) {
  const m = pending.value;
  pending.value = null;
  if (m) play(m.from, m.to, p);
}

function cancelPromotion() {
  pending.value = null;
  chess.value = fromUci(moves.value);
}

function cancelSearch() {
  searchId++;
  thinking.value = false;
  engine.newGame();
}

function undo() {
  cancelSearch();
  resigned.value = false;
  engineError.value = null;
  const m = [...moves.value];
  // Take back the engine's reply and your move, so it's your turn again.
  m.pop();
  if (m.length % 2 !== (color.value === "w" ? 0 : 1)) m.pop();
  moves.value = m;
}

function resign() {
  if (!over.value && confirm("Resign this game?")) {
    cancelSearch();
    resigned.value = true;
  }
}

function start() {
  cancelSearch();
  color.value = pickColor.value === "random" ? (Math.random() < 0.5 ? "w" : "b") : pickColor.value;
  level.value = pickLevel.value;
  moves.value = [];
  resigned.value = false;
  engineError.value = null;
  flipped.value = false;
  setup.value = false;
  localStorage.setItem(SAVE_KEY, JSON.stringify({ color: color.value, level: level.value, moves: [], resigned: false }));
  void engine.start().catch(() => undefined);
}

function newGame() {
  if (over.value || moves.value.length === 0 || confirm("Abandon this game and start a new one?")) {
    cancelSearch();
    pickLevel.value = level.value;
    setup.value = true;
  }
}

function leave() {
  cancelSearch();
  emit("exit");
}

const copied = ref(false);
async function copyPgn() {
  chess.value.header("White", color.value === "w" ? "You" : `Stockfish (${LEVELS[level.value].label})`);
  chess.value.header("Black", color.value === "b" ? "You" : `Stockfish (${LEVELS[level.value].label})`);
  try {
    await navigator.clipboard.writeText(chess.value.pgn());
    copied.value = true;
    setTimeout(() => (copied.value = false), 1500);
  } catch {
    /* clipboard blocked */
  }
}
</script>

<template>
  <section v-if="setup" class="card setup">
    <p class="label">Play against the computer</p>
    <h2>New game</h2>
    <fieldset>
      <legend class="label">You play</legend>
      <div class="seg">
        <button v-for="c in (['w', 'random', 'b'] as const)" :key="c" :class="{ on: pickColor === c }" @click="pickColor = c">
          {{ c === "random" ? "Random" : colorName(c) }}
        </button>
      </div>
    </fieldset>
    <fieldset>
      <legend class="label">Difficulty</legend>
      <div class="seg">
        <button v-for="(l, key) in LEVELS" :key="key" :class="{ on: pickLevel === key }" @click="pickLevel = key">
          {{ l.label }}
        </button>
      </div>
    </fieldset>
    <div class="actions">
      <button class="btn ghost" @click="leave">Back</button>
      <button class="btn primary" @click="start">Start game</button>
    </div>
  </section>

  <section v-else class="game">
    <div class="board-col">
      <PlayerBar
        :name="`Stockfish · ${LEVELS[level].label}`"
        :color="other(color)"
        :captured="caps[other(color)]"
        :active="!over && turn !== color"
        :note="thinking ? 'thinking…' : undefined"
        :class="{ 'p-bottom': flipped }"
      />
      <ChessBoard
        :fen="chess.fen()"
        :orientation="orientation"
        :turn-color="toCg(turn)"
        :movable="myTurn ? toCg(color) : undefined"
        :dests="legal"
        :last-move="lastMove(chess)"
        :check="chess.inCheck()"
        @move="onMove"
      />
      <PlayerBar name="You" :color="color" :captured="caps[color]" :active="!over && turn === color" :class="{ 'p-top': flipped }" />
    </div>

    <aside class="side">
      <p class="status" :class="message.tone" role="status" aria-live="polite">{{ message.text }}</p>
      <MoveList :sans="sans" />
      <div class="controls">
        <button class="btn" :disabled="moves.length < (color === 'w' ? 1 : 2)" @click="undo">Undo</button>
        <button class="btn" @click="flipped = !flipped">Flip</button>
        <button class="btn" :disabled="over" @click="resign">Resign</button>
        <button class="btn" :disabled="!moves.length" @click="copyPgn">{{ copied ? "Copied" : "Copy PGN" }}</button>
        <button class="btn primary" @click="newGame">New game</button>
        <button class="btn ghost" @click="leave">Menu</button>
      </div>
    </aside>

    <PromotionPicker v-if="pending" :color="color" @pick="onPromote" @cancel="cancelPromotion" />

    <ResultDialog
      v-if="showMate"
      title="Checkmate"
      :message="iWon ? `You beat Stockfish on ${LEVELS[level].label} in ${Math.ceil(moves.length / 2)} moves.` : `Stockfish (${LEVELS[level].label}) checkmated you. Undo to try another line, or start over.`"
      :winner="iWon ? color : other(color)"
      :outcome="iWon ? 'win' : 'loss'"
      primary-label="New game"
      :secondary-label="iWon ? (copied ? 'Copied' : 'Copy PGN') : 'Undo'"
      @primary="mateDismissed = true; newGame()"
      @secondary="iWon ? copyPgn() : undo()"
      @close="mateDismissed = true"
    />
  </section>
</template>
