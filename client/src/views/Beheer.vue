<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { request } from '../api';
import Button from '../components/base/Button.vue';
import Card from '../components/base/Card.vue';
import Message from '../components/base/Message.vue';
const router = useRouter();
const modes = ref<any[]>([]), shared = ref<any[]>([]), canImport = ref(false), error = ref(''), busy = ref(false), saved = ref('');
async function load() {
  const data = await request('GET', '/api/maker/overview');
  modes.value = data.modes; shared.value = data.shared; canImport.value = data.canImport;
}
async function run(fn: () => Promise<unknown>) {
  if (busy.value) return;
  busy.value = true; error.value = ''; saved.value = '';
  try { await fn(); } catch (err: any) { error.value = err.message; await load().catch(() => {}); }
  finally { busy.value = false; }
}
const save = (mode: any) => run(async () => {
  await request('PUT', '/api/maker/modes/' + mode.id, { active: mode.active, approved: mode.approved, note: mode.note });
  await load(); saved.value = mode.name + ' opgeslagen.';
});
const importShared = () => run(async () => { await request('POST', '/api/maker/shared/import', {}); await load(); });
const play = (quiz: any) => run(async () => {
  const session = await request('POST', `/api/admin/quiz/${quiz.id}/sessions`, {});
  await router.push('/host/' + session.id);
});
const status = (mode: any) => !mode.active ? 'Staat uit' : mode.approved ? 'Voor iedereen' : 'Alleen makers';
onMounted(() => run(load));
</script>
<template>
  <main class="page stack">
    <div class="page-head"><div><h1>Beheer</h1><p>Beoordeel de spelmodi en bepaal wie ze mag gebruiken.</p></div><span role="status">{{ saved }}</span></div>
    <Message v-if="error" error>{{ error }}</Message>

    <h2>Gedeelde quizzen</h2>
    <Card v-if="canImport" class="row spread"><p>De quiz van Dirk staat in <code>quizdata.json</code> en is nog niet ingeladen.</p><Button primary :disabled="busy" @click="importShared">Quiz van Dirk inladen</Button></Card>
    <p v-else-if="!shared.length">Er zijn geen gedeelde quizzen.</p>
    <div class="quiz-grid"><Card v-for="quiz in shared" :key="quiz.id" class="stack quiz-card">
      <h2>{{ quiz.title }}</h2>
      <ol><li v-for="(round, index) in quiz.rounds" :key="index">{{ round.title }} ({{ round.count }} {{ round.count === 1 ? 'vraag' : 'vragen' }})</li></ol>
      <div class="row"><Button primary :disabled="busy" @click="play(quiz)">Proefspelen</Button><RouterLink class="button" :to="'/quiz/' + quiz.id">Bekijken en bewerken</RouterLink></div>
    </Card></div>

    <h2>Spelmodi beoordelen</h2>
    <Card v-for="mode in modes" :key="mode.id" class="module" :class="{ inactive: !mode.active }" :aria-label="mode.name">
      <div class="stack">
        <h3>{{ mode.name }}</h3>
        <span class="badge" :class="{ on: mode.active && mode.approved, test: mode.active && !mode.approved }">{{ status(mode) }}</span>
        <p>{{ mode.description }}</p>
        <dl class="mode-guide">
          <dt>Zo ervaart de deelnemer het</dt><dd>{{ mode.explanation }}</dd>
          <dt>Wat vul je in</dt><dd>{{ mode.guide.fill }}</dd>
          <dt>Punten</dt><dd>{{ mode.guide.score }}</dd>
          <template v-if="mode.guide.note"><dt>Let op</dt><dd>{{ mode.guide.note }}</dd></template>
          <dt>Spelregels voor de spelers</dt><dd><ul><li v-for="rule in mode.rules" :key="rule">{{ rule }}</li></ul></dd>
        </dl>
        <small>{{ mode.timerAllowed ? 'Met timer.' : 'Zonder timer.' }} Gebruikt in {{ mode.usage }} {{ mode.usage === 1 ? 'quiz' : 'quizzen' }}.</small>
      </div>
      <form class="stack" @submit.prevent="save(mode)">
        <label class="switch"><input v-model="mode.active" type="checkbox" /> Actief</label>
        <label>Beoordeling<select v-model="mode.approved"><option :value="false">Nog testen (alleen makers)</option><option :value="true">Goedgekeurd (iedereen)</option></select></label>
        <label>Notitie bij de beoordeling<textarea v-model="mode.note" rows="3" maxlength="1000" placeholder="Wat werkt al, wat moet nog?" /></label>
        <small v-if="!mode.active && mode.usage">Uitgeschakeld: quizzen met deze modus kunnen niet worden gestart.</small>
        <small v-if="mode.reviewed_at">Laatst beoordeeld door {{ mode.reviewed_by || 'onbekend' }} op {{ mode.reviewed_at.slice(0, 10) }}.</small>
        <div class="row"><Button primary type="submit" :disabled="busy">Opslaan</Button></div>
      </form>
    </Card>
  </main>
</template>
