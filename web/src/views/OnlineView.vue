<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import type { Key } from "chessground/types";
import ChessBoard from "../components/ChessBoard.vue";
import MoveList from "../components/MoveList.vue";
import PlayerBar from "../components/PlayerBar.vue";
import PromotionPicker from "../components/PromotionPicker.vue";
import ResultDialog from "../components/ResultDialog.vue";
import { captured, colorName, dests, fromUci, isPromotion, lastMove, other, toCg, toUci, type Color, type Promotion } from "../lib/chess";
import {
  OnlineClient, SERVER_URL, TIME_CONTROLS, forgetToken, savedSeat, wakeServer,
  type ClientEvent, type Hello, type Result, type ServerMessage,
} from "../lib/online";

const props = defineProps<{ room?: string }>();
const emit = defineEmits<{ exit: [] }>();

type StateMsg = Extract<ServerMessage, { type: "state" }>;
type RoomMsg = Extract<ServerMessage, { type: "room" }>;

const stage = ref<"lobby" | "connecting" | "room">("lobby");
const lobbyError = ref<string | null>(null);
const slowConnect = ref(false);
const pickTime = ref(0);
const pickColor = ref<Color | "random">("random");
const joinCode = ref((props.room ?? "").toUpperCase());

const room = ref<RoomMsg | null>(null);
const state = shallowRef<StateMsg | null>(null);
const optimistic = ref<string[] | null>(null);
const connected = ref(true);
const notice = ref<string | null>(null);
const chat = ref<{ from: Color | "sys"; text: string }[]>([]);
const chatText = ref("");
const chatList = ref<HTMLElement | null>(null);
const flipped = ref(false);
const pending = ref<{ from: Key; to: Key } | null>(null);
const copied = ref(false);

let client: OnlineClient | null = null;
let slowTimer: ReturnType<typeof setTimeout> | undefined;
let noticeTimer: ReturnType<typeof setTimeout> | undefined;

// Clocks tick locally between server updates.
const now = ref(performance.now());
let receivedAt = performance.now();
const ticker = setInterval(() => (now.value = performance.now()), 200);

onMounted(() => {
  wakeServer();
  const seat = savedSeat();
  const invited = props.room?.toUpperCase();
  if (seat && (!invited || invited === seat.code)) connect({ type: "rejoin", token: seat.token });
  else if (invited) connect({ type: "join", code: invited });
});

onBeforeUnmount(() => {
  clearInterval(ticker);
  clearTimeout(slowTimer);
  client?.close();
});

function connect(hello: Hello) {
  client?.close();
  lobbyError.value = null;
  stage.value = "connecting";
  slowConnect.value = false;
  clearTimeout(slowTimer);
  slowTimer = setTimeout(() => (slowConnect.value = true), 3000);
  client = new OnlineClient(hello, onEvent);
  client.start();
}

function create() {
  const tc = TIME_CONTROLS[pickTime.value];
  const hello: Hello = { type: "create", minutes: tc.minutes, increment: tc.increment };
  if (pickColor.value !== "random") hello.color = pickColor.value;
  connect(hello);
}

function join() {
  const code = joinCode.value.trim().toUpperCase();
  if (!/^[A-Z0-9]{5}$/.test(code)) {
    lobbyError.value = "Room codes are 5 letters or digits.";
    return;
  }
  connect({ type: "join", code });
}

function toLobby(error: string | null = null) {
  client?.close();
  client = null;
  forgetToken();
  room.value = null;
  state.value = null;
  mateDismissed.value = false;
  chat.value = [];
  stage.value = "lobby";
  lobbyError.value = error;
  history.replaceState(null, "", location.pathname);
}

function flash(text: string) {
  notice.value = text;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (notice.value = null), 4000);
}

function onEvent(e: ClientEvent) {
  switch (e.type) {
    case "room":
      room.value = e;
      clearTimeout(slowTimer);
      stage.value = "room";
      history.replaceState(null, "", `${location.pathname}?room=${e.code}`);
      break;
    case "state":
      state.value = e;
      optimistic.value = null;
      receivedAt = performance.now();
      break;
    case "chat":
      chat.value = [...chat.value, { from: e.from, text: e.text }].slice(-50);
      void nextTick(() => chatList.value && (chatList.value.scrollTop = chatList.value.scrollHeight));
      break;
    case "notice":
      flash(e.text);
      break;
    case "error":
      if (e.fatal) toLobby(e.message);
      else {
        optimistic.value = null;
        flash(e.message);
      }
      break;
    case "connection":
      connected.value = e.connected;
      break;
    case "gave_up":
      toLobby(e.reason);
      break;
  }
}

const me = computed<Color>(() => room.value?.color ?? "w");
const history_ = computed(() => optimistic.value ?? state.value?.state.history ?? []);
const chess = computed(() => fromUci(history_.value));
const turn = computed<Color>(() => chess.value.turn());
const result = computed<Result | null>(() => state.value?.result ?? null);
const started = computed(() => !!state.value?.started);
const active = computed(() => started.value && !result.value);
const myTurn = computed(() => active.value && turn.value === me.value && connected.value && !optimistic.value);
const caps = computed(() => captured(chess.value));
const orientation = computed(() => toCg(flipped.value ? other(me.value) : me.value));
const shareUrl = computed(() => (room.value ? `${import.meta.env.VITE_DESKTOP ? "https://williambgronsberg.github.io/-chesscore-web/" : location.origin + location.pathname}?room=${room.value.code}` : ""));

function clockFor(c: Color): string | null {
  const s = state.value;
  if (!s?.clocks) return null;
  let left = s.clocks[c];
  if (s.running === c) left -= (now.value - receivedAt) / 1000;
  left = Math.max(0, left);
  const secs = Math.ceil(left - 1e-9);
  if (left < 10) return left.toFixed(1).padStart(4, "0");
  return `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
}
const lowClock = (c: Color) => {
  const s = state.value;
  return !!s?.clocks && s.clocks[c] - (s.running === c ? (now.value - receivedAt) / 1000 : 0) < 20;
};

// Checkmate dialog: shown once per game; closing it leaves the final position on view.
const mateDismissed = ref(false);
const showMate = computed(() => result.value?.reason === "checkmate" && !mateDismissed.value);

const resultText = computed(() => {
  const r = result.value;
  if (!r) return null;
  if (r.winner === null) {
    const draw: Record<string, string> = { stalemate: "Stalemate. It's a draw.", agreement: "Draw agreed." };
    return { text: draw[r.reason] ?? "The game is a draw by rule.", tone: "warn" };
  }
  const win: Record<string, string> = {
    checkmate: "Checkmate! You win.",
    resignation: "Your opponent resigned. You win!",
    timeout: "Your opponent ran out of time. You win!",
    abandonment: "Your opponent left the game. You win!",
  };
  const lose: Record<string, string> = {
    checkmate: "Checkmate. You lose.",
    resignation: "You resigned.",
    timeout: "You ran out of time. You lose.",
    abandonment: "You left the game. You lose.",
  };
  return r.winner === me.value
    ? { text: win[r.reason] ?? "You win!", tone: "ok" }
    : { text: lose[r.reason] ?? "You lose.", tone: "error" };
});

const message = computed(() => {
  if (resultText.value) return resultText.value;
  if (!connected.value) return { text: "Connection lost. Reconnecting…", tone: "error" };
  if (!started.value) return { text: "Waiting for an opponent to join…", tone: "info" };
  if (!state.value?.opponent_connected) return { text: "Your opponent disconnected. They have 60 seconds to return.", tone: "warn" };
  if (state.value?.draw_offer === other(me.value)) return { text: "Your opponent offers a draw.", tone: "warn" };
  const check = state.value?.status === "check" && turn.value === me.value;
  if (turn.value === me.value) return { text: check ? "Check! Your move." : "Your move.", tone: check ? "warn" : "info" };
  return { text: "Opponent's move.", tone: "info" };
});

function play(from: Key, to: Key, promotion?: Promotion) {
  const next = fromUci(history_.value);
  try {
    const m = next.move({ from, to, promotion });
    const uci = toUci(m);
    optimistic.value = [...history_.value, uci];
    if (!client?.send({ type: "move", uci })) optimistic.value = null;
  } catch {
    optimistic.value = null;
    state.value = state.value ? { ...state.value } : null; // snap the board back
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
  state.value = state.value ? { ...state.value } : null;
}

function sendChat() {
  const text = chatText.value.trim();
  if (text && client?.send({ type: "chat", text })) chatText.value = "";
}

function resign() {
  if (active.value && confirm("Resign this game?")) client?.send({ type: "resign" });
}

function leave() {
  if (active.value && !confirm("Leaving resigns the game. Leave?")) return;
  if (active.value) client?.send({ type: "resign" });
  toLobby();
}

function exit() {
  toLobby();
  emit("exit");
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(shareUrl.value);
    copied.value = true;
    setTimeout(() => (copied.value = false), 1500);
  } catch {
    /* clipboard blocked */
  }
}

const serverHost = (() => {
  try {
    return new URL(SERVER_URL).host;
  } catch {
    return SERVER_URL;
  }
})();
</script>

<template>
  <section v-if="stage === 'lobby'" class="card setup">
    <p class="label">Play online</p>
    <h2>Create a room</h2>
    <fieldset>
      <legend class="label">Time control</legend>
      <div class="seg wrap">
        <button v-for="(tc, i) in TIME_CONTROLS" :key="tc.label" :class="{ on: pickTime === i }" @click="pickTime = i">
          {{ tc.label }}
        </button>
      </div>
    </fieldset>
    <fieldset>
      <legend class="label">You play</legend>
      <div class="seg">
        <button v-for="c in (['w', 'random', 'b'] as const)" :key="c" :class="{ on: pickColor === c }" @click="pickColor = c">
          {{ c === "random" ? "Random" : colorName(c) }}
        </button>
      </div>
    </fieldset>
    <div class="actions">
      <button class="btn primary" @click="create">Create room</button>
    </div>

    <div class="divider"><span>or</span></div>

    <h2>Join a room</h2>
    <form class="join" @submit.prevent="join">
      <label class="sr-only" for="code">Room code</label>
      <input
        id="code"
        v-model="joinCode"
        class="code-input"
        maxlength="5"
        autocomplete="off"
        autocapitalize="characters"
        spellcheck="false"
        placeholder="ABCDE"
        @input="joinCode = joinCode.toUpperCase()"
      />
      <button class="btn primary" type="submit">Join</button>
    </form>

    <p v-if="lobbyError" class="status error" role="alert">{{ lobbyError }}</p>
    <p class="hint">Server: {{ serverHost }} · Terminal players can join the same rooms.</p>
    <div class="actions">
      <button class="btn ghost" @click="exit">Back</button>
    </div>
  </section>

  <section v-else-if="stage === 'connecting'" class="card setup center">
    <p class="label">Play online</p>
    <h2>Connecting<span class="blink">_</span></h2>
    <p v-if="slowConnect" class="muted">The free server sleeps when nobody is playing. Waking it can take up to a minute.</p>
    <div class="actions">
      <button class="btn ghost" @click="toLobby()">Cancel</button>
    </div>
  </section>

  <section v-else class="game">
    <div class="board-col">
      <PlayerBar
        name="Opponent"
        :color="other(me)"
        :captured="caps[other(me)]"
        :active="active && turn !== me"
        :clock="clockFor(other(me))"
        :low="lowClock(other(me))"
        :note="started && !state?.opponent_connected && !result ? 'away' : undefined"
        :class="{ 'p-bottom': flipped }"
      />
      <ChessBoard
        :fen="chess.fen()"
        :orientation="orientation"
        :turn-color="toCg(turn)"
        :movable="myTurn ? toCg(me) : undefined"
        :dests="dests(chess)"
        :last-move="lastMove(chess)"
        :check="chess.inCheck()"
        @move="onMove"
      />
      <PlayerBar
        :name="`You · ${colorName(me)}`"
        :color="me"
        :captured="caps[me]"
        :active="active && turn === me"
        :clock="clockFor(me)"
        :low="lowClock(me)"
        :class="{ 'p-top': flipped }"
      />
    </div>

    <aside class="side">
      <div class="room-code">
        <div>
          <p class="label">Room</p>
          <p class="code">{{ room?.code }}</p>
        </div>
        <button class="btn" @click="copyLink">{{ copied ? "Copied" : "Copy invite link" }}</button>
      </div>

      <p class="status" :class="message.tone" role="status" aria-live="polite">{{ message.text }}</p>
      <p v-if="notice" class="status info">{{ notice }}</p>

      <div v-if="active && state?.draw_offer === other(me)" class="controls">
        <button class="btn primary" @click="client?.send({ type: 'draw_accept' })">Accept draw</button>
        <button class="btn" @click="client?.send({ type: 'draw_decline' })">Decline</button>
      </div>

      <MoveList :sans="chess.history()" />

      <div class="panel-block">
        <p class="label">Chat</p>
        <ul ref="chatList" class="chat">
          <li v-for="(c, i) in chat" :key="i" :class="c.from === me ? 'mine' : 'theirs'">
            <span class="who">{{ c.from === me ? "You" : "Opponent" }}</span> {{ c.text }}
          </li>
          <li v-if="!chat.length" class="muted">Say hi.</li>
        </ul>
        <form class="chat-form" @submit.prevent="sendChat">
          <label class="sr-only" for="chat">Message</label>
          <input id="chat" v-model="chatText" maxlength="200" autocomplete="off" placeholder="Message" />
          <button class="btn" type="submit">Send</button>
        </form>
      </div>

      <div class="controls">
        <button class="btn" @click="flipped = !flipped">Flip</button>
        <button class="btn" :disabled="!active || state?.draw_offer === me" @click="client?.send({ type: 'draw_offer' })">
          {{ state?.draw_offer === me ? "Draw offered" : "Offer draw" }}
        </button>
        <button class="btn" :disabled="!active" @click="resign">Resign</button>
        <button class="btn primary" @click="result ? toLobby() : leave()">{{ result ? "New room" : "Leave" }}</button>
      </div>
    </aside>

    <PromotionPicker v-if="pending" :color="me" @pick="onPromote" @cancel="cancelPromotion" />

    <ResultDialog
      v-if="showMate && result"
      title="Checkmate"
      :message="result.winner === me ? `You checkmated your opponent in ${Math.ceil(chess.history().length / 2)} moves.` : 'Your opponent checkmated you. Good game!'"
      :winner="result.winner"
      :outcome="result.winner === me ? 'win' : 'loss'"
      primary-label="New room"
      secondary-label="Menu"
      @primary="toLobby()"
      @secondary="exit()"
      @close="mateDismissed = true"
    />
  </section>
</template>
