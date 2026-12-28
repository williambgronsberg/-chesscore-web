<script setup lang="ts">
import { ref } from "vue";
import ComputerView from "./views/ComputerView.vue";
import OnlineView from "./views/OnlineView.vue";
import DownloadButton from "./components/DownloadButton.vue";
import { savedSeat, wakeServer } from "./lib/online";

type Screen = "menu" | "computer" | "online";

const params = new URLSearchParams(location.search);
const roomParam = params.get("room") ?? undefined;
const screen = ref<Screen>(roomParam || savedSeat() ? "online" : "menu");
const hasSave = ref(!!localStorage.getItem("chesscore.computer"));
const stage = import.meta.env.VITE_STAGE;
const desktop = !!import.meta.env.VITE_DESKTOP;

function go(s: Screen) {
  hasSave.value = !!localStorage.getItem("chesscore.computer");
  screen.value = s;
  window.scrollTo({ top: 0 });
}
</script>

<template>
  <header class="top">
    <button class="brand" aria-label="ChessCore home" @click="go('menu')">
      <span class="prompt" aria-hidden="true">&gt;</span> CHESSCORE <span v-if="!desktop" class="ed">web</span>
    </button>
    <span v-if="stage" class="stage">{{ stage }}</span>
  </header>

  <main>
    <section v-if="screen === 'menu'" class="hero">
      <pre class="ascii" aria-hidden="true">┌───┬───┬───┐
│ ♜ │ ♞ │ ♝ │
├───┼───┼───┤
│ ○ │[♙]│   │
└───┴───┴───┘</pre>
      <h1>CHESSCORE</h1>
      <p class="label">{{ desktop ? "Desktop edition" : "Web edition" }}</p>
      <p class="lede">{{ desktop ? "Play Stockfish, also without internet" : "Play Stockfish right in your browser" }}, or invite a friend to a room. Terminal players can join the same rooms.</p>
      <nav class="menu" aria-label="Game modes">
        <button class="menu-item" @click="go('computer')">
          <span class="mi-key">01</span>
          <span class="mi-title">{{ hasSave ? "Continue vs computer" : "Play against computer" }}</span>
          <span class="mi-sub">Stockfish 19 · Easy, Intermediate, Hard</span>
        </button>
        <button class="menu-item" @mouseenter="wakeServer" @focus="wakeServer" @click="go('online')">
          <span class="mi-key">02</span>
          <span class="mi-title">Play online</span>
          <span class="mi-sub">Create or join a room · clocks · chat</span>
        </button>
        <a class="menu-item" href="https://github.com/williambgronsberg/-chesscore-web" target="_blank" rel="noopener">
          <span class="mi-key">03</span>
          <span class="mi-title">Terminal edition ↗</span>
          <span class="mi-sub">Keyboard-only chess for Windows terminals</span>
        </a>
      </nav>
      <DownloadButton v-if="!desktop" />
    </section>

    <ComputerView v-else-if="screen === 'computer'" @exit="go('menu')" />
    <OnlineView v-else :room="roomParam" @exit="go('menu')" />
  </main>

  <footer class="foot">
    <span>ChessCore · <a href="https://williambgronsberg.no" target="_blank" rel="noopener">William B. Grønsberg</a></span>
    <span>Engine: <a href="https://github.com/nmrugg/stockfish.js" target="_blank" rel="noopener">Stockfish.js</a> (GPL-3.0)</span>
  </footer>
</template>
