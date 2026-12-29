<script setup lang="ts">
import { ref, watch, onMounted, onBeforeUnmount } from 'vue';
const props = defineProps<{ question: any; players: any[]; locked: boolean; submitted: boolean; onSubmit: (p: any) => void }>();
const q = () => props.question?.payload || {};

const canvas = ref<HTMLCanvasElement>();
const color = ref('#ffffff');
const size = ref(6);
const drawing = ref(false);
const colors = ['#ffffff', '#f43f5e', '#f59e0b', '#22c55e', '#38bdf8', '#a78bfa', '#f472b6', '#000000'];
let ctx: CanvasRenderingContext2D | null = null;
let last: [number, number] | null = null;

function pos(e: PointerEvent): [number, number] {
  const r = canvas.value!.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
}
function down(e: PointerEvent) { drawing.value = true; last = pos(e); canvas.value?.setPointerCapture(e.pointerId); }
function move(e: PointerEvent) {
  if (!drawing.value || !ctx || !last) return;
  const [x, y] = pos(e);
  ctx.strokeStyle = color.value; ctx.lineWidth = size.value; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(last[0], last[1]); ctx.lineTo(x, y); ctx.stroke();
  last = [x, y];
}
function up() { drawing.value = false; last = null; }
function clear() { ctx?.clearRect(0, 0, canvas.value!.width, canvas.value!.height); }
function submit() {
  if (!canvas.value) return;
  // schaal af indien groot, als png dataURL
  const c = document.createElement('canvas');
  const w = Math.min(720, canvas.value.width);
  const h = Math.round(canvas.value.height * (w / canvas.value.width));
  c.width = w; c.height = h;
  const cctx = c.getContext('2d')!;
  cctx.fillStyle = '#0b0f1a'; cctx.fillRect(0, 0, w, h);
  cctx.drawImage(canvas.value, 0, 0, w, h);
  props.onSubmit({ image: c.toDataURL('image/png') });
}
onMounted(() => {
  const c = canvas.value!;
  ctx = c.getContext('2d');
});
watch(() => props.question?.id, () => clear());
onBeforeUnmount(() => ctx = null);
</script>

<template>
  <div v-if="question">
    <p class="text-lg font-bold mb-3">✏️ {{ q().text }}</p>
    <img v-if="q().image" :src="q().image" class="w-full rounded-xl mb-3 max-h-36 object-cover blur-sm opacity-80" />
    <div v-if="!submitted">
      <div class="flex gap-2 mb-2 flex-wrap">
        <button v-for="c in colors" :key="c" @click="color = c"
          :class="['w-8 h-8 rounded-full border-2', color === c ? 'border-neon scale-110' : 'border-white/20']"
          :style="{ background: c }" />
        <button @click="color = 'erase'; size = 24" :class="['px-3 rounded-lg border text-sm', color === 'erase' ? 'border-neon' : 'border-white/20']" hidden />
      </div>
      <div class="flex gap-2 mb-2 items-center text-sm text-white/60">
        <span>Dikte</span>
        <input type="range" min="2" max="20" v-model.number="size" class="flex-1" />
        <button @click="color = '#0b0f1a'; size = 30" class="px-3 py-1 rounded-lg bg-panel2 border border-white/10">🧽 gum</button>
        <button @click="clear" class="px-3 py-1 rounded-lg bg-panel2 border border-white/10">🗑 wis</button>
      </div>
      <canvas ref="canvas" width="360" height="420"
        class="w-full rounded-xl bg-[#0b0f1a] border border-white/15 touch-none cursor-crosshair"
        @pointerdown="down" @pointermove="move" @pointerup="up" @pointerleave="up" />
      <button @click="submit" :disabled="locked"
        class="mt-3 w-full py-3 rounded-xl bg-neon text-ink font-bold disabled:opacity-40">Verstuur tekening</button>
    </div>
    <div v-else class="p-4 rounded-xl bg-panel2 border border-cyan/30">
      <p class="text-cyan text-sm font-semibold">✓ Tekening verzonden — wacht op de rest</p>
      <img :src="(question && (question as any).my_answer?.payload?.image) || ''" class="mt-2 rounded-lg w-full" v-if="false" />
    </div>
  </div>
</template>
