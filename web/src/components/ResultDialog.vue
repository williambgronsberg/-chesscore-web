<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import type { Color } from "../lib/chess";
import { GLYPH } from "../lib/chess";

defineProps<{
  title: string;
  message: string;
  /** The side that won, or null for a draw. */
  winner: Color | null;
  /** Whether the viewer won, lost, or neither (spectating / draw). */
  outcome: "win" | "loss" | "draw";
  primaryLabel: string;
  secondaryLabel?: string;
}>();

const emit = defineEmits<{ primary: []; secondary: []; close: [] }>();
const primaryBtn = ref<HTMLButtonElement | null>(null);

function onKey(e: KeyboardEvent) {
  if (e.key === "Escape") emit("close");
}
onMounted(async () => {
  window.addEventListener("keydown", onKey);
  await nextTick();
  primaryBtn.value?.focus();
});
onBeforeUnmount(() => window.removeEventListener("keydown", onKey));
</script>

<template>
  <Teleport to="body">
    <div class="overlay result-overlay" @click.self="emit('close')">
      <div class="sheet result" :class="outcome" role="alertdialog" aria-modal="true" aria-labelledby="result-title" aria-describedby="result-msg">
        <button class="result-close" aria-label="Close and view the board" @click="emit('close')">×</button>
        <div class="result-king" aria-hidden="true">{{ winner ? GLYPH[winner].k : "½" }}</div>
        <p class="label">{{ outcome === "win" ? "Victory" : outcome === "loss" ? "Defeat" : "Game over" }}</p>
        <h2 id="result-title">{{ title }}</h2>
        <p id="result-msg" class="muted">{{ message }}</p>
        <div class="result-actions">
          <button v-if="secondaryLabel" class="btn" @click="emit('secondary')">{{ secondaryLabel }}</button>
          <button ref="primaryBtn" class="btn primary" @click="emit('primary')">{{ primaryLabel }}</button>
        </div>
        <button class="result-view" @click="emit('close')">View board</button>
      </div>
    </div>
  </Teleport>
</template>
