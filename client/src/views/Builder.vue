<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { useBuilder } from '../composables/useBuilder';
import { modes } from '../modes';
import { themes, colorValue } from '../themes';
import SlideCanvas from '../components/SlideCanvas.vue';
import MediaInput from '../components/MediaInput.vue';
import Button from '../components/base/Button.vue';
import Card from '../components/base/Card.vue';
import Message from '../components/base/Message.vue';
import Dialog from '../components/base/Dialog.vue';
import Icon from '../components/base/Icon.vue';
const route = useRoute();
const { quiz, catalog, issues, error, status, busy, round, question, select, flush, addRound, addQuestion, duplicate, remove, reorder, start } = useBuilder(String(route.params.id));
const type = ref('general'), previewReveal = ref(false), deleting = ref<{ kind: 'round' | 'question'; id: number } | null>(null);
let drag: { kind: 'rounds' | 'questions'; id: number; parent: number } | null = null;
const preview = computed(() => ({ title: quiz.value?.title || '', phase: question.value?.payload.kind === 'slide' ? 'slide' : previewReveal.value ? 'reveal' : 'question', theme: quiz.value?.theme, round: round.value, question: question.value, round_idx: quiz.value?.rounds.indexOf(round.value) || 0, round_count: quiz.value?.rounds.length || 0, question_idx: round.value?.questions.indexOf(question.value) || 0, question_count: round.value?.questions.filter((q: any) => q.payload.kind !== 'slide').length || 0, players: [], scores: [] }));
const colors = [['backgroundColor', 'Achtergrondkleur'], ['panelColor', 'Vlakkleur'], ['textColor', 'Tekstkleur'], ['accentColor', 'Accentkleur 1'], ['accentColor2', 'Accentkleur 2']];
function move(kind: 'rounds' | 'questions', items: any[], from: number, to: number) {
  if (to < 0 || to >= items.length || from === to) return;
  const ids = items.map(item => item.id);
  ids.splice(to, 0, ids.splice(from, 1)[0]);
  reorder(kind, ids);
}
function drop(kind: 'rounds' | 'questions', items: any[], to: number, parent: number) {
  if (drag?.kind === kind && drag.parent === parent) move(kind, items, items.findIndex(item => item.id === drag!.id), to);
  drag = null;
}
function override(target: any, event: Event) {
  const value = (event.target as HTMLInputElement).value;
  if (!value) delete target.timerSeconds; else target.timerSeconds = Number(value);
}
async function confirmDelete() { if (deleting.value) await remove(deleting.value.kind, deleting.value.id); deleting.value = null; }
</script>
<template>
  <main class="page stack">
    <header class="row spread"><h1>Quizbouwer</h1><div class="row"><span role="status" aria-live="polite">{{ status }}</span><Button :disabled="busy" @click="flush().catch(() => {})">Nu opslaan</Button><Button primary :disabled="busy || !quiz" @click="start">Nieuwe spelsessie starten</Button></div></header>
    <Message v-if="error" error>{{ error }}</Message>
    <fieldset v-if="quiz" class="builder" :disabled="busy">
      <aside class="card stack" aria-label="Rondes en dia's">
        <h2>Rondes en dia's</h2>
        <div v-for="(r, ri) in quiz.rounds" :key="r.id" class="stack" draggable="true" @dragstart.stop="drag = { kind: 'rounds', id: r.id, parent: quiz.id }" @dragover.prevent @drop.stop.prevent="drop('rounds', quiz.rounds, ri, quiz.id)">
          <Button :aria-pressed="round?.id === r.id" @click="select(r)">{{ ri + 1 }}. {{ r.title }}</Button>
          <div class="row"><Button :disabled="busy || ri === 0" :aria-label="'Ronde ' + r.title + ' omhoog'" @click="move('rounds', quiz.rounds, ri, ri - 1)"><Icon name="up" /></Button><Button :disabled="busy || ri === quiz.rounds.length - 1" :aria-label="'Ronde ' + r.title + ' omlaag'" @click="move('rounds', quiz.rounds, ri, ri + 1)"><Icon name="down" /></Button></div>
          <ol class="slide-list"><li v-for="(q, qi) in r.questions" :key="q.id" draggable="true" @dragstart.stop="drag = { kind: 'questions', id: q.id, parent: r.id }" @dragover.prevent @drop.stop.prevent="drop('questions', r.questions, qi, r.id)">
            <Button :aria-pressed="question?.id === q.id" @click="select(r, q)">{{ q.payload.kind === 'slide' ? 'Dia: ' : 'Vraag: ' }}{{ q.payload.title || q.payload.text || q.payload.quote || q.answer.title || 'Nog invullen' }}</Button>
            <div class="row"><Button :disabled="busy || qi === 0" :aria-label="'Dia ' + (qi + 1) + ' omhoog'" @click="move('questions', r.questions, qi, qi - 1)"><Icon name="up" /></Button><Button :disabled="busy || qi === r.questions.length - 1" :aria-label="'Dia ' + (qi + 1) + ' omlaag'" @click="move('questions', r.questions, qi, qi + 1)"><Icon name="down" /></Button></div>
          </li></ol>
        </div>
        <label>Spelmodus<select v-model="type"><option v-for="mode in catalog" :key="mode.id" :value="mode.id" :disabled="!mode.canAdd">{{ mode.name }}{{ !mode.canAdd ? ' — Binnenkort' : mode.status === 'test' ? ' — Test' : '' }}</option></select></label>
        <Button :disabled="busy" @click="addRound(type)">Ronde toevoegen</Button>
      </aside>
      <div class="stack">
        <div class="preview" aria-label="Voorbeeld van het grote scherm"><SlideCanvas v-if="question" :state="preview" /><div v-else class="card">Selecteer of voeg een dia toe.</div></div>
        <label class="row"><input v-model="previewReveal" type="checkbox" /> Antwoord tonen in voorbeeld</label>
        <Card class="stack"><h2>Quizinstellingen</h2><label>Quiznaam<input v-model="quiz.title" maxlength="200" /></label><label>Deelname<select v-model="quiz.settings.teamMode"><option value="teams">Teams met één telefoon per team</option><option value="individueel">Individueel</option></select></label><label>Timer (seconden, 0 is geen timer)<input v-model.number="quiz.settings.timerSeconds" type="number" min="0" max="3600" /></label><label class="row"><input v-model="quiz.settings.showScoreboard" type="checkbox" /> Tussenstand automatisch tonen</label><label>Na hoeveel rondes?<input v-model.number="quiz.settings.scoreboardEvery" type="number" min="0" max="100" /></label></Card>
        <Card class="stack"><h2>Thema</h2><div class="row"><Button @click="quiz.theme = { ...themes.licht }">Licht thema</Button><Button @click="quiz.theme = { ...themes.donker }">Donker thema</Button></div><label v-for="[key, label] in colors" :key="key">{{ label }}<input type="color" :value="colorValue(quiz.theme[key] || themes.licht[key])" @input="quiz.theme[key] = ($event.target as HTMLInputElement).value" /></label><label>Lettertype<select v-model="quiz.theme.fontFamily"><option value="var(--font-system)">Systeemlettertype</option><option value="var(--font-serif)">Serif</option><option value="var(--font-mono)">Monospace</option></select></label><label>Achtergrondafbeelding</label><MediaInput v-model="quiz.theme.backgroundImage" /><label>Logo</label><MediaInput v-model="quiz.theme.logo" /></Card>
        <Card class="stack"><h2>Controle voor de start</h2><p v-if="!issues.length">Alle vragen zijn compleet.</p><ul v-else><li v-for="(issue, index) in issues" :key="index"><button type="button" @click="select(quiz.rounds.find((r: any) => r.id === issue.round_id) || quiz.rounds[0], quiz.rounds.flatMap((r: any) => r.questions).find((q: any) => q.id === issue.question_id))">{{ issue.message }}</button></li></ul></Card>
      </div>
      <aside class="card stack inspector" aria-label="Instellingen geselecteerde dia">
        <template v-if="round"><h2>Ronde</h2><label>Rondenaam<input v-model="round.title" /></label><label>Timer voor deze ronde<input type="number" :value="round.config.timerSeconds" min="0" max="3600" placeholder="Gebruik quizinstelling" @input="override(round.config, $event)" /></label><label>Spelregels (één per regel)<textarea :value="(round.config.rules || catalog.find(m => m.id === round.type)?.rules || []).join('\n')" rows="4" @input="round.config.rules = ($event.target as HTMLTextAreaElement).value.split('\n').filter(Boolean)" /></label><div class="row"><Button :disabled="busy" @click="duplicate('round', round.id)">Ronde dupliceren</Button><Button danger @click="deleting = { kind: 'round', id: round.id }">Ronde verwijderen</Button></div><Button :disabled="busy" @click="addQuestion(false)">Vraag toevoegen</Button><Button :disabled="busy" @click="addQuestion(true)">Dia zonder vraag toevoegen</Button></template>
        <template v-if="question"><h2>Geselecteerde dia</h2><label>Indeling<select v-model="question.payload.layout"><option value="text">Tekst</option><option value="split">Beeld naast tekst</option><option value="full">Beeldvullend</option></select></label>
          <div v-if="question.payload.kind === 'slide'" class="stack"><label>Titel<input v-model="question.payload.title" /></label><label>Tekst<textarea v-model="question.payload.text" rows="4" /></label><label>Afbeelding</label><MediaInput v-model="question.payload.image" /><label>Video</label><MediaInput v-model="question.payload.video" /></div>
          <template v-else><label v-if="catalog.find(m => m.id === round.type)?.timerAllowed">Timer voor deze vraag<input type="number" :value="question.payload.timerSeconds" min="0" max="3600" placeholder="Gebruik ronde- of quizinstelling" @input="override(question.payload, $event)" /></label><component :is="modes[round.type]?.form" :key="question.id" :model-value="question" @delete="deleting = { kind: 'question', id: question.id }" /></template>
          <Button :disabled="busy" @click="duplicate('question', question.id)">Dia dupliceren</Button><Button danger @click="deleting = { kind: 'question', id: question.id }">Dia verwijderen</Button>
        </template>
      </aside>
    </fieldset>
    <Dialog :open="!!deleting" title="Onderdeel verwijderen?" confirm-text="Verwijderen" @cancel="deleting = null" @confirm="confirmDelete"><p>Dit onderdeel verdwijnt uit het ontwerp. Bestaande spelsessies blijven ongewijzigd.</p></Dialog>
  </main>
</template>
