<script setup lang="ts">
import { ref, onUnmounted } from 'vue';
const props = defineProps<{ items: any[]; disabled?: boolean }>();
const emit = defineEmits<{ move: [from: number, to: number] }>();
const list = ref<HTMLElement>(), from = ref(-1), to = ref(-1);
let stop = () => {};
onUnmounted(() => stop());
function move(index: number, target: number) {
  if (!props.disabled && target >= 0 && target < props.items.length && target !== index) emit('move', index, target);
}
// Pointer events in plaats van HTML5-drag: werkt ook met aanraken. Op een scherm sleep je aan de greep, zodat scrollen blijft werken.
function down(event: PointerEvent, index: number) {
  if (props.disabled || event.button !== 0 || event.pointerType === 'touch' && !(event.target as Element).closest('.grip')) return;
  const startX = event.clientX, startY = event.clientY;
  const drag = (e: PointerEvent) => {
    if (from.value < 0 && Math.hypot(e.clientX - startX, e.clientY - startY) < 6) return;
    from.value = index;
    const rows = [...list.value!.children] as HTMLElement[];
    let before = rows.findIndex(row => { const box = row.getBoundingClientRect(); return e.clientY < box.top + box.height / 2; });
    if (before < 0) before = rows.length;
    to.value = before > index ? before - 1 : before;
  };
  const drop = () => { const target = to.value, moved = from.value >= 0; stop(); if (moved) move(index, target); };
  stop = () => {
    window.removeEventListener('pointermove', drag);
    window.removeEventListener('pointerup', drop);
    window.removeEventListener('pointercancel', stop);
    from.value = to.value = -1;
  };
  window.addEventListener('pointermove', drag);
  window.addEventListener('pointerup', drop);
  window.addEventListener('pointercancel', stop);
}
</script>
<template>
  <ol ref="list" class="sort-list">
    <li v-for="(item, index) in items" :key="item.id" :class="{ dragging: from === index, 'drop-before': to === index && to < from, 'drop-after': to === index && to > from }"
      @pointerdown="down($event, index)" @dragstart.prevent @keydown.alt.up.prevent="move(index, index - 1)" @keydown.alt.down.prevent="move(index, index + 1)">
      <span class="grip" aria-hidden="true">⠿</span>
      <slot :item="item" :index="index" />
    </li>
  </ol>
</template>
