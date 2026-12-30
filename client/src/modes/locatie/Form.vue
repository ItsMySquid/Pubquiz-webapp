<script setup lang="ts">
import { computed, ref, watch, onMounted, onUnmounted } from 'vue';
import { api } from '../../api';
import DropZone from '../../components/DropZone.vue';
import { safeMedia } from '../../themes';
import { areas, createMap, marker, type Point } from './map';
const props = defineProps<{ modelValue: any }>();
const p = computed(() => props.modelValue.payload);
const a = computed(() => props.modelValue.answer);
if (!p.value.media) p.value.media = { type: 'photo', url: '' };
if (!p.value.area) p.value.area = 'nl';
const defaults: Record<string, { full: number; zero: number }> = { nl: { full: 1, zero: 100 }, europa: { full: 10, zero: 1000 }, wereld: { full: 50, zero: 5000 } };
const busy = ref(false), error = ref(''), box = ref<HTMLElement | null>(null);
let map: ReturnType<typeof createMap> | undefined, pin: ReturnType<typeof marker> | undefined, watcher: ResizeObserver;
function place(point: Point) {
  a.value.lat = Math.round(point.lat * 1e5) / 1e5;
  a.value.lng = Math.round((((point.lng + 180) % 360 + 360) % 360 - 180) * 1e5) / 1e5;
}
function draw() {
  if (!map) return;
  pin?.remove();
  if (!Number.isFinite(a.value.lat) || !Number.isFinite(a.value.lng)) return;
  pin = marker({ lat: a.value.lat, lng: a.value.lng }, 'truth', '', true).addTo(map);
  pin.on('dragend', () => place(pin!.getLatLng()));
}
watch(() => [a.value.lat, a.value.lng], draw);
watch(() => p.value.area, area => map?.fitBounds(areas[area].bounds));
onMounted(() => {
  map = createMap(box.value!, p.value.area, true);
  map.on('click', (event: any) => place(event.latlng));
  draw();
  if (Number.isFinite(a.value.lat)) map.setView([a.value.lat, a.value.lng], p.value.area === 'wereld' ? 5 : p.value.area === 'europa' ? 7 : 11);
  watcher = new ResizeObserver(() => map?.invalidateSize());
  watcher.observe(box.value!);
});
onUnmounted(() => { watcher?.disconnect(); map?.remove(); map = undefined; });
async function pick(event: Event) {
  const input = event.target as HTMLInputElement, file = input.files?.[0];
  if (file) await upload(file);
  input.value = '';
}
async function upload(file: File) {
  busy.value = true; error.value = '';
  try { p.value.media = { type: 'photo', url: (await api.admin.upload(file)).url }; }
  catch (err: any) { error.value = err.message; }
  finally { busy.value = false; }
}
function number(target: any, key: string, event: Event) {
  const value = (event.target as HTMLInputElement).value;
  if (value === '') delete target[key]; else target[key] = Number(value);
}
</script>

<template>
  <div class="stack">
    <DropZone accept="image/jpeg,image/png,image/webp" :disabled="busy" @files="upload($event[0])">
      <label class="photo-drop">
        <img v-if="safeMedia(p.media.url)" :src="p.media.url" alt="Locatiefoto" />
        <span v-else>Locatiefoto uploaden, of sleep hem hierheen</span>
        <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Locatiefoto kiezen" :disabled="busy" @change="pick" />
      </label>
    </DropZone>
    <p v-if="busy" role="status">Uploaden…</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <label>Zoekgebied<select v-model="p.area"><option v-for="(area, key) in areas" :key="key" :value="key">{{ area.name }}</option></select></label>
    <div>
      <p><strong>Echte locatie:</strong> tik op de kaart. {{ Number.isFinite(a.lat) ? `Gekozen: ${a.lat}, ${a.lng}` : 'Nog niet gekozen.' }}</p>
      <div ref="box" class="trip-map form" aria-label="Kaart om de echte locatie aan te wijzen"></div>
      <div class="row">
        <label class="grow">Breedtegraad<input type="number" step="any" :value="a.lat" @change="number(a, 'lat', $event)" /></label>
        <label class="grow">Lengtegraad<input type="number" step="any" :value="a.lng" @change="number(a, 'lng', $event)" /></label>
      </div>
    </div>
    <label>Locatienaam voor de onthulling (mag leeg)<input v-model="a.name" maxlength="100" placeholder="Bijvoorbeeld: de Domtoren in Utrecht" /></label>
    <label>Maximale punten<input type="number" min="0" :value="p.points" placeholder="100" @input="number(p, 'points', $event)" /></label>
    <div class="row">
      <label class="grow">Alle punten binnen (km)<input type="number" min="0" step="any" :value="p.fullKm" :placeholder="String(defaults[p.area].full)" @input="number(p, 'fullKm', $event)" /></label>
      <label class="grow">Nul punten vanaf (km)<input type="number" min="0" step="any" :value="p.zeroKm" :placeholder="String(defaults[p.area].zero)" @input="number(p, 'zeroKm', $event)" /></label>
    </div>
  </div>
</template>
