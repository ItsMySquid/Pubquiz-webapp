<script setup lang="ts">
import { computed, ref, watch, onUnmounted } from 'vue';
const props = defineProps<{ state: any }>();
const elapsed = ref(0);
let receivedAt = performance.now();
watch(() => props.state?.server_time, () => { receivedAt = performance.now(); elapsed.value = 0; }, { immediate: true });
const timer = setInterval(() => { elapsed.value = performance.now() - receivedAt; }, 100);
onUnmounted(() => clearInterval(timer));
const left = computed(() => Math.max(0, (props.state?.question_deadline || 0) - (props.state?.server_time || 0) - elapsed.value));
// Alleen Hitster krijgt de equalizerbalk met het draaiende plaatje; elders is het een gewone balk.
const vinyl = computed(() => props.state?.round?.type === 'hitster');
const remaining = computed(() => Math.ceil(left.value / 1000));
// Zonder starttijd (voorbeeld in de bouwer) begint de balk gewoon vol.
const total = computed(() => (props.state?.question_deadline || 0) - (props.state?.question_ts || props.state?.server_time || 0));
const part = computed(() => total.value > 0 ? Math.min(1, left.value / total.value) : 0);
</script>
<template>
  <span v-if="state?.phase === 'question' && state.question_deadline" :class="['timebar', { low: remaining <= 5, vinyl }]" role="timer" :aria-label="remaining + ' seconden resterend'" :style="{ '--left': part * 100 + '%' }">
    <span class="timebar-fill"></span><span v-if="vinyl" class="timebar-head" aria-hidden="true"></span>
    <span class="sr-only">{{ remaining }} s</span>
  </span>
</template>
<style>
.timebar { position: relative; display: block; height: 10px; min-width: 6rem; border-radius: 99px; background: color-mix(in srgb, var(--quiz-text) 16%, transparent); box-shadow: inset 0 1px 3px #0006; }
.timebar-fill { position: absolute; inset: 0 auto 0 0; width: var(--left); border-radius: inherit; background: var(--brand, #fc4a17); }
.timebar.low .timebar-fill { background: #e11d48; }
.timebar.vinyl { height: 14px; }
/* strepen als de uitslag van een equalizer */
.timebar.vinyl .timebar-fill { background: repeating-linear-gradient(90deg, transparent 0 7px, #0000002e 7px 9px), linear-gradient(90deg, #ffc15a, #fc4a17); box-shadow: 0 0 12px #fc4a1799; }
.timebar-head { position: absolute; top: 50%; left: var(--left); width: 26px; height: 26px; margin: -13px 0 0 -13px; border-radius: 50%; background: radial-gradient(circle, #fc4a17 0 28%, transparent 30%), conic-gradient(#0000 0 12%, #fff6 18%, #0000 26% 62%, #fff4 68%, #0000 76%), repeating-radial-gradient(circle, #141110 0 1px, #34302d 2px, #141110 3px); box-shadow: 0 2px 8px #000a; }
.timebar.vinyl.low .timebar-fill { background: #e11d48; box-shadow: 0 0 16px #e11d48; }
.slide-canvas .timebar-head, .timebar-head { animation: timebar-spin 2s linear infinite !important; }
.slide-canvas .timebar.vinyl.low { animation: timebar-pulse .5s ease-in-out infinite alternate !important; }
.timebar.vinyl.low { animation: timebar-pulse .5s ease-in-out infinite alternate; }
@keyframes timebar-spin { to { transform: rotate(1turn); } }
@keyframes timebar-pulse { to { transform: scaleY(1.45); } }
@media (prefers-reduced-motion: reduce) { .slide-canvas .timebar-head, .timebar-head, .slide-canvas .timebar.vinyl.low, .timebar.vinyl.low { animation: none !important; } }
</style>
