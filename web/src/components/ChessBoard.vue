<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { Chessground } from "chessground";
import type { Api } from "chessground/api";
import type { Key } from "chessground/types";
import type { CgColor } from "../lib/chess";

const props = defineProps<{
  fen: string;
  orientation: CgColor;
  turnColor: CgColor;
  /** The side the user may move now, or undefined when the board is locked. */
  movable?: CgColor;
  dests: Map<Key, Key[]>;
  lastMove?: [Key, Key];
  check: boolean;
}>();

const emit = defineEmits<{ move: [from: Key, to: Key] }>();

const el = ref<HTMLElement | null>(null);
let cg: Api | null = null;

function config() {
  return {
    fen: props.fen,
    orientation: props.orientation,
    turnColor: props.turnColor,
    lastMove: props.lastMove,
    check: props.check,
    movable: {
      color: props.movable,
      dests: props.movable ? props.dests : new Map(),
    },
  };
}

onMounted(() => {
  cg = Chessground(el.value!, {
    ...config(),
    coordinates: true,
    animation: { enabled: true, duration: 180 },
    highlight: { lastMove: true, check: true },
    movable: { ...config().movable, free: false, showDests: true },
    premovable: { enabled: false },
    draggable: { showGhost: true },
    events: { move: (from, to) => emit("move", from, to) },
  });
});

watch(
  () => [props.fen, props.orientation, props.turnColor, props.movable, props.dests, props.lastMove, props.check],
  () => cg?.set(config()),
);

onBeforeUnmount(() => cg?.destroy());
</script>

<template>
  <div class="board-wrap">
    <div ref="el" class="board" />
  </div>
</template>
