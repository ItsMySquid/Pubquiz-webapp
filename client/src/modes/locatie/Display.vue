<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue';
import { safeMedia } from '../../themes';
import { createMap, marker, line, L, kmLabel } from './map';
const props = defineProps<{ question: any; revealed: boolean; state: any; players?: any[]; answers?: number }>();
const p = computed(() => props.question?.payload || {});
const truth = computed(() => props.question?.answer);
const guesses = computed<any[]>(() => props.state?.locatie?.guesses || []);
const box = ref<HTMLElement | null>(null);
// Eerst de echte plek, even later pas de voorspellingen.
const shown = ref(false);
let map: ReturnType<typeof createMap> | undefined, layer: any, timer: ReturnType<typeof setTimeout>;
function fit(points: any[]) {
  if (points.length > 1) map!.fitBounds(L.latLngBounds(points.map(x => [x.lat, x.lng])), { padding: [70, 70], maxZoom: 13, animate: false });
  else map!.setView([points[0].lat, points[0].lng], 9, { animate: false });
}
function draw() {
  if (!map || !truth.value) return;
  layer.clearLayers();
  if (shown.value) for (const guess of guesses.value) {
    line(guess, truth.value).addTo(layer);
    marker(guess, 'guess', guess.name).addTo(layer);
  }
  marker(truth.value, 'truth', truth.value.name || '').addTo(layer);
  fit(shown.value ? [truth.value, ...guesses.value] : [truth.value]);
}
function close() { clearTimeout(timer); map?.remove(); map = undefined; shown.value = false; }
watch(() => props.revealed && !!truth.value, async on => {
  close();
  if (!on) return;
  await nextTick();
  map = createMap(box.value!, p.value.area, false);
  layer = L.layerGroup().addTo(map);
  draw();
  timer = setTimeout(() => { shown.value = true; draw(); }, 1800);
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
        <ol v-if="shown && guesses.length">
          <li v-for="guess in guesses.slice(0, 8)" :key="guess.player_id"><span>{{ guess.name }}</span><small>{{ kmLabel(guess.km) }}</small><strong>+{{ guess.points }}</strong></li>
        </ol>
        <p v-else-if="shown">Niemand heeft een pin gezet.</p>
        <p v-if="shown && guesses.length > 8">En nog {{ guesses.length - 8 }} verder weg.</p>
      </aside>
    </div>
  </div>
</template>
