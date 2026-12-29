<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useBuilder } from '../composables/useBuilder';
import { modes, nounOf, capital } from '../modes';
import { roundPenalty } from '../rounds/settings';
import SlideCanvas from '../components/SlideCanvas.vue';
import RoundSettings from '../components/RoundSettings.vue';
import MediaInput from '../components/MediaInput.vue';
import Collaborators from '../components/Collaborators.vue';
import SortList from '../components/SortList.vue';
import PenaltyFields from '../components/PenaltyFields.vue';
import Button from '../components/base/Button.vue';
import Card from '../components/base/Card.vue';
import Message from '../components/base/Message.vue';
import Dialog from '../components/base/Dialog.vue';
const route = useRoute(), router = useRouter();
const { quiz, catalog, issues, error, status, busy, round, roundId, question, select, flush, addRound, addQuestion, duplicate, remove, reorder, start } = useBuilder(String(route.params.id));
const type = ref('general'), previewReveal = ref(false), deleting = ref<{ kind: 'round' | 'question'; id: number } | null>(null);
const tab = computed(() => route.query.tab === 'instellingen' ? 'instellingen' : 'rondes');
const openTab = (name: string) => router.push({ query: name === 'rondes' ? {} : { tab: name } });
// ?vragen=<ronde> opent het vragenscherm; zo werken terugknop en verversen ook.
const questionRound = computed(() => Number(route.query.vragen) || 0);
const editingQuestions = computed(() => tab.value === 'rondes' && !!questionRound.value && round.value?.id === questionRound.value);
const openQuestions = (id: number) => router.push({ query: { vragen: String(id) } });
watch(questionRound, id => {
  if (!id) return;
  if (!quiz.value) { roundId.value = id; return; }
  const target = quiz.value.rounds.find((r: any) => r.id === id);
  if (target && roundId.value !== id) select(target);
}, { immediate: true });
const count = (r: any) => r.questions.filter((q: any) => q.payload.kind !== 'slide' && !q.payload.starter).length;
const modeName = (r: any) => catalog.value.find(m => m.id === r.type)?.name || r.type;
const incomplete = (r: any) => issues.value.filter(issue => issue.round_id === r.id).length;
const mode = computed(() => catalog.value.find(m => m.id === round.value?.type));
const word = computed(() => nounOf(round.value?.type));
const preview = computed(() => ({
  title: quiz.value?.title || '', team_mode: quiz.value?.settings.teamMode, phase: question.value?.payload.kind === 'slide' ? 'slide' : previewReveal.value ? 'reveal' : 'question',
  theme: { ...quiz.value?.theme, ...round.value?.config.theme }, penalty: roundPenalty(quiz.value?.settings, round.value?.config),
  round: round.value, question: question.value, round_idx: quiz.value?.rounds.indexOf(round.value) || 0, round_count: quiz.value?.rounds.length || 0,
  timeline: (round.value?.questions || []).filter((q: any) => q.payload.starter).map((q: any) => ({ ...q.answer, q: q.id })).sort((a: any, b: any) => a.year - b.year),
  hitster_target: round.value?.config.target,
  question_idx: round.value?.questions.indexOf(question.value) || 0, question_count: round.value?.questions.filter((q: any) => q.payload.kind !== 'slide').length || 0, players: [], scores: [],
}));
const label = (q: any) => q.payload.title || q.payload.text || q.payload.quote || q.payload.category || q.answer.title || q.answer.text || q.answer.name || 'Nog invullen';
function move(kind: 'rounds' | 'questions', items: any[], from: number, to: number) {
  if (to < 0 || to >= items.length || from === to) return;
  const ids = items.map(item => item.id);
  ids.splice(to, 0, ids.splice(from, 1)[0]);
  reorder(kind, ids);
}
function override(target: any, event: Event) {
  const value = (event.target as HTMLInputElement).value;
  if (!value) delete target.timerSeconds; else target.timerSeconds = Number(value);
}
function setDefault(key: string, event: Event) {
  const value = (event.target as HTMLInputElement).value;
  if (value === '') delete quiz.value.settings[key]; else quiz.value.settings[key] = Number(value);
}
function setDefaultPenalty(key: string, value: string) {
  quiz.value.settings.penalty = { ...quiz.value.settings.penalty, [key]: value };
}
function showIssue(issue: any) {
  const target = quiz.value.rounds.find((r: any) => r.id === issue.round_id);
  if (!target) return;
  select(target, target.questions.find((q: any) => q.id === issue.question_id));
  openQuestions(target.id);
}
async function confirmDelete() { if (deleting.value) await remove(deleting.value.kind, deleting.value.id); deleting.value = null; }
</script>
<template>
  <div>
    <div class="subnav">
      <nav aria-label="Quizbouwer"><Button :aria-current="tab === 'rondes' ? 'page' : undefined" @click="openTab('rondes')">Rondes</Button><Button :aria-current="tab === 'instellingen' ? 'page' : undefined" @click="openTab('instellingen')">Instellingen</Button></nav>
      <div class="row"><span role="status" aria-live="polite">{{ status }}</span><Button :disabled="busy" @click="flush().catch(() => {})">Nu opslaan</Button><Button primary :disabled="busy || !quiz" @click="start">Nieuwe spelsessie starten</Button></div>
    </div>
    <main class="page stack builder-page">
      <header class="page-head"><div><h1>Quizbouwer</h1><p v-if="quiz">{{ quiz.title }}</p></div></header>
      <Message v-if="error" error>{{ error }}</Message>

      <fieldset v-if="quiz && editingQuestions" class="builder questions" :disabled="busy">
        <div class="builder-title row spread">
          <h2>{{ round.title }} <small>{{ modeName(round) }}</small></h2>
          <Button @click="openTab('rondes')">Terug naar rondes</Button>
        </div>
          <Card class="stack question-list" :aria-label="capital(word.many)">
            <h2>{{ capital(word.many) }}</h2>
            <p v-if="!round.questions.length" class="muted">Nog geen {{ word.many }}. Alles wat je toevoegt wordt een dia.</p>
            <SortList :items="round.questions" :disabled="busy" @move="(from, to) => move('questions', round.questions, from, to)">
              <template #default="{ item: q }"><Button :aria-pressed="question?.id === q.id" @click="select(round, q)">{{ q.payload.kind === 'slide' ? 'Dia: ' : capital(word.one) + ': ' }}{{ label(q) }}</Button></template>
            </SortList>
            <small v-if="round.questions.length > 1">Sleep om de volgorde te wijzigen.</small>
            <div class="row"><Button primary :disabled="busy" @click="addQuestion(false)">{{ capital(word.one) }} toevoegen</Button><Button :disabled="busy" @click="addQuestion(true)">Dia zonder {{ word.one }} toevoegen</Button></div>
          </Card>

        <div class="stack editor">
          <div class="preview" aria-label="Voorbeeld van het grote scherm"><SlideCanvas v-if="question" :state="preview" /><div v-else class="card">Kies of maak {{ word.one === 'vraag' ? 'een vraag' : 'een ' + word.one }} om de dia te zien.</div></div>
          <label class="row"><input v-model="previewReveal" type="checkbox" /> Antwoord tonen in voorbeeld</label>
          <Card v-if="question" class="stack" :aria-label="capital(word.one) + ' invullen'">
            <h2>{{ question.payload.kind === 'slide' ? 'Dia' : capital(word.one) }} invullen</h2>
            <div v-if="question.payload.kind === 'slide'" class="stack"><label>Titel<input v-model="question.payload.title" /></label><label>Tekst<textarea v-model="question.payload.text" rows="4" /></label><label>Afbeelding</label><MediaInput v-model="question.payload.image" /><label>Video</label><MediaInput v-model="question.payload.video" /></div>
            <component :is="modes[round.type]?.form" v-else :key="question.id" :model-value="question" @delete="deleting = { kind: 'question', id: question.id }" />
            <div class="row">
              <label v-if="!modes[round.type]?.ownReview || question.payload.kind === 'slide'" class="grow">Indeling<select v-model="question.payload.layout"><option value="text">Alleen tekst</option><option value="split">Beeld naast tekst</option><option value="full">Beeldvullend</option></select></label>
              <label v-if="question.payload.kind !== 'slide' && mode?.timerAllowed" class="grow">Timer voor {{ word.this }}<input type="number" :value="question.payload.timerSeconds" min="0" max="3600" placeholder="Volgt de ronde" @input="override(question.payload, $event)" /></label>
            </div>
            <div class="row"><Button :disabled="busy" @click="duplicate('question', question.id)">Dia dupliceren</Button><Button danger @click="deleting = { kind: 'question', id: question.id }">Dia verwijderen</Button></div>
          </Card>

        </div>
      </fieldset>

      <fieldset v-else-if="quiz && tab === 'rondes'" class="builder" :disabled="busy">
        <aside class="card stack rounds-column" aria-label="Rondes">
          <h2>Rondes</h2>
          <SortList :items="quiz.rounds" :disabled="busy" @move="(from, to) => move('rounds', quiz.rounds, from, to)">
            <template #default="{ item: r, index: ri }">
              <Button class="round-card" :aria-pressed="round?.id === r.id" @click="select(r)">
                <strong>{{ ri + 1 }}. {{ r.title }}</strong>
                <small>{{ modeName(r) }}, {{ count(r) }} {{ count(r) === 1 ? nounOf(r.type).one : nounOf(r.type).many }}</small>
                <small v-if="roundPenalty(quiz.settings, r.config)?.wrong">{{ roundPenalty(quiz.settings, r.config)?.wrongIcon }} {{ roundPenalty(quiz.settings, r.config)?.wrong }}</small>
                <small v-if="incomplete(r)" class="warning">{{ incomplete(r) }} nog in te vullen</small>
              </Button>
            </template>
          </SortList>
          <small v-if="quiz.rounds.length > 1">Sleep om de volgorde te wijzigen.</small>
          <label>Spelmodus<select v-model="type"><option v-for="m in catalog" :key="m.id" :value="m.id" :disabled="!m.canAdd">{{ m.name }}{{ m.status === 'uit' ? ' — Staat uit' : !m.canAdd ? ' — Binnenkort' : m.status === 'test' ? ' — Test' : '' }}</option></select></label>
          <Button :disabled="busy" @click="addRound(type)">Ronde toevoegen</Button>
        </aside>

        <Card v-if="round" class="stack">
          <Button primary class="big" @click="openQuestions(round.id)">{{ capital(word.many) }} beheren ({{ count(round) }})</Button>
          <RoundSettings :key="round.id" :round="round" :defaults="quiz.settings" :rules="mode?.rules || []" :timer-allowed="!!mode?.timerAllowed" :base-theme="quiz.theme" />
          <div class="row"><Button :disabled="busy" @click="duplicate('round', round.id)">Ronde dupliceren</Button><Button danger @click="deleting = { kind: 'round', id: round.id }">Ronde verwijderen</Button></div>
        </Card>
        <Card v-else class="stack"><h2>Begin met een ronde</h2><p>Kies links een spelmodus en voeg je eerste ronde toe.</p></Card>

        <div class="stack design-column">
          <div class="preview" aria-label="Voorbeeld van het grote scherm"><SlideCanvas v-if="question" :state="preview" /><div v-else class="card">Kies of maak {{ word.one === 'vraag' ? 'een vraag' : 'een ' + word.one }} om de dia te zien.</div></div>
          <label class="row"><input v-model="previewReveal" type="checkbox" /> Antwoord tonen in voorbeeld</label>
          <Card class="stack"><h2>Controle voor de start</h2><p v-if="!issues.length">Alle vragen zijn compleet.</p><ul v-else><li v-for="(issue, index) in issues" :key="index"><button type="button" @click="showIssue(issue)">{{ issue.message }}</button></li></ul></Card>
          <Card v-if="mode" class="stack" aria-label="Uitleg spelmodus">
            <component :is="modes[round.type]?.foldGuide ? 'details' : 'div'" class="stack">
              <summary v-if="modes[round.type]?.foldGuide">Zo werkt deze ronde</summary>
              <h2 v-else>Uitleg {{ mode.name }}</h2>
            <dl class="mode-guide">
              <dt>Wat vul je in</dt><dd>{{ mode.guide?.fill }}</dd>
              <dt>Zo ervaart de deelnemer het</dt><dd>{{ mode.explanation }}</dd>
            </dl>
            </component>
          </Card>
        </div>
      </fieldset>

      <fieldset v-else-if="quiz" class="settings-grid" :disabled="busy">
        <Card class="stack">
          <h2>Quiz</h2>
          <label>Quiznaam<input v-model="quiz.title" maxlength="200" /></label>
          <label>Deelname<select v-model="quiz.settings.teamMode"><option value="teams">Teams met één telefoon per team</option><option value="individueel">Individueel</option></select></label>
          <label class="row"><input v-model="quiz.settings.showScoreboard" type="checkbox" /> Tussenstand automatisch tonen</label>
          <label>Na hoeveel rondes?<input v-model.number="quiz.settings.scoreboardEvery" type="number" min="0" max="100" /></label>
          <label>Logo</label><MediaInput v-model="quiz.theme.logo" />
        </Card>
        <Card class="stack">
          <h2>Standaard voor elke ronde</h2>
          <p class="muted">Per ronde kun je hiervan afwijken.</p>
          <label>Timer (seconden, 0 is geen timer)<input v-model.number="quiz.settings.timerSeconds" type="number" min="0" max="3600" /></label>
          <label>Punten per goed antwoord<input type="number" min="0" :value="quiz.settings.points" placeholder="10" @input="setDefault('points', $event)" /></label>
          <small>Geldt voor vragen zonder eigen punten.</small>
          <PenaltyFields :penalty="quiz.settings.penalty" prefix="Straf" @set="setDefaultPenalty" />
          <label>Pubquizregels voor in de lobby (een regel per zin)<textarea v-model="quiz.settings.rules" rows="4" maxlength="2000" placeholder="Telefoons alleen om te antwoorden.&#10;Wie te laat is, krijgt geen punten." /></label>
        </Card>
        <Collaborators :quiz-id="quiz.id" :is-owner="quiz.isOwner" />
      </fieldset>
      <Dialog :open="!!deleting" title="Onderdeel verwijderen?" confirm-text="Verwijderen" @cancel="deleting = null" @confirm="confirmDelete"><p>Dit onderdeel verdwijnt uit het ontwerp. Bestaande spelsessies blijven ongewijzigd.</p></Dialog>
    </main>
  </div>
</template>
