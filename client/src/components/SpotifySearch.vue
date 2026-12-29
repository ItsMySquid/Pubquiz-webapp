<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { request } from '../api';
import SpotifyPanel from './SpotifyPanel.vue';
import Button from './base/Button.vue';
import Field from './base/Field.vue';
import Message from './base/Message.vue';
const emit = defineEmits<{ pick: [track: { url: string; title: string; artist: string; year: number | null; album: string; image: string }] }>();
const connected = ref<boolean | null>(null), query = ref(''), results = ref<any[] | null>(null), error = ref(''), busy = ref(false);
async function search() {
  if (!query.value.trim() || busy.value) return;
  busy.value = true; error.value = '';
  try { results.value = await request('GET', '/api/admin/spotify/search?q=' + encodeURIComponent(query.value)); }
  catch (err: any) { error.value = err.message; }
  finally { busy.value = false; }
}
function pick(track: any) { emit('pick', track); results.value = null; query.value = ''; }
onMounted(async () => { try { connected.value = !!(await request('GET', '/api/admin/spotify')).connected; } catch { connected.value = null; } });
</script>
<template>
  <div v-if="connected" class="stack">
    <form class="create" @submit.prevent="search"><Field v-model="query" label="Zoek een nummer in Spotify" placeholder="titel of artiest" autocomplete="off" /><Button type="submit" :disabled="busy || !query.trim()">Zoeken</Button></form>
    <Message v-if="error" error>{{ error }}</Message>
    <p v-if="results && !results.length">Niets gevonden.</p>
    <ul v-if="results?.length" class="tracks">
      <li v-for="track in results" :key="track.url"><button type="button" @click="pick(track)"><img v-if="track.image" :src="track.image" alt="" /><span><strong>{{ track.title }}</strong>{{ track.artist }}<template v-if="track.year">, {{ track.year }}</template></span></button></li>
    </ul>
    <small>Controleer het jaartal: bij verzamelalbums en remasters klopt het vaak niet.</small>
  </div>
  <SpotifyPanel v-else-if="connected === false" />
</template>
