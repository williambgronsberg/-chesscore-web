<script setup lang="ts">
import { onBeforeUnmount, onMounted } from "vue";
import type { Color, Promotion } from "../lib/chess";
import { GLYPH } from "../lib/chess";

defineProps<{ color: Color }>();
const emit = defineEmits<{ pick: [piece: Promotion]; cancel: [] }>();

const PIECES: { key: Promotion; name: string }[] = [
  { key: "q", name: "Queen" },
  { key: "r", name: "Rook" },
  { key: "b", name: "Bishop" },
  { key: "n", name: "Knight" },
];

function onKey(e: KeyboardEvent) {
  if (e.key === "Escape") emit("cancel");
}
onMounted(() => window.addEventListener("keydown", onKey));
onBeforeUnmount(() => window.removeEventListener("keydown", onKey));
</script>

<template>
  <Teleport to="body">
    <div class="overlay" @click.self="emit('cancel')">
      <div class="sheet" role="dialog" aria-modal="true" aria-label="Choose a promotion piece">
        <p class="label">Promote to</p>
        <div class="promo">
          <button v-for="p in PIECES" :key="p.key" class="promo-btn" :aria-label="p.name" @click="emit('pick', p.key)">
            <span aria-hidden="true">{{ GLYPH[color][p.key] }}</span>
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
