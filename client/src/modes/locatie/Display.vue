<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue';
import { safeMedia } from '../../themes';
import { createMap, marker, line, L, kmLabel } from './map';
const props = defineProps<{ question: any; revealed: boolean; state: any; players?: any[]; answers?: number }>();
const p = computed(() => props.question?.payload || {});
const truth = computed(() => props.question?.answer);
const guesses = computed<any[]>(() => props.state?.locatie?.guesses || []);
const box = ref<HTMLElement | null>(null);
// Eerst valt de echte plek, daarna de pins een voor een van ver naar dichtbij; de lijst vult mee.
const colors = ['#e6194b', '#f58231', '#d4a000', '#3cb44b', '#0fa3b1', '#4363d8', '#911eb4', '#c2187a', '#8d5524', '#4b5563'];
const color = (i: number) => colors[i % colors.length];
// De dichtstbijzijnde staat vooraan en komt dus als laatste op de kaart.
const wait = (i: number) => (1.2 + (guesses.value.length - 1 - i) * Math.min(0.35, 3.5 / guesses.value.length)).toFixed(2) + 's';
let map: ReturnType<typeof createMap> | undefined, layer: any;
function fit(points: any[]) {
  if (points.length > 1) map!.fitBounds(L.latLngBounds(points.map(x => [x.lat, x.lng])), { padding: [70, 70], maxZoom: 13, animate: false });
  else map!.setView([points[0].lat, points[0].lng], 9, { animate: false });
}
function draw() {
  if (!map || !truth.value) return;
  layer.clearLayers();
  // Meteen op alle punten inzoomen: de kaart verspringt dan niet meer halverwege.
  fit([truth.value, ...guesses.value]);
  marker(truth.value, 'truth', truth.value.name || '').addTo(layer);
  guesses.value.forEach((guess, i) => {
    const path = line(guess, truth.value, color(i)).addTo(layer).getElement() as SVGElement | undefined;
    path?.classList.add('trip-line');
    path?.style.setProperty('--wait', wait(i));
    const pin = marker(guess, 'guess').addTo(layer).getElement()?.firstElementChild as HTMLElement | undefined;
    pin?.style.setProperty('--wait', wait(i));
    if (pin) pin.style.background = color(i);
  });
}
function close() { map?.remove(); map = undefined; }
watch(() => props.revealed && !!truth.value, async on => {
  close();
  if (!on) return;
  await nextTick();
  map = createMap(box.value!, p.value.area, false);
  layer = L.layerGroup().addTo(map);
  draw();
}, { immediate: true });
// De stand ververst elke paar tellen; alleen opnieuw tekenen als er echt iets verandert.
watch(() => JSON.stringify([truth.value, guesses.value]), draw);
onUnmounted(close);
</script>

<template>
  <div v-if="question" class="trip-screen">
    <template v-if="!revealed">
      <figure class="trip-photo"><img v-if="safeMedia(p.media?.url)" :src="p.media.url" alt="Waar is dit?" /></figure>
      <p class="trip-ticket" role="status"><strong>Waar zijn we?</strong> {{ answers || 0 }} van {{ players?.length || 0 }} pins gezet</p>
    </template>
    <div v-else class="trip-result">
      <div ref="box" class="trip-map"></div>
      <aside class="trip-board">
        <h2>{{ truth?.name || 'Hier waren we' }}</h2>
        <ol v-if="guesses.length">
          <li v-for="(guess, i) in guesses.slice(0, 8)" :key="i" :style="{ '--wait': wait(i) }"><span>{{ i + 1 }}.</span><i :style="{ background: color(i) }" aria-hidden="true" /><small>{{ kmLabel(guess.km) }}</small><strong>+{{ guess.points }}</strong></li>
        </ol>
        <p v-else>Niemand heeft een pin gezet.</p>
        <p v-if="guesses.length > 8">En nog {{ guesses.length - 8 }} verder weg.</p>
      </aside>
    </div>
  </div>
</template>
