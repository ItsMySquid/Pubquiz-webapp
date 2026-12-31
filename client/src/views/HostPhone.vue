<script setup lang="ts">
// Hostbediening voor op de telefoon: een grote knop voor de volgende stap, met alleen wat je nu moet beoordelen.
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { request, account } from '../api';
import { modes, nounOf } from '../modes';
import MemeImage from '../modes/meme/MemeImage.vue';
import SpotifyPanel from '../components/SpotifyPanel.vue';

type Step = { text: string; action?: string; body?: any };
const id = String(useRoute().params.sessie);
const host = ref<any>(null), busy = ref(false), error = ref(''), chosen = ref<number[]>([]);
let timer: ReturnType<typeof setInterval>, loading = false;

async function load() {
  if (loading) return;
  loading = true;
  try { host.value = await request('GET', '/api/admin/session/' + id); error.value = ''; }
  catch (err: any) { error.value = err.message; }
  finally { loading = false; }
}
async function act(action: string, body: any = {}) {
  if (busy.value) return;
  busy.value = true; error.value = '';
  try { await request('POST', `/api/admin/session/${id}/${action}`, body); await load(); }
  catch (err: any) { error.value = err.message; }
  // De knoptekst verandert onder je vinger: even wachten voorkomt dat een dubbele tik een stap overslaat.
  finally { setTimeout(() => busy.value = false, 600); }
}
async function grade(answer: any, score: number) {
  try { await request('PUT', `/api/admin/answer/${answer.id}`, { score }); await load(); }
  catch (err: any) { error.value = err.message; }
}

const state = computed(() => host.value?.state || {});
const type = computed(() => host.value?.round?.type);
const phase = computed(() => host.value?.phase);
const question = computed(() => host.value?.question);
const open = computed(() => phase.value === 'question' && !!state.value.question_open);
const top10 = computed(() => state.value.top10);
const sketch = computed(() => state.value.sketch || { stage: 'pick' });
const meme = computed(() => state.value.meme || { stage: 'make' });
const playing = computed(() => ['question', 'reveal'].includes(phase.value) && !!question.value);
const points = computed(() => question.value?.payload?.points ?? 10);

// Raad de plaat en tekenen: gelijke antwoorden staan er een keer en beoordeel je in een tik.
const judged = computed(() => playing.value && !open.value && (type.value === 'plaat' || type.value === 'tekenen' && sketch.value.stage === 'guess'));
const groups = computed(() => {
  const map = new Map<string, any>();
  for (const answer of host.value?.answers || []) {
    const text = String(answer.payload?.text || '');
    const key = text.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').trim() || text;
    const group = map.get(key) || map.set(key, { key, text, ids: [], names: [], scores: [] }).get(key);
    group.ids.push(answer.id); group.names.push(answer.player_name); group.scores.push(answer.score);
  }
  return [...map.values()].map(g => ({ ...g, good: g.scores.every((s: number | null) => s !== null && s > 0), bad: g.scores.every((s: number | null) => s === 0) }));
});
const unjudged = computed<number[]>(() => (host.value?.answers || []).filter((a: any) => a.score === null).map((a: any) => a.id));
const open_answers = computed(() => type.value === 'general' && question.value?.payload?.kind === 'open' && phase.value === 'reveal');

// Meme: aangevinkte winnaars blijven staan bij het verversen.
watch(() => `${question.value?.id}:${(host.value?.answers || []).filter((a: any) => a.score > 0).map((a: any) => a.id).join()}`, () => {
  chosen.value = (host.value?.answers || []).filter((a: any) => a.score > 0).map((a: any) => a.id);
}, { immediate: true });
const entries = computed<any[]>(() => (meme.value.entries || []).map((entry: any) => ({ ...entry, name: host.value.answers.find((a: any) => a.id === entry.id)?.player_name })));

// Wat de grote knop nu doet. Zonder actie is er iets anders aan de beurt (iemand raadt, tekent of jij beoordeelt).
const step = computed<Step>(() => {
  if (!host.value) return { text: 'Laden…' };
  const words = modes[type.value]?.hostLabels;
  if (host.value.status === 'finished') return { text: 'Quiz afgelopen' };
  if (host.value.status === 'lobby') return { text: 'Quiz starten', action: 'start' };
  if (phase.value === 'round_intro') return { text: words?.intro || 'Eerste vraag tonen', action: 'next' };
  if (!playing.value) return { text: 'Verder', action: 'next' };
  if (type.value === 'top10' && phase.value === 'question' && top10.value) {
    if (top10.value.pending) return { text: 'Beoordeel de gok' };
    if (top10.value.done) return { text: 'Lijst onthullen', action: 'reveal' };
    return { text: `${top10.value.order.find((p: any) => p.id === top10.value.turn_player_id)?.name || 'Iemand'} is aan de beurt` };
  }
  if (type.value === 'tekenen' && phase.value === 'question') {
    if (sketch.value.stage === 'pick') return { text: 'Tekenen starten', action: 'mode/start', body: { text: question.value.payload.text } };
    if (sketch.value.stage === 'draw') return open.value ? { text: `${sketch.value.drawer?.name || 'Iemand'} tekent` } : { text: 'Tekenen opnieuw starten', action: 'mode/start', body: { text: sketch.value.assignment || question.value.payload.text } };
    if (open.value) return { text: 'Raden sluiten', action: 'close' };
    return unjudged.value.length ? { text: `Nog ${unjudged.value.length} beoordelen` } : { text: 'Uitslag publiceren', action: 'mode/publish' };
  }
  if (type.value === 'meme') {
    if (open.value) return { text: 'Inzendingen sluiten', action: 'close' };
    if (phase.value === 'reveal') return { text: 'Verder', action: 'next' };
    if (!host.value.answers.length) return { text: 'Geen memes, doorgaan', action: 'mode/award', body: { answer_ids: [] } };
    if (meme.value.stage === 'make') return { text: 'Presentatie starten', action: 'mode/show', body: { idx: 0 } };
    if (meme.value.stage === 'present') return meme.value.idx < entries.value.length - 1
      ? { text: `Volgende meme (${meme.value.idx + 1} van ${entries.value.length})`, action: 'mode/show', body: { idx: meme.value.idx + 1 } }
      : { text: 'Naar het overzicht', action: 'mode/overview' };
    return { text: chosen.value.length ? `Punten toekennen (${points.value})` : 'Geen punten, doorgaan', action: 'mode/award', body: { answer_ids: chosen.value } };
  }
  if (type.value === 'plaat') {
    if (open.value) return { text: 'Inzendingen sluiten', action: 'close' };
    if (phase.value === 'question') return { text: 'Foto onthullen', action: 'reveal' };
    if (!state.value.plaat?.published) return unjudged.value.length ? { text: `Nog ${unjudged.value.length} beoordelen` } : { text: 'Uitslag tonen', action: 'mode/publish' };
    return { text: 'Verder', action: 'next' };
  }
  if (phase.value === 'question' && question.value.payload?.kind !== 'slide') return open.value
    ? { text: words?.close || 'Antwoorden sluiten', action: 'close' }
    : { text: words?.reveal || 'Antwoord onthullen', action: 'reveal' };
  return { text: 'Verder', action: 'next' };
});

const count = computed(() => {
  if (!playing.value || type.value === 'top10' || type.value === 'tekenen' && sketch.value.stage !== 'guess') return '';
  return `${host.value.answers.length} van ${host.value.players.length - (type.value === 'tekenen' ? 1 : 0)} binnen`;
});
const solution = computed(() => {
  const q = question.value, a = q?.answer;
  if (!a || !playing.value || type.value === 'top10' || type.value === 'moments') return '';
  if (type.value === 'tekenen') return sketch.value.assignment || q.payload.text;
  if (type.value === 'funda') return '€ ' + Number(q.payload.options ? q.payload.options[a.choice] : a.price).toLocaleString('nl-NL');
  if (type.value === 'quotes') return a.sender;
  if (type.value === 'hitster') return `${a.year}: ${a.title}, ${a.artist}`;
  if (type.value === 'locatie') return a.name || '';
  if (['mc', 'boolean'].includes(q.payload.kind)) return q.payload.options?.[a.choice];
  return a.text || '';
});

onMounted(() => { load(); timer = setInterval(load, 1000); });
onUnmounted(() => clearInterval(timer));
</script>

<template>
  <main class="hp">
    <header>
      <strong>{{ host?.round?.title || host?.title || 'Hostbediening' }}</strong>
      <span v-if="playing">{{ nounOf(type).one || 'vraag' }} {{ state.question_num }}/{{ state.question_count }}</span>
      <RouterLink :to="'/host/' + id">Volledig</RouterLink>
    </header>
    <p v-if="error" class="hp-error" role="alert">{{ error }}</p>

    <div v-if="host" class="hp-body">
      <p v-if="count" class="hp-count" role="status">{{ count }}</p>
      <p v-if="solution" class="hp-solution">Antwoord: <strong>{{ solution }}</strong></p>
      <SpotifyPanel v-if="account?.role === 'maker' && type === 'hitster' && playing" :session-id="id" :refresh="question?.id" />

      <template v-if="type === 'top10' && phase === 'question' && top10?.pending">
        <p class="hp-guess"><small>{{ top10.pending.name }} gokt</small>{{ top10.pending.guess }}</p>
        <button type="button" class="hp-wrong" :disabled="busy" @click="act('mode/judge', { action: 'reject' })">✗ Fout: leven eraf</button>
        <button v-for="item in (question.answer.items || []).filter((i: any) => !top10.found.some((f: any) => f.rank === i.rank))" :key="item.rank" type="button" class="hp-choice" :disabled="busy" @click="act('mode/judge', { action: 'approve', rank: item.rank })">✓ {{ item.rank }}. {{ item.text }}</button>
      </template>

      <template v-else-if="type === 'tekenen' && phase === 'question' && sketch.stage !== 'guess'">
        <p class="hp-guess"><small>Tekenaar</small>{{ sketch.drawer?.name || 'nog niemand' }}</p>
        <div class="hp-small"><button type="button" :disabled="busy || host.players.length < 2" @click="act('mode/other')">Andere tekenaar</button><button type="button" :disabled="busy" @click="act('mode/skip')">Overslaan</button></div>
      </template>

      <template v-if="judged">
        <img v-if="type === 'tekenen' && sketch.image" class="hp-image" :src="sketch.image" alt="De tekening" />
        <ul class="hp-list">
          <li v-for="group in groups" :key="group.key">
            <div><strong>{{ group.text }}</strong><small>{{ group.names.length > 1 ? group.names.length + '×' : group.names[0] }}</small></div>
            <button type="button" class="judge good" :aria-pressed="group.good" :aria-label="'Goed: ' + group.text" @click="act('mode/judge', { answer_ids: group.ids, good: true })">✓</button>
            <button type="button" class="judge bad" :aria-pressed="group.bad" :aria-label="'Fout: ' + group.text" @click="act('mode/judge', { answer_ids: group.ids, good: false })">✗</button>
          </li>
        </ul>
        <button v-if="unjudged.length" type="button" class="hp-choice" :disabled="busy" @click="act('mode/judge', { answer_ids: unjudged, good: false })">Rest is fout ({{ unjudged.length }})</button>
      </template>

      <ul v-if="open_answers" class="hp-list">
        <li v-for="answer in host.answers" :key="answer.id">
          <div><strong>{{ answer.payload.text }}</strong><small>{{ answer.player_name }}</small></div>
          <button type="button" class="judge good" :aria-pressed="answer.score > 0" :aria-label="'Goed: ' + answer.player_name" @click="grade(answer, points)">✓</button>
          <button type="button" class="judge bad" :aria-pressed="!(answer.score > 0)" :aria-label="'Fout: ' + answer.player_name" @click="grade(answer, 0)">✗</button>
        </li>
      </ul>

      <ul v-if="type === 'meme' && playing && !open && (meme.stage === 'overview' || phase === 'reveal')" class="hp-memes">
        <li v-for="entry in entries" :key="entry.id"><label><MemeImage :src="question.payload.image" :top="entry.top" :bottom="entry.bottom" /><span><input v-model="chosen" type="checkbox" :value="entry.id" /> {{ entry.name }}</span></label></li>
      </ul>
      <button v-if="type === 'meme' && phase === 'reveal'" type="button" class="hp-choice" :disabled="busy" @click="act('mode/award', { answer_ids: chosen })">Toekenning aanpassen</button>
      <button v-if="type === 'meme' && meme.stage === 'present' && meme.idx > 0 && phase === 'question'" type="button" class="hp-choice" :disabled="busy" @click="act('mode/show', { idx: meme.idx - 1 })">Vorige meme</button>
    </div>

    <footer v-if="host">
      <div class="hp-small">
        <button v-if="open && host.question_deadline" type="button" :disabled="busy" @click="act('extend')">+15 sec</button>
        <button v-if="host.status !== 'lobby' && host.status !== 'finished' && phase !== 'scoreboard'" type="button" :disabled="busy" @click="act('scoreboard')">Stand tonen</button>
      </div>
      <button type="button" class="hp-next" :disabled="busy || !step.action" @click="step.action && act(step.action, step.body)">{{ step.text }}</button>
    </footer>
  </main>
</template>

<style>
.hp { min-height: 100dvh; display: flex; flex-direction: column; background: var(--bg, #f5f4f2); }
.hp header { display: flex; align-items: center; gap: .75rem; padding: .75rem 1rem; border-bottom: 1px solid var(--border); }
.hp header strong { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 1.1rem; }
.hp-body { flex: 1; display: flex; flex-direction: column; gap: .6rem; padding: .75rem 1rem 1rem; }
.hp-body p { margin: 0; }
.hp-body > * { min-width: 0; max-width: 100%; }
.hp code { overflow-wrap: anywhere; }
.hp-error { margin: 0; padding: .5rem 1rem; background: #fee2e2; color: #991b1b; }
.hp-count { font-size: 1.6rem; font-weight: 800; }
.hp-solution, .hp-guess { overflow-wrap: anywhere; }
.hp-guess { font-size: 1.8rem; font-weight: 800; }
.hp-guess small { display: block; font-size: .9rem; font-weight: 400; opacity: .7; }
.hp button { font: inherit; font-weight: 700; min-height: 2.9rem; border: 1px solid var(--border); border-radius: var(--radius); background: #fff; color: #1a1a1a; cursor: pointer; touch-action: manipulation; }
.hp button:disabled { opacity: .5; cursor: default; }
.hp .hp-choice { padding: .4rem .8rem; text-align: left; }
.hp .hp-wrong { background: #b91c1c; border-color: #b91c1c; color: #fff; }
.hp-list, .hp-memes { list-style: none; margin: 0; padding: 0; }
.hp-list li { display: flex; align-items: center; gap: .5rem; padding: .4rem 0; border-top: 1px solid var(--border); }
.hp-list li > div { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.hp-list small { display: block; opacity: .65; }
.hp .judge { width: 3rem; height: 3rem; }
.hp .judge.good[aria-pressed=true] { background: #15803d; border-color: #15803d; color: #fff; }
.hp .judge.bad[aria-pressed=true] { background: #b91c1c; border-color: #b91c1c; color: #fff; }
.hp-image { width: 100%; max-height: 12rem; object-fit: contain; background: #fff; border-radius: 8px; }
.hp-memes { display: grid; grid-template-columns: 1fr 1fr; gap: .6rem; }
.hp-memes label span { display: flex; align-items: center; gap: .4rem; }
.hp footer { position: sticky; bottom: 0; display: flex; flex-direction: column; gap: .5rem; padding: .6rem 1rem calc(.6rem + env(safe-area-inset-bottom)); background: var(--bg, #f5f4f2); border-top: 1px solid var(--border); }
.hp-small { display: flex; gap: .5rem; }
.hp-small button { flex: 1; }
.hp .hp-next { min-height: 4.5rem; font-size: 1.35rem; background: var(--brand, #c7360a); border-color: var(--brand, #c7360a); color: #fff; }
.hp .hp-next:disabled { background: #d6d3d1; border-color: #d6d3d1; color: #44403c; opacity: 1; }
</style>
