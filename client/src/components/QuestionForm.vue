<script setup lang="ts">
import { reactive, watch } from 'vue';
import MediaInput from './MediaInput.vue';
import SpotifySearch from './SpotifySearch.vue';
import MomentsEditor from '../modes/moments/Editor.vue';

const props = defineProps<{ type: string; modelValue: { payload: any; answer: any }; players?: any[]; people?: string[] }>();
const emit = defineEmits<{ save: [{ payload: any; answer: any }]; change: [{ payload: any; answer: any }]; delete: [] }>();
const p = reactive<any>({}); const a = reactive<any>({});
let loaded = false;
watch(() => props.modelValue, v => {
  Object.keys(p).forEach(k => delete p[k]); Object.keys(a).forEach(k => delete a[k]);
  Object.assign(p, JSON.parse(JSON.stringify(v.payload || {})));
  Object.assign(a, JSON.parse(JSON.stringify(v.answer || {})));
  if (props.type === 'general' && p.kind === undefined) p.kind = 'mc';
  if (props.type === 'moments' && !p.nominees) p.nominees = [null, null].map(() => ({ title: '', description: '', persons: '', image: '' }));
  if (props.type === 'top10') { if (!p.count) p.count = 10; if (!a.items) a.items = Array.from({ length: p.count }, (_, i) => ({ text: '', rank: i + 1, aliases: '' })); }
  if (props.type === 'funda') { if (!p.images) p.images = []; if (!p.options && !p.free) p.options = ['', '', '', '']; }
  loaded = true;
}, { immediate: true, deep: true });

watch([p, a], () => {
  const value = JSON.parse(JSON.stringify({ payload: p, answer: a }));
  if (loaded && JSON.stringify(value) !== JSON.stringify({ payload: props.modelValue.payload, answer: props.modelValue.answer })) emit('change', value);
}, { deep: true });

function pickTrack(track: any) {
  Object.assign(a, { title: track.title, artist: track.artist, year: track.year || a.year, album: track.album || '', image: track.image || a.image, spotifyUrl: track.url });
}
// Bij zelf invullen verdwijnen de vier prijzen; de juiste prijs en de punten blijven hetzelfde bedoeld.
function setFunda(event: Event) {
  if ((event.target as HTMLSelectElement).value === 'free') { p.free = true; delete p.options; delete a.choice; }
  else { delete p.free; p.options = ['', '', '', '']; delete a.price; }
}
const aliasesStr = (arr?: string[]) => (arr || []).join(', ');
</script>

<template>
  <div v-if="loaded" class="space-y-3">
    <!-- GENERAL -->
    <template v-if="type === 'general'">
      <div class="flex gap-2">
        <select v-model="p.kind" class="px-3 py-2 rounded-lg bg-panel2 border border-white/10">
          <option value="mc">4 opties (standaard)</option><option value="open">Open vraag</option>
        </select>
        <input v-model.number="p.points" type="number" placeholder="Punten" class="w-24 px-3 py-2 rounded-lg bg-panel2 border border-white/10" title="Punten" />
      </div>
      <input v-model="p.text" placeholder="Vraagtekst" class="w-full px-3 py-2 rounded-lg bg-panel2 border border-white/10" />
      <MediaInput v-model="p.image" />
      <template v-if="p.kind === 'mc'">
        <p class="text-xs text-white/40">Vul de 4 antwoordopties in en klik op de letter van het juiste antwoord:</p>
        <div v-for="i in 4" :key="i" class="flex gap-2 items-center">
          <button type="button" @click="a.choice = i - 1" title="Markeer als correct antwoord"
            :class="['w-10 h-10 shrink-0 rounded-lg font-black text-lg transition',
              a.choice === i - 1 ? 'bg-green-500 text-ink ring-2 ring-green-300' : 'bg-panel2 border border-white/10 text-neon hover:border-green-400']">
            {{ 'ABCD'[i - 1] }}
          </button>
          <input v-model="(p.options ||= ['', '', '', ''])[i - 1]" :placeholder="'Antwoord ' + 'ABCD'[i - 1]"
            :class="['flex-1 px-3 py-2 rounded-lg border bg-panel2',
              a.choice === i - 1 ? 'border-green-500/60' : 'border-white/10']" />
        </div>
        <p class="text-xs" :class="a.choice !== undefined ? 'text-green-400' : 'text-pink'">
          {{ a.choice !== undefined ? '✓ Correct antwoord: ' + 'ABCD'[a.choice] : '⚠ Nog geen correct antwoord aangeklikt' }}
        </p>
      </template>
      <template v-else>
        <input v-model="a.text" placeholder="Correct antwoord" class="w-full px-3 py-2 rounded-lg bg-panel2 border border-green-500/30" />
        <input :value="aliasesStr(a.aliases)" @input="a.aliases = ($event.target as HTMLInputElement).value.split(',').map(s => s.trim()).filter(Boolean)"
          placeholder="Alternatieve schrijfwijzen (komma's)" class="w-full px-3 py-2 rounded-lg bg-panel2 border border-white/10" />
      </template>
    </template>

    <!-- FUNDA -->
    <template v-else-if="type === 'funda'">
      <input v-model="p.title" placeholder="Woning omschrijving" class="w-full px-3 py-2 rounded-lg bg-panel2 border border-white/10" />
      <input v-model="p.fundaUrl" placeholder="Funda-link" class="w-full px-3 py-2 rounded-lg bg-panel2 border border-white/10" />
      <div class="flex gap-3 flex-wrap">
        <input v-model="p.location" placeholder="Locatie" class="px-3 py-2 rounded-lg bg-panel2 border border-white/10" />
        <input v-model="p.area" placeholder="m²" class="w-20 px-3 py-2 rounded-lg bg-panel2 border border-white/10" />
        <input v-model="p.buildYear" placeholder="Bouwjaar" class="w-28 px-3 py-2 rounded-lg bg-panel2 border border-white/10" />
      </div>
      <MediaInput :multiple="true" @add="(p.images ||= []).push($event)" />
      <div class="flex gap-2 flex-wrap">
        <div v-for="(im, i) in p.images" :key="i" class="relative">
          <img :src="im" class="h-20 rounded-lg object-cover" />
          <button @click="p.images.splice(i, 1)" class="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-pink text-ink text-xs font-bold">×</button>
        </div>
      </div>
      <label>Aantal kamers (optioneel)<input v-model="p.rooms" inputmode="numeric" /></label>
      <label>Perceel in m² (optioneel)<input v-model="p.plot" inputmode="numeric" /></label>
      <label>Aantal slaapkamers (optioneel)<input v-model="p.bedrooms" inputmode="numeric" /></label>
      <label>Energielabel (optioneel)<input v-model="p.energy" /></label>
      <label>Hoe taxeren de deelnemers?<select :value="p.free ? 'free' : 'choice'" @change="setFunda"><option value="choice">Kiezen uit vier prijzen</option><option value="free">Zelf een bedrag invullen</option></select></label>
      <label v-if="p.free">Juiste vraagprijs in euro's<input v-model.number="a.price" type="number" min="1" /></label>
      <p v-if="!p.free" class="text-xs text-white/40">Vul 4 prijsopties in en klik op de letter van de juiste vraagprijs:</p>
      <div v-for="i in p.free ? 0 : 4" :key="i" class="flex gap-2 items-center">
        <button type="button" @click="a.choice = i - 1; a.price = +p.options[i - 1]"
          :class="['w-10 h-10 shrink-0 rounded-lg font-black text-lg transition',
            a.choice === i - 1 ? 'bg-green-500 text-ink ring-2 ring-green-300' : 'bg-panel2 border border-white/10 text-neon hover:border-green-400']">
          {{ 'ABCD'[i - 1] }}
        </button>
        <span class="text-neon font-bold">€</span>
        <input v-model="p.options[i - 1]" type="number" placeholder="Prijsoptie" @input="a.choice === i - 1 && (a.price = +p.options[i - 1])"
          :class="['flex-1 px-3 py-2 rounded-lg border bg-panel2', a.choice === i - 1 ? 'border-green-500/60' : 'border-white/10']" />
      </div>
      <p v-if="!p.free" class="text-xs" :class="a.choice !== undefined ? 'text-green-400' : 'text-pink'">
        {{ a.choice !== undefined ? '✓ Juiste prijs: €' + Number(a.price || p.options[a.choice] || 0).toLocaleString('nl-NL') : '⚠ Klik op de letter van de juiste prijs' }}
      </p>
    </template>

    <!-- HITSTER -->
    <template v-else-if="type === 'hitster'">
      <p class="text-white/50 text-sm">Coöperatief: één gedeelde tijdlijn, samen naar 10 kaarten. Vink "startkaart" aan voor nummers die al op tafel liggen (advies: 2).</p>
      <SpotifySearch @pick="pickTrack" />
      <label>Weetje om voor te lezen (alleen de host ziet dit)<textarea v-model="a.fact" rows="3" /></label>
      <label class="row flex items-center gap-2 text-sm">
        <input type="checkbox" v-model="p.starter" class="accent-yellow-400 w-4 h-4" />
        🃏 Startkaart — ligt al op de tijdlijn, wordt niet gespeeld
      </label>
      <input v-model="a.title" placeholder="Titel (verborgen tot reveal)" class="w-full px-3 py-2 rounded-lg bg-panel2 border border-green-500/30" />
      <div class="flex gap-2">
        <input v-model="a.artist" placeholder="Artiest" class="flex-1 px-3 py-2 rounded-lg bg-panel2 border border-green-500/30" />
        <input v-model.number="a.year" type="number" placeholder="Jaar" style="width: 7rem; flex: none" class="w-28 px-3 py-2 rounded-lg bg-panel2 border border-green-500/30" />
      </div>
      <input v-model="a.spotifyUrl" placeholder="Spotify-link (wordt ingevuld bij zoeken)" aria-label="Spotify-link" class="w-full px-3 py-2 rounded-lg bg-panel2 border border-white/10" />
      <MediaInput v-model="a.image" />
    </template>

    <!-- QUOTES -->
    <template v-else-if="type === 'quotes'">
      <textarea v-model="p.quote" rows="2" placeholder="De quote / het bericht" class="w-full px-3 py-2 rounded-lg bg-panel2 border border-white/10" />
      <div class="flex gap-2">
        <input v-model="p.date" placeholder="Datum (optioneel)" class="px-3 py-2 rounded-lg bg-panel2 border border-white/10" />
        <input v-model.number="p.points" type="number" placeholder="Punten" class="w-24 px-3 py-2 rounded-lg bg-panel2 border border-white/10" />
      </div>
      <MediaInput v-model="p.image" />
      <label class="row"><input type="checkbox" v-model="p.free" /> Deelnemers typen de naam zelf (vul de juiste afzender hieronder in)</label>
      <label v-if="p.free">Juiste afzender<input v-model="a.sender" /></label>
      <p v-if="!p.free" class="text-xs text-white/40">Vul per vraag 4 namen in en klik op de letter van de juiste afzender:</p>
      <datalist :id="'people-' + (modelValue.payload._qid || 'q')"><option v-for="n in people || []" :key="n" :value="n" /></datalist>
      <div v-for="i in p.free ? 0 : 4" :key="i" class="flex gap-2 items-center">
        <button type="button" @click="a.sender = (p.options ||= ['', '', '', ''])[i - 1]"
          :class="['w-10 h-10 shrink-0 rounded-lg font-black text-lg transition',
            a.sender && a.sender === p.options?.[i - 1] ? 'bg-green-500 text-ink ring-2 ring-green-300' : 'bg-panel2 border border-white/10 text-neon hover:border-green-400']">
          {{ 'ABCD'[i - 1] }}
        </button>
        <input v-model="(p.options ||= ['', '', '', ''])[i - 1]" :list="'people-' + (modelValue.payload._qid || 'q')"
          :placeholder="'Naam ' + 'ABCD'[i - 1]"
          :class="['flex-1 px-3 py-2 rounded-lg border bg-panel2', a.sender === p.options[i - 1] && p.options[i - 1] ? 'border-green-500/60' : 'border-white/10']" />
      </div>
      <p class="text-xs" :class="a.sender ? 'text-green-400' : 'text-pink'">
        {{ a.sender ? '✓ Juiste afzender: ' + a.sender : '⚠ Klik op de letter van de juiste afzender' }}
      </p>
    </template>

    <!-- MOMENTS -->
    <MomentsEditor v-else-if="type === 'moments'" :payload="p" />

    <!-- TOP10 -->
    <template v-else-if="type === 'top10'">
      <input v-model="p.category" placeholder="Categorie" class="w-full px-3 py-2 rounded-lg bg-panel2 border border-white/10" />
      <input v-model="p.title" placeholder="Titel / omschrijving" class="w-full px-3 py-2 rounded-lg bg-panel2 border border-white/10" />
      <div class="space-y-1">
        <div class="flex gap-2 text-sm font-bold" aria-hidden="true"><span class="w-6"></span><span class="flex-1">Antwoord</span><span class="top10-alias">Ook goed (met komma's)</span></div>
        <div v-for="it in a.items" :key="it.rank" class="flex gap-2 items-center">
          <span class="w-6 text-neon font-bold">{{ it.rank }}</span>
          <input v-model="it.text" :aria-label="'Antwoord op plek ' + it.rank" placeholder="Antwoord" class="flex-1 px-3 py-2 rounded-lg bg-panel2 border border-white/10" />
          <input :value="aliasesStr(it.aliases)" @input="it.aliases = ($event.target as HTMLInputElement).value.split(',').map(s => s.trim()).filter(Boolean)"
            :aria-label="'Ook goed voor plek ' + it.rank" placeholder="aliassen" class="w-40 px-3 py-2 rounded-lg bg-panel2 border border-white/10 text-sm" />
        </div>
      </div>
    </template>

    <div class="flex gap-2 pt-2">
      <button @click="emit('save', { payload: p, answer: a })" class="px-5 py-2 rounded-lg bg-neon text-ink font-bold">Opslaan</button>
      <button @click="emit('delete')" class="px-4 py-2 rounded-lg bg-pink/20 text-pink">Verwijder</button>
    </div>
  </div>
</template>
