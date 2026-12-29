<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { SHEET, paint, type Stroke } from './strokes';
const props = defineProps<{ storeKey: string }>();
const canvas = ref<HTMLCanvasElement | null>(null);
const inks = [['#22170f', 'zwart'], ['#d62d20', 'rood'], ['#1d5fd0', 'blauw'], ['#16833c', 'groen'], ['#f2a007', 'geel']];
const sizes = [[5, 'dun'], [12, 'normaal'], [28, 'dik']];
const ink = ref(inks[0][0]), size = ref(12), eraser = ref(false);
// Wat al op papier staat overleeft een herladen pagina of weggevallen verbinding.
const strokes = ref<Stroke[]>(JSON.parse(sessionStorage.getItem(props.storeKey) || '[]'));
let current: Extract<Stroke, { points: any }> | null = null;
const context = () => canvas.value!.getContext('2d')!;
const redraw = () => paint(context(), strokes.value);
function keep() { try { sessionStorage.setItem(props.storeKey, JSON.stringify(strokes.value)); } catch { /* vol: dan alleen in het geheugen */ } }
function point(event: PointerEvent): [number, number] {
  const box = canvas.value!.getBoundingClientRect();
  return [Math.round((event.clientX - box.left) / box.width * SHEET.width), Math.round((event.clientY - box.top) / box.height * SHEET.height)];
}
function down(event: PointerEvent) {
  if (!event.isPrimary) return;
  canvas.value!.setPointerCapture(event.pointerId);
  current = { color: eraser.value ? SHEET.paper : ink.value, width: eraser.value ? 44 : size.value, points: [point(event)] };
  strokes.value.push(current);
  redraw();
}
function move(event: PointerEvent) {
  if (!current || !event.isPrimary) return;
  current.points.push(point(event));
  redraw();
}
function up() { if (current) { current = null; keep(); } }
function undo() { strokes.value.pop(); redraw(); keep(); }
function clear() { if (strokes.value.length && !('clear' in strokes.value[strokes.value.length - 1])) { strokes.value.push({ clear: true }); redraw(); keep(); } }
onMounted(redraw);
watch(() => props.storeKey, () => { strokes.value = []; redraw(); });
defineExpose({ image: () => canvas.value!.toDataURL('image/png'), empty: () => !strokes.value.length });
</script>

<template>
  <div class="sketch-board">
    <div class="sketch-sheet">
      <canvas ref="canvas" :width="SHEET.width" :height="SHEET.height" aria-label="Tekenvlak" @pointerdown.prevent="down" @pointermove.prevent="move" @pointerup="up" @pointercancel="up" />
    </div>
    <div class="sketch-tools" role="toolbar" aria-label="Tekengereedschap">
      <button v-for="[color, name] in inks" :key="color" type="button" class="ink" :style="{ '--ink': color }" :aria-label="name" :aria-pressed="!eraser && ink === color" @click="ink = color; eraser = false" />
    </div>
    <div class="sketch-tools" role="toolbar" aria-label="Lijndikte en bewerken">
      <button v-for="[width, name] in sizes" :key="width" type="button" :aria-label="'Lijn ' + name" :aria-pressed="!eraser && size === width" @click="size = Number(width); eraser = false"><i :style="{ width: Number(width) / 2 + 4 + 'px', height: Number(width) / 2 + 4 + 'px' }" /></button>
      <button type="button" :aria-pressed="eraser" @click="eraser = true">Gum</button>
      <button type="button" :disabled="!strokes.length" @click="undo">Terug</button>
      <button type="button" :disabled="!strokes.length" @click="clear">Wis</button>
    </div>
  </div>
</template>
