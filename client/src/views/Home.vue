<script setup lang="ts">
import { ref, watch } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { request, brand } from '../api';
import Button from '../components/base/Button.vue';
import Field from '../components/base/Field.vue';
import Card from '../components/base/Card.vue';
import Message from '../components/base/Message.vue';
const route = useRoute(), router = useRouter();
const code = ref(String(route.query.code || '').toUpperCase()), name = ref(''), error = ref(''), busy = ref(false), individual = ref(false);
watch(code, async value => {
  if (value.trim().length < 5) return;
  try { individual.value = (await request('GET', '/api/state/' + encodeURIComponent(value.trim()))).team_mode === 'individueel'; } catch { individual.value = false; }
}, { immediate: true });
async function join() {
  busy.value = true; error.value = '';
  try {
    const player = await request('POST', '/api/join', { code: code.value.trim(), name: name.value.trim() });
    localStorage.setItem('pq_player_' + player.code, JSON.stringify(player));
    localStorage.setItem('pq_session', JSON.stringify(player));
    await router.push('/speel/' + player.code);
  } catch (err: any) { error.value = err.message; }
  finally { busy.value = false; }
}
</script>
<template>
  <main class="page stack">
    <h1>{{ brand }}</h1><p>Speel mee of maak je eigen quiz voor een volgende avond.</p>
    <div class="cards">
      <Card class="stack"><h2>Meedoen</h2><p>Geen account nodig. Gebruik één telefoon per team, tenzij de host individueel spelen heeft gekozen.</p>
        <form class="stack" @submit.prevent="join"><Field v-model="code" label="Speelcode" required maxlength="6" autocomplete="off" autocapitalize="characters" /><Field v-model="name" :label="individual ? 'Je naam' : 'Teamnaam'" required maxlength="80" autocomplete="off" /><Button primary type="submit" :disabled="busy || !code.trim() || !name.trim()">Meedoen</Button></form>
        <Message v-if="error" error>{{ error }}</Message>
      </Card>
      <Card class="stack"><h2>Zelf een quiz maken</h2><p>Bouw rondes, vul vragen in en speel je quiz zo vaak je wilt met verschillende groepen.</p><RouterLink class="button" to="/inloggen">Inloggen</RouterLink><RouterLink class="button" to="/registreren">Account maken</RouterLink><RouterLink to="/spelmodi">Bekijk de spelmodi</RouterLink></Card>
    </div>
  </main>
</template>
