<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { request, account } from '../api';
import Button from '../components/base/Button.vue';
import Field from '../components/base/Field.vue';
import Card from '../components/base/Card.vue';
import Message from '../components/base/Message.vue';
const route = useRoute(), router = useRouter();
const registering = computed(() => route.path === '/registreren');
const name = ref(''), email = ref(''), password = ref(''), error = ref(''), busy = ref(false);
async function submit() {
  error.value = ''; busy.value = true;
  try {
    account.value = (await request('POST', registering.value ? '/api/register' : '/api/login', { name: name.value, email: email.value, password: password.value })).user;
    password.value = '';
    const next = String(router.currentRoute.value.query.verder || '');
    await router.push(next.startsWith('/') && !next.startsWith('//') ? next : '/quizzen');
  } catch (err: any) { error.value = err.message; }
  finally { busy.value = false; }
}
</script>
<template>
  <main class="auth"><div class="auth-side"><img src="/mark.png" alt="" /><p class="brand-type">{{ registering ? 'Jouw vragen, jouw avond.' : 'Fijn dat je er weer bent.' }}</p></div><Card class="stack"><h1>{{ registering ? 'Account maken' : 'Inloggen' }}</h1>
    <form class="stack" @submit.prevent="submit"><Field v-if="registering" v-model="name" label="Naam" required maxlength="100" autocomplete="name" /><Field v-model="email" label="E-mailadres" type="email" required autocomplete="email" /><Field v-model="password" label="Wachtwoord" type="password" required :minlength="registering ? 10 : undefined" maxlength="1024" :autocomplete="registering ? 'new-password' : 'current-password'" /><small v-if="registering">Minimaal 10 tekens.</small><Button primary type="submit" :disabled="busy">{{ registering ? 'Account maken' : 'Inloggen' }}</Button></form>
    <Message v-if="error" error>{{ error }}</Message><RouterLink :to="registering ? '/inloggen' : '/registreren'">{{ registering ? 'Ik heb al een account' : 'Account maken' }}</RouterLink>
  </Card></main>
</template>
