<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import { useRoute } from 'vue-router';
import { connect, leave, state, connected } from '../socket';
import { request } from '../api';
import { modes, onBoard, nounOf, capital } from '../modes';
import { themeStyle } from '../themes';
import { grouped } from '../composables/plates';
import { phoneScreen, settle } from '../composables/phoneScreen';
import Countdown from '../components/Countdown.vue';
import Button from '../components/base/Button.vue';
import Field from '../components/base/Field.vue';
import Message from '../components/base/Message.vue';
import Verdict from '../components/pub/Verdict.vue';
import Bubbles from '../components/pub/Bubbles.vue';
import RoundResult from '../components/RoundResult.vue';
import Podium from '../components/Podium.vue';
import LobbyRules from '../components/LobbyRules.vue';
import Outcome from '../modes/hitster/Outcome.vue';
const route = useRoute();
const code = String(route.params.code).toUpperCase();
const session = ref<any>(null), name = ref(''), error = ref(''), busy = ref(false);
const current = computed(() => state.value as any);
const locked = computed(() => !current.value?.question_open || current.value?.phase !== 'question');
const storageKey = 'pq_player_' + code;
// Alleen melden als de verbinding echt wegvalt, niet tijdens het eerste verbinden.
const wasConnected = ref(false), offline = ref(!navigator.onLine);
watch(connected, value => { if (value) wasConnected.value = true; }, { immediate: true });
const lost = computed(() => !!session.value && (offline.value || wasConnected.value && !connected.value));
const network = () => { offline.value = !navigator.onLine; };
const phase = computed(() => current.value?.phase);
const verdict = computed(() => session.value && phase.value === 'reveal' ? current.value?.verdict : null);
// Een speelveldmodus krijgt ook op de telefoon het hele scherm, warm en donker zolang de maker niets koos.
// De telefoon verklapt de uitslag niet voordat het grote scherm de winnaar heeft onthuld.
const suspense = ref(false);
let reveal: ReturnType<typeof setTimeout>;
watch(() => phase.value, now => {
  clearTimeout(reveal);
  suspense.value = now === 'finished';
  if (suspense.value) reveal = setTimeout(() => suspense.value = false, 8500);
}, { immediate: true });
onUnmounted(() => clearTimeout(reveal));
const game = computed(() => !!session.value && phase.value !== 'round_end' && onBoard(current.value));
const colors = computed(() => modes[current.value?.round?.type]?.colors || ['#1a100b', '#2b1b12']);
const people = computed(() => current.value?.round?.config?.people?.length ? current.value.round.config.people : (current.value?.players || []).map((p: any) => p.name));
const style = computed(() => {
  const warm = { backgroundColor: '#1a100b', panelColor: '#2b1b12', textColor: '#fdf1da', accentColor: 'var(--dark-accent)', accentColor2: 'var(--dark-accent2)' };
  if (verdict.value) return themeStyle({ ...warm, backgroundColor: verdict.value.good ? '#14532d' : '#8f1d14', textColor: '#fff' });
  const theme = current.value?.theme;
  if (!session.value || theme?.backgroundImage || theme?.backgroundColor) return themeStyle(session.value ? theme : { ...warm, ...theme });
  return themeStyle({ ...warm, ...(game.value && colors.value[0] !== '#1d0f33' ? { backgroundColor: colors.value[0] } : null), ...theme, backgroundImage: '' });
});
const { root } = phoneScreen(() => style.value, () => [phase.value, current.value?.question?.id, current.value?.question_open, !!current.value?.my_answer]);
async function restore() {
  try {
    const raw = localStorage.getItem(storageKey) || localStorage.getItem('pq_session');
    const stored = raw ? JSON.parse(raw) : null;
    const player = stored?.code?.toUpperCase() === code ? stored : null;
    state.value = await request('GET', `/api/state/${encodeURIComponent(code)}${player?.token ? '?token=' + encodeURIComponent(player.token) : ''}`);
    if (player && state.value?.me) { session.value = player; connect(code, player.token); }
  } catch (err: any) { error.value = err.message; }
}
async function join() {
  settle(); busy.value = true; error.value = '';
  try {
    session.value = await request('POST', '/api/join', { code, name: name.value.trim() });
    localStorage.setItem(storageKey, JSON.stringify(session.value));
    localStorage.setItem('pq_session', JSON.stringify(session.value));
    state.value = await request('GET', `/api/state/${code}?token=${session.value.token}`);
    connect(code, session.value.token);
  } catch (err: any) { error.value = err.message; }
  finally { busy.value = false; }
}
async function submit(payload: any) {
  settle();
  try { await request('POST', '/api/answer', { token: session.value.token, payload }); error.value = ''; }
  catch (err: any) { error.value = err.message; }
}
onMounted(() => { restore(); window.addEventListener('online', network); window.addEventListener('offline', network); });
onUnmounted(() => { leave(); window.removeEventListener('online', network); window.removeEventListener('offline', network); });
</script>
<template>
  <main ref="root" :class="['phone-root', { game, 'verdict-good': verdict?.good, 'verdict-bad': verdict && !verdict.good }]" :style="style">
  <p v-if="lost" class="phone-lost" role="alert">Verbinding weg. Opnieuw verbinden…</p>
  <div v-if="game" :class="['phone-game', 'mode-' + current.round.type]">
    <header class="row spread">
      <p><strong>{{ capital(nounOf(current.round.type).one) }} {{ current.question_num }} van {{ current.question_count }}</strong><small>{{ session.name }}</small></p>
      <p class="phone-score"><strong>{{ current.me?.score ?? 0 }} {{ current.me?.score === 1 ? 'punt' : 'punten' }}</strong><small v-if="current.hitster_target">{{ current.timeline.length }}/{{ current.hitster_target }} platen</small></p>
    </header>
    <Countdown v-if="!verdict" :state="current" />
    <Message v-if="error" error>{{ error }}</Message>
    <Verdict v-if="verdict" :verdict="verdict" :icon="current.penalty?.wrongIcon">
      <img v-if="current.sketch?.image" class="verdict-drawing" :src="current.sketch.image" alt="De tekening" />
      <p v-if="current.sketch">{{ current.sketch.winners?.length ? 'Geraden! De host neemt een shotje.' : 'Niet geraden! Iedereen neemt een shotje.' }}</p>
      <p v-if="current.round.type === 'hitster'">{{ current.timeline.some((card: any) => card.q === current.question.id) ? 'De groep heeft de kaart verdiend.' : 'De groep krijgt de kaart niet.' }}</p>
      <Bubbles v-if="current.plaat?.answers" :items="grouped(current.plaat.answers)" />
    </Verdict>
    <component v-else :is="modes[current.round.type].phone" :key="current.question.id" :state="current" :question="current.question" :locked="locked" :my-answer="current.my_answer" :timeline="current.timeline || []" :people="people" :top10="current.top10" :me-id="session.player_id" :on-submit="submit" />
  </div>
  <div v-else class="page stack phone-page">
    <header class="row spread"><h1>{{ current?.title || 'Meedoen' }}</h1><Countdown :state="current" /></header>
    <Message v-if="error" error>{{ error }}</Message>
    <form v-if="!session" class="card stack" @submit.prevent="join"><img src="/mark.png" alt="" class="join-mark" /><p>Speelcode: <strong>{{ code }}</strong></p><Field v-model="name" :label="current?.team_mode === 'individueel' ? 'Je naam' : 'Teamnaam'" required maxlength="80" autocomplete="off" /><Button primary type="submit" :disabled="busy || !name.trim()">Meedoen</Button></form>
    <template v-else-if="current">
      <p v-if="phase !== 'finished'" class="phone-me"><strong>{{ session.name }}</strong><span>{{ current.me?.score ?? 0 }} {{ current.me?.score === 1 ? 'punt' : 'punten' }}</span></p>
      <template v-if="phase === 'lobby'">
        <div class="stack"><h2>Je doet mee</h2><p>Wacht tot de host de quiz start. {{ current.players.length }} {{ current.players.length === 1 ? 'deelnemer' : 'deelnemers' }} binnen.</p></div>
        <LobbyRules :rules="current.quiz_rules" />
      </template>
      <div v-else-if="phase === 'round_intro'" class="card stack">
        <p>Ronde {{ current.round_idx + 1 }} van {{ current.round_count }}</p>
        <h2>{{ current.round?.title }}</h2>
        <template v-if="current.round?.config?.rules?.length"><h3>Spelregels</h3><ul><li v-for="rule in current.round.config.rules" :key="rule">{{ rule }}</li></ul></template>
      </div>
      <div v-else-if="phase === 'slide'" class="card stack"><h2>{{ current.question?.payload?.title }}</h2><p>{{ current.question?.payload?.text }}</p></div>
      <template v-else-if="phase === 'round_end'">
        <RoundResult :state="current" phone />
        <Outcome v-if="current.hitster_won || current.hitster_lost" :state="current" quiet style="--outro-wait: .6s">
          <p>Jij: +{{ current.round_result?.me?.points ?? 0 }} in deze ronde, {{ current.round_result?.me?.rank }}e van {{ current.players.length }}.</p>
          <p>Wacht op de host.</p>
        </Outcome>
      </template>
      <div v-else-if="phase === 'finished' && suspense" class="card phone-suspense" role="status"><h2>En de winnaar is…</h2><p>Kijk naar het grote scherm.</p></div>
      <template v-else-if="phase === 'scoreboard' || phase === 'finished'">
        <h2 class="phone-title">{{ phase === 'finished' ? 'Einde van de quiz' : 'Tussenstand' }}</h2>
        <template v-for="mine in current.scores.filter((s: any) => s.player_id === session.player_id)" :key="mine.player_id">
          <p class="phone-rank"><strong>{{ mine.rank }}e</strong><span>{{ mine.score }} {{ mine.score === 1 ? 'punt' : 'punten' }}</span></p>
          <p v-if="phase === 'finished' && mine.rank <= 3" class="phone-give">Jij mag {{ 4 - mine.rank }} {{ mine.rank === 3 ? 'shotje' : 'shotjes' }} uitdelen!</p>
          <p v-else-if="phase === 'finished'" class="phone-thanks">Dank voor het meespelen!</p>
        </template>
        <Podium :scores="current.scores" :final="phase === 'finished'" :me-id="session.player_id" phone />
        <p v-if="phase === 'scoreboard'" class="phone-thanks" role="status">Wacht op de host.</p>
      </template>
      <div v-else class="card"><p>Wacht op de volgende stap.</p></div>
    </template>
  </div></main>
</template>
