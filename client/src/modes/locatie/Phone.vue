<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { createMap, marker, line, L, kmLabel, type Point } from './map';
const props = defineProps<{ state: any; question: any; locked: boolean; myAnswer?: any; meId?: number; onSubmit: (p: any) => void }>();
const p = computed(() => props.question?.payload || {});
const revealed = computed(() => props.state.phase !== 'question');
const mine = computed<Point | null>(() => props.myAnswer?.payload || null);
const truth = computed(() => revealed.value ? props.question.answer : null);
const result = computed(() => props.state.locatie?.guesses?.find((g: any) => g.player_id === props.meId));
// Een nog niet vastgezette pin overleeft ook een herlaadde pagina of weggevallen verbinding.
const key = 'pin-' + props.state.code + '-' + props.question.id;
const pick = ref<Point | null>(JSON.parse(sessionStorage.getItem(key) || 'null'));
const pinned = computed(() => mine.value || pick.value);
const fixed = () => revealed.value || props.locked || !!mine.value;
const box = ref<HTMLElement | null>(null);
let map: ReturnType<typeof createMap>, layer: any, watcher: ResizeObserver;
// Bij de uitslag horen beide pins in beeld, ook als de kaart van formaat verandert.
function fit() {
  if (!truth.value) return;
  if (pinned.value) map.fitBounds(L.latLngBounds([[pinned.value.lat, pinned.value.lng], [truth.value.lat, truth.value.lng]]), { padding: [50, 50], maxZoom: 13, animate: false });
  else map.setView([truth.value.lat, truth.value.lng], 8, { animate: false });
}
function resize() { map.invalidateSize(); fit(); }
function choose(point: Point) {
  if (fixed()) return;
  pick.value = { lat: point.lat, lng: ((point.lng + 180) % 360 + 360) % 360 - 180 };
  sessionStorage.setItem(key, JSON.stringify(pick.value));
}
function draw() {
  if (!map) return;
  layer.clearLayers();
  if (pinned.value) {
    const pin = marker(pinned.value, 'mine', '', !fixed()).addTo(layer);
    pin.on('dragend', () => choose(pin.getLatLng()));
  }
  if (!truth.value) return;
  marker(truth.value, 'truth', truth.value.name || '').addTo(layer);
  if (pinned.value) line(pinned.value, truth.value).addTo(layer);
}
onMounted(() => {
  map = createMap(box.value!, p.value.area, true);
  layer = L.layerGroup().addTo(map);
  map.on('click', (event: any) => choose(event.latlng));
  watcher = new ResizeObserver(resize);
  watcher.observe(box.value!);
  draw();
});
onUnmounted(() => { watcher.disconnect(); map.remove(); });
// De stand ververst vaak; alleen bij een nieuwe uitslag opnieuw inzoomen, zodat je zelf kunt rondkijken.
watch(() => JSON.stringify([pinned.value, truth.value, fixed()]), draw);
watch(() => JSON.stringify(truth.value), fit, { flush: 'post' });
function send() { if (pick.value) props.onSubmit({ lat: pick.value.lat, lng: pick.value.lng }); }
</script>

<template>
  <div v-if="question" class="pub-phone trip-phone">
    <div ref="box" class="trip-map phone" aria-label="Kaart: tik om je pin te zetten"></div>
    <div class="pub-bar">
      <template v-if="revealed">
        <p v-if="result" class="pub-result" :class="result.points > 0 ? 'good' : 'bad'" role="status">{{ kmLabel(result.km) }} ernaast, +{{ result.points }} punten</p>
        <p v-else class="pub-result" role="status">Geen pin gezet</p>
      </template>
      <p v-else-if="mine" class="pub-wait" role="status">Je locatie staat vast.</p>
      <p v-else-if="locked" class="pub-wait" role="status">De inzendingen zijn gesloten.</p>
      <button v-else type="button" class="pub-action" :disabled="!pick" @click="send">Zet mijn locatie vast</button>
    </div>
  </div>
</template>
