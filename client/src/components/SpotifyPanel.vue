<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { request } from '../api';
import Card from './base/Card.vue';
import Button from './base/Button.vue';
import Field from './base/Field.vue';
import Message from './base/Message.vue';
// sessionId: dan zijn er afspeelknoppen. refresh: verandert bij een nieuwe vraag, zodat fouten zichtbaar worden.
const props = defineProps<{ sessionId?: string; refresh?: unknown }>();
const route = useRoute();
const status = ref<any>(null), clientId = ref(''), error = ref(''), busy = ref(false), copied = ref(false);
const login = computed(() => `${status.value?.login_url || ''}/api/spotify/auth?return=${encodeURIComponent(route.fullPath)}`);
// Het bewaarde apparaat, anders het apparaat dat nu actief is (dat kiest de server ook).
const device = computed(() => (status.value?.devices.find((d: any) => d.id === status.value.device_id) || status.value?.devices.find((d: any) => d.is_active))?.id || '');
async function load() { status.value = await request('GET', '/api/admin/spotify'); }
async function run(fn: () => Promise<unknown>) {
  busy.value = true; error.value = '';
  try { await fn(); } catch (err: any) { error.value = err.message; }
  await load().catch(err => { error.value = err.message; });
  busy.value = false;
}
const saveClient = () => run(async () => { await request('POST', '/api/admin/spotify/config', { client_id: clientId.value }); clientId.value = ''; });
const chooseDevice = (event: Event) => {
  const device = status.value.devices.find((d: any) => d.id === (event.target as HTMLSelectElement).value);
  if (device) run(() => request('POST', '/api/admin/spotify/device', { device_id: device.id, name: device.name }));
};
const play = () => run(() => request('POST', `/api/admin/session/${props.sessionId}/play`, {}));
const pause = () => run(() => request('POST', '/api/admin/spotify/pause', {}));
const disconnect = () => run(() => request('DELETE', '/api/admin/spotify'));
async function copy() { await navigator.clipboard.writeText(status.value.redirect_uri); copied.value = true; }
let timer: ReturnType<typeof setTimeout>;
// Het afspelen gebeurt na het openen van de vraag; even wachten voor we naar de uitkomst vragen.
watch(() => props.refresh, () => { clearTimeout(timer); timer = setTimeout(() => load().catch(() => {}), 1500); });
onMounted(() => run(async () => {}));
onUnmounted(() => clearTimeout(timer));
</script>
<template>
  <Card class="stack" aria-label="Spotify">
    <h2>Muziek via Spotify</h2>
    <Message v-if="error" error>{{ error }}</Message>
    <Message v-else-if="status?.connected && status.error" error>Het laatste nummer speelde niet: {{ status.error }}</Message>

    <template v-if="status && !status.connected">
      <details v-if="!status.configured" open>
        <summary>Eenmalig instellen</summary>
        <ol>
          <li>Open <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener">developer.spotify.com/dashboard</a> en maak een app (Web API).</li>
          <li>Vul als Redirect URI in: <code>{{ status.redirect_uri }}</code> <Button @click="copy">{{ copied ? 'Gekopieerd' : 'Kopiëren' }}</Button></li>
          <li>Zet onder User Management het e-mailadres van iedereen die mag inloggen.</li>
          <li>Plak hieronder de Client ID van je app.</li>
        </ol>
        <form class="create" @submit.prevent="saveClient"><Field v-model="clientId" label="Spotify Client ID" autocomplete="off" /><Button primary type="submit" :disabled="busy || !clientId.trim()">Opslaan</Button></form>
      </details>
      <template v-else>
        <p v-if="status.login_url">Spotify staat inloggen via dit adres niet toe. De knop opent de app op <code>{{ status.login_url }}</code>; log daar eerst in de app in. Dit werkt alleen op de computer waarop de app draait.</p>
        <p v-else>Log in met je eigen Spotify-account. Premium is nodig.</p>
        <div class="row"><a class="button spotify-login" :href="status.login_url ? status.login_url + route.fullPath : login">Inloggen met Spotify</a><Button :disabled="busy" @click="run(() => request('POST', '/api/admin/spotify/config', { client_id: '' }))">Andere Client ID</Button></div>
      </template>
    </template>

    <template v-else-if="status?.connected">
      <p>Ingelogd. Muziek start vanzelf bij elke muziekvraag.</p>
      <label>Afspelen op
        <select :value="device" :disabled="busy" @change="chooseDevice">
          <option value="" disabled>{{ status.devices.length ? 'Kies een apparaat' : 'Open Spotify op je computer of telefoon' }}</option>
          <option v-for="device in status.devices" :key="device.id" :value="device.id">{{ device.name }}</option>
        </select>
      </label>
      <div class="row">
        <Button v-if="sessionId" primary :disabled="busy" @click="play">Speel nummer</Button>
        <Button v-if="sessionId" :disabled="busy" @click="pause">Pauzeer</Button>
        <Button :disabled="busy" @click="run(async () => {})">Apparaten verversen</Button>
        <Button :disabled="busy" @click="disconnect">Uitloggen bij Spotify</Button>
      </div>
    </template>
  </Card>
</template>
