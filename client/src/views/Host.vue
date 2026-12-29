<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useRoute } from 'vue-router';
import { request, account } from '../api';
import { modes, nounOf } from '../modes';
import SlideCanvas from '../components/SlideCanvas.vue';
import Button from '../components/base/Button.vue';
import Card from '../components/base/Card.vue';
import Message from '../components/base/Message.vue';
import Dialog from '../components/base/Dialog.vue';
import SpotifyPanel from '../components/SpotifyPanel.vue';
const route = useRoute();
const id = String(route.params.sessie);
const host = ref<any>(null), busy = ref(false), error = ref(''), confirming = ref<any>(null);
const answerScores = ref<Record<number, number>>({}), corrections = ref<Record<number, number>>({});
let timer: ReturnType<typeof setInterval>, loading = false;
const waiting = computed(() => host.value?.players.filter((p: any) => p.id !== host.value.state.sketch?.drawer?.id && !host.value.answers.some((a: any) => a.player_id === p.id)) || []);
const label = computed(() => {
  const s = host.value?.state;
  if (!s) return 'Laden…';
  if (s.status === 'lobby') return 'Quiz starten';
  const words = modes[host.value.round?.type]?.hostLabels;
  if (s.phase === 'question') return s.question_open ? words?.close || 'Antwoorden sluiten' : words?.reveal || 'Antwoord onthullen';
  if (s.phase === 'reveal' && s.plaat && !s.plaat.published) return 'Uitslag publiceren';
  if (s.phase === 'finished') return 'Quiz afgelopen';
  if (s.phase === 'round_intro') return words?.intro || 'Eerste dia tonen';
  return 'Volgende stap';
});
const own = computed(() => !!modes[host.value?.round?.type]?.ownReview);
const correct = computed(() => {
  const q = host.value?.question;
  if (!q || q.payload.kind === 'slide') return 'Geen antwoord nodig.';
  if (['mc', 'boolean'].includes(q.payload.kind)) return q.payload.options?.[q.answer.choice];
  return q.answer.text || JSON.stringify(q.answer, null, 2);
});
async function load() {
  if (loading) return;
  loading = true;
  try {
    host.value = await request('GET', '/api/admin/session/' + id);
    for (const answer of host.value.answers) if (!(answer.id in answerScores.value)) answerScores.value[answer.id] = answer.score ?? 0;
  } catch (err: any) { error.value = err.message; }
  finally { loading = false; }
}
async function act(action: string, body: any = {}) {
  if (busy.value) return;
  busy.value = true; error.value = '';
  try { await request('POST', `/api/admin/session/${id}/${action}`, body); await load(); }
  catch (err: any) { error.value = err.message; }
  finally { busy.value = false; }
}
async function grade(answer: any, value = answerScores.value[answer.id]) {
  try { await request('PUT', `/api/admin/answer/${answer.id}`, { score: Number(value) }); answerScores.value[answer.id] = Number(value); await load(); }
  catch (err: any) { error.value = err.message; }
}
async function confirm() {
  const item = confirming.value;
  confirming.value = null;
  if (item.kind === 'finish') await act('finish');
  else {
    try { await request('DELETE', `/api/admin/session/${id}/player/${item.id}`); await load(); }
    catch (err: any) { error.value = err.message; }
  }
}
function keydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement;
  if (event.code !== 'Space' || event.repeat || confirming.value || target.isContentEditable || target.closest('input,textarea,select,button,a')) return;
  event.preventDefault();
  if (host.value?.status !== 'finished') act(host.value?.status === 'lobby' ? 'start' : 'next');
}
onMounted(() => { load(); timer = setInterval(load, 1000); window.addEventListener('keydown', keydown); });
onUnmounted(() => { clearInterval(timer); window.removeEventListener('keydown', keydown); });
</script>
<template>
  <main class="page stack"><h1>Hostbediening</h1><Message v-if="error" error>{{ error }}</Message>
    <template v-if="host"><div class="row spread"><h2>{{ host.title }} · {{ host.code }}</h2><div class="row"><RouterLink class="button" :to="'/scherm/' + host.code" target="_blank">Groot scherm openen</RouterLink><RouterLink class="button" :to="'/quiz/' + host.design_id">Quizontwerp</RouterLink></div></div>
      <div class="row"><Button primary :disabled="busy || host.status === 'finished'" @click="act(host.status === 'lobby' ? 'start' : 'next')">{{ label }}</Button><small>Spatiebalk: volgende stap</small><template v-if="!own"><Button :disabled="busy || !host.question_open" @click="act('close')">Sluiten</Button><Button :disabled="busy || host.phase !== 'question'" @click="act('reveal')">Onthullen</Button></template><Button :disabled="busy || !host.question_open || !host.question_deadline" @click="act('extend')">15 seconden toevoegen</Button><Button :disabled="busy || host.status === 'finished'" @click="act('scoreboard')">Stand tonen</Button><Button danger :disabled="busy || host.status === 'finished'" @click="confirming = { kind: 'finish' }">Quiz beëindigen</Button></div>
      <SpotifyPanel v-if="account?.role === 'maker' && host.round?.type === 'hitster'" :session-id="id" :refresh="host.question?.id" />
      <div class="host-grid"><div class="stack"><div class="preview"><SlideCanvas :state="host.state" /></div><Card class="stack"><template v-if="!own"><h2>Juiste antwoord (alleen host)</h2><pre>{{ correct }}</pre></template><h3>Hierna</h3><p>{{ host.next?.payload?.title || host.next?.payload?.text || host.next?.answer?.title || host.next?.title || 'Volgende ronde of eindstand' }}</p><h3>Wie moet nog antwoorden?</h3><p>{{ waiting.map((p: any) => p.name).join(', ') || 'Iedereen heeft geantwoord.' }}</p></Card><component :is="modes[host.round?.type]?.host" v-if="modes[host.round?.type]?.host" :host="host" :act="act" :busy="busy" /></div>
        <div class="stack"><Card v-if="!own" class="stack"><h2>{{ modes[host.round?.type]?.anonymous ? 'Stemmen' : 'Antwoorden beoordelen' }}</h2><p v-if="modes[host.round?.type]?.anonymous">De stemming is anoniem. {{ host.answers.length }} van {{ host.players.length }} hebben gestemd.</p><template v-else><p v-if="!host.answers.length">Nog geen antwoorden bij {{ nounOf(host.round?.type).this }}.</p><div v-for="answer in host.answers" :key="answer.id" class="stack"><strong>{{ answer.player_name }}</strong><img v-if="answer.payload?.image" :src="answer.payload.image" alt="Tekening" class="rounded" style="max-width:100%;background:#0b0f1a" /><pre v-else>{{ JSON.stringify(answer.payload) }}</pre><label>Punten voor {{ answer.player_name }}<input v-model.number="answerScores[answer.id]" type="number" step="any" @change="grade(answer)" /></label><div v-if="(host.round?.type === 'general' && host.question?.payload?.kind === 'open')" class="row"><Button @click="grade(answer, host.question.payload.points ?? 10)">Goedkeuren</Button><Button @click="grade(answer, 0)">Afkeuren</Button></div></div></template></Card>
          <Card class="stack"><h2>Deelnemers en punten</h2><div v-for="player in host.players" :key="player.id" class="stack"><strong>{{ player.name }} — {{ host.scores.find((s: any) => s.player_id === player.id)?.score || 0 }} punten</strong><label>Puntencorrectie voor {{ player.name }}<input v-model.number="corrections[player.id]" type="number" step="any" /></label><div class="row"><Button :disabled="busy || !Number.isFinite(corrections[player.id])" @click="act('adjust', { player_id: player.id, points: corrections[player.id], reason: 'Handmatige correctie' }); corrections[player.id] = 0">Correctie toepassen</Button><Button danger @click="confirming = { kind: 'player', id: player.id, name: player.name }">Verwijderen</Button></div></div></Card>
        </div>
      </div>
      <SpotifyPanel v-if="account?.role === 'maker' && host.round?.type !== 'hitster'" />
    </template>
    <Dialog :open="!!confirming" :title="confirming?.kind === 'finish' ? 'Quiz beëindigen?' : 'Deelnemer verwijderen?'" @cancel="confirming = null" @confirm="confirm"><p>{{ confirming?.kind === 'finish' ? 'Antwoorden worden gesloten en de eindstand wordt voor iedereen zichtbaar.' : `Je verwijdert ${confirming?.name} en alle bijbehorende antwoorden en punten uit deze sessie.` }}</p></Dialog>
  </main>
</template>
