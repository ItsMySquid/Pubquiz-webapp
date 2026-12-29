<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { request } from '../api';
import Button from './base/Button.vue';
import Card from './base/Card.vue';
import Field from './base/Field.vue';
import Message from './base/Message.vue';
const props = defineProps<{ quizId: number; isOwner: boolean }>();
const people = ref<any[]>([]), email = ref(''), error = ref(''), done = ref(''), busy = ref(false);
const url = `/api/admin/quiz/${props.quizId}/collaborators`;
const load = async () => { people.value = await request('GET', url); };
async function run(fn: () => Promise<void>) {
  if (busy.value) return;
  busy.value = true; error.value = ''; done.value = '';
  try { await fn(); await load(); } catch (err: any) { error.value = err.message; }
  finally { busy.value = false; }
}
const invite = () => run(async () => {
  await request('POST', url, { email: email.value });
  done.value = `${email.value} kan nu meebouwen. Laat diegene zelf even weten dat de quiz onder "Mijn quizzen" staat.`;
  email.value = '';
});
const removePerson = (person: any) => run(async () => { await request('DELETE', `${url}/${person.id}`); });
onMounted(() => run(async () => {}));
</script>
<template>
  <Card class="stack">
    <h2>Samen bouwen</h2>
    <p class="muted">Medebouwers kunnen vragen bewerken en de quiz spelen. Verwijderen en uitnodigen doet alleen de eigenaar.</p>
    <form v-if="isOwner" class="create" @submit.prevent="invite"><Field v-model="email" label="E-mailadres van je medebouwer" type="email" required maxlength="254" autocomplete="off" /><Button primary type="submit" :disabled="busy || !email">Uitnodigen</Button></form>
    <Message v-if="error" error>{{ error }}</Message>
    <Message v-if="done">{{ done }}</Message>
    <p v-if="!people.length">Nog niemand uitgenodigd.</p>
    <ul v-else class="stack"><li v-for="person in people" :key="person.id" class="row spread"><span>{{ person.name }}<small v-if="person.email"> {{ person.email }}</small></span><Button v-if="isOwner" danger :disabled="busy" :aria-label="person.name + ' verwijderen als medebouwer'" @click="removePerson(person)">Verwijderen</Button></li></ul>
  </Card>
</template>
