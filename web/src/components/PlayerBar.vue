<script setup lang="ts">
import type { Captured, Color } from "../lib/chess";
import { GLYPH, other } from "../lib/chess";

defineProps<{
  name: string;
  color: Color;
  captured: Captured;
  active: boolean;
  clock?: string | null;
  low?: boolean;
  note?: string;
}>();
</script>

<template>
  <div class="player" :class="{ active }">
    <span class="dot" :class="color === 'w' ? 'white' : 'black'" aria-hidden="true" />
    <span class="pname">{{ name }}</span>
    <span v-if="note" class="pnote">{{ note }}</span>
    <span class="caps" :aria-label="`Captured: ${captured.pieces.length} pieces`">
      <span v-for="(p, i) in captured.pieces" :key="i">{{ GLYPH[other(color)][p] }}</span>
      <span v-if="captured.lead" class="lead">+{{ captured.lead }}</span>
    </span>
    <span v-if="clock" class="clock" :class="{ running: active, low }">{{ clock }}</span>
  </div>
</template>
