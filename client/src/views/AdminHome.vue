<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { request } from '../api';
import Button from '../components/base/Button.vue';
import Field from '../components/base/Field.vue';
import Card from '../components/base/Card.vue';
import Message from '../components/base/Message.vue';
import Dialog from '../components/base/Dialog.vue';
const router = useRouter();
const quizzes = ref<any[]>([]), history = ref<Record<number, any[]>>({}), title = ref(''), error = ref(''), busy = ref(false), deleting = ref<any>(null);
async function load() { quizzes.value = await request('GET', '/api/admin/quizzes'); }
async function run(fn: () => Promise<void>) {
  error.value = ''; busy.value = true;
  try { await fn(); } catch (err: any) { error.value = err.message; } finally { busy.value = false; }
}
onMounted(() => run(load));
const create = () => run(async () => { const quiz = await request('POST', '/api/admin/quizzes', { title: title.value.trim() || 'Nieuwe quiz' }); await router.push('/quiz/' + quiz.id); });
const duplicate = (quiz: any) => run(async () => { const copy = await request('POST', `/api/admin/quiz/${quiz.id}/duplicate`, {}); await router.push('/quiz/' + copy.id); });
const remove = () => run(async () => { await request('DELETE', `/api/admin/quiz/${deleting.value.id}`); deleting.value = null; await load(); });
const showHistory = (quiz: any) => run(async () => { history.value[quiz.id] = await request('GET', `/api/admin/quiz/${quiz.id}/sessions`); });
</script>
<template>
  <main class="page stack"><div class="page-head"><div><h1>Mijn quizzen</h1><p>Geef je nieuwe quiz een naam en begin met de eerste ronde.</p></div></div><Message v-if="error" error>{{ error }}</Message>
    <form class="create card" @submit.prevent="create"><Field v-model="title" label="Naam van de nieuwe quiz" maxlength="200" /><Button primary type="submit" :disabled="busy">Nieuwe quiz</Button></form>
    <Card v-if="!quizzes.length" class="stack empty"><img src="/mark.png" alt="" /><h2>Nog geen quizzen</h2><p>Maak hierboven je eerste quiz.</p></Card>
    <div class="quiz-grid"><Card v-for="quiz in quizzes" :key="quiz.id" class="stack quiz-card"><div class="row spread"><h2><RouterLink :to="'/quiz/' + quiz.id">{{ quiz.title }}</RouterLink></h2><span v-if="!quiz.isOwner" class="badge">Je bouwt mee</span><div class="row"><Button :disabled="busy" @click="duplicate(quiz)">Dupliceren</Button><Button :disabled="busy" @click="showHistory(quiz)">Eerder gespeeld</Button><Button v-if="quiz.isOwner" danger :disabled="busy" @click="deleting = quiz">Verwijderen</Button></div></div>
      <div v-if="history[quiz.id]" class="stack"><p v-if="!history[quiz.id].length">Nog geen spelsessies.</p><div v-for="session in history[quiz.id]" :key="session.id" class="card"><RouterLink :to="'/host/' + session.id">{{ session.code }} — {{ session.status === 'finished' ? 'Afgelopen' : session.status === 'live' ? 'Bezig' : 'Lobby' }}</RouterLink><p>{{ session.created_at }}</p><p v-if="session.status === 'finished'">{{ session.scores.map((score: any) => `${score.rank}. ${score.name}: ${score.score}`).join(' · ') }}</p></div></div>
    </Card></div>
    <Dialog :open="!!deleting" title="Quiz verwijderen?" confirm-text="Quiz en alle sessies verwijderen" @cancel="deleting = null" @confirm="remove"><p>Je verwijdert “{{ deleting?.title }}” én alle bijbehorende spelsessies, deelnemers, antwoorden en uitslagen. Dit kun je niet ongedaan maken.</p></Dialog>
  </main>
</template>
