<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { account, brand, request } from './api';
import Button from './components/base/Button.vue';
import Message from './components/base/Message.vue';
const route = useRoute(), router = useRouter(), error = ref('');
onMounted(async () => { try { brand.value = (await request('GET', '/api/config')).name; document.title = brand.value; } catch { error.value = 'De server is niet bereikbaar.'; } });
async function logout() {
  try { await request('POST', '/api/logout', {}); localStorage.removeItem('pq_admin_key'); account.value = null; await router.push('/'); }
  catch (err: any) { error.value = err.message; }
}
</script>
<template>
  <nav v-if="!route.meta.fullscreen" class="app-nav" aria-label="Hoofdnavigatie"><RouterLink to="/" class="brand"><img src="/logo.png" :alt="brand || 'Strafrondje'" /></RouterLink><RouterLink to="/spelmodi">Spelmodi</RouterLink><template v-if="account"><RouterLink to="/quizzen">Mijn quizzen</RouterLink><RouterLink v-if="account.role === 'maker'" to="/beheer">Beheer</RouterLink><span class="who">{{ account.name }}{{ account.role === 'maker' ? ' (maker)' : '' }}</span><Button @click="logout">uitloggen</Button></template><template v-else><RouterLink to="/inloggen">Inloggen</RouterLink><RouterLink to="/registreren">Account maken</RouterLink></template></nav>
  <Message v-if="error" error>{{ error }}</Message>
  <RouterView :key="route.path" />
</template>
