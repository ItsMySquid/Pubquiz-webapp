<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { request } from '../api';
import Card from './base/Card.vue';
import Button from './base/Button.vue';
import Field from './base/Field.vue';
import Message from './base/Message.vue';
defineProps<{ quizId: number }>();
const status = ref<any>(null), clientId = ref(''), error = ref('');
async function load() { status.value = await request('GET', '/api/admin/spotify'); }
async function run(action: string, body: any) {
  try { await request('POST', '/api/admin/spotify/' + action, body); await load(); }
  catch (err: any) { error.value = err.message; }
}
onMounted(() => load().catch(err => { error.value = err.message; }));
</script>
<template><Card class="stack"><h2>Spotify (alleen makers)</h2><Message v-if="error" error>{{ error }}</Message><p>{{ status?.connected ? 'Verbonden' : 'Niet verbonden' }}</p><Field v-model="clientId" label="Spotify Client ID" /><Button :disabled="!clientId.trim()" @click="run('config', { client_id: clientId })">Client ID opslaan</Button><a v-if="status?.configured" :href="'/api/spotify/auth?quiz=' + quizId">Spotify verbinden</a><div class="row"><Button v-for="device in status?.devices || []" :key="device.id" @click="run('device', { device_id: device.id, name: device.name })">Gebruik {{ device.name }}</Button><Button v-if="status?.connected" @click="run('pause', {})">Pauzeren</Button></div></Card></template>
