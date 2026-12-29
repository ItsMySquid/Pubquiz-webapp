<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { request } from '../api';
import Card from '../components/base/Card.vue';
import Message from '../components/base/Message.vue';
const modes = ref<any[]>([]), error = ref('');
onMounted(async () => { try { modes.value = (await request('GET', '/api/modes')).filter((mode: any) => mode.status !== 'uit'); } catch (err: any) { error.value = err.message; } });
</script>
<template>
  <main class="page stack"><div class="page-head"><div><h1>Spelmodi</h1><p>Een ronde gebruikt één spelmodus. Vul de vragen met je eigen inhoud.</p></div></div><Message v-if="error" error>{{ error }}</Message>
    <div class="cards"><Card v-for="mode in modes" :key="mode.id" class="stack"><h2>{{ mode.name }}</h2><p>{{ mode.description }}</p><strong class="badge" :class="{ on: mode.status === 'beschikbaar', test: mode.status === 'test' && mode.canAdd }">{{ mode.status === 'beschikbaar' ? 'Beschikbaar' : mode.canAdd ? 'Testversie voor makers' : 'Binnenkort' }}</strong><ul><li v-for="rule in mode.rules" :key="rule">{{ rule }}</li></ul><p>{{ mode.timerAllowed ? 'Een timer is mogelijk.' : 'Zonder timer.' }}</p><RouterLink v-if="mode.canAdd" to="/quizzen">Gebruik in een quiz</RouterLink></Card></div>
  </main>
</template>
