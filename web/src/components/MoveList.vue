<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";

const props = defineProps<{ sans: string[] }>();
const list = ref<HTMLElement | null>(null);

const rows = computed(() => {
  const out: { n: number; w: string; b?: string }[] = [];
  for (let i = 0; i < props.sans.length; i += 2) out.push({ n: i / 2 + 1, w: props.sans[i], b: props.sans[i + 1] });
  return out;
});

watch(
  () => props.sans.length,
  async () => {
    await nextTick();
    if (list.value) list.value.scrollTop = list.value.scrollHeight;
  },
);
</script>

<template>
  <div class="panel-block">
    <p class="label">Moves</p>
    <ol v-if="rows.length" ref="list" class="moves">
      <li v-for="r in rows" :key="r.n">
        <span class="mn">{{ r.n }}.</span>
        <span class="mv" :class="{ cur: (r.n - 1) * 2 === sans.length - 1 }">{{ r.w }}</span>
        <span class="mv" :class="{ cur: (r.n - 1) * 2 + 1 === sans.length - 1 }">{{ r.b ?? "" }}</span>
      </li>
    </ol>
    <p v-else class="muted">No moves yet.</p>
  </div>
</template>
