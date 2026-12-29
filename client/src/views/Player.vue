<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { connect, leave, state, connected } from '../socket';
import { request } from '../api';
import { modes, onBoard, nounOf, capital } from '../modes';
import { themeStyle } from '../themes';
import Countdown from '../components/Countdown.vue';
import Button from '../components/base/Button.vue';
import Field from '../components/base/Field.vue';
import Message from '../components/base/Message.vue';
const route = useRoute(), router = useRouter();
const code = String(route.params.code).toUpperCase();
const session = ref<any>(null), name = ref(''), error = ref(''), busy = ref(false);
const current = computed(() => state.value as any);
const locked = computed(() => !current.value?.question_open || current.value?.phase !== 'question');
const storageKey = 'pq_player_' + code;
// Een speelveldmodus krijgt ook op de telefoon het hele scherm, warm en donker zolang de maker niets koos.
const game = computed(() => !!session.value && onBoard(current.value));
const colors = computed(() => modes[current.value?.round?.type]?.colors || ['#1a100b', '#2b1b12']);
const people = computed(() => current.value?.round?.config?.people?.length ? current.value.round.config.people : (current.value?.players || []).map((p: any) => p.name));
const style = computed(() => {
  const theme = current.value?.theme;
  return themeStyle(game.value && !theme?.backgroundImage && !theme?.backgroundColor ? { backgroundColor: colors.value[0] === '#1d0f33' ? '#1a100b' : colors.value[0], panelColor: '#2b1b12', textColor: '#fdf1da', accentColor: 'var(--dark-accent)', accentColor2: 'var(--dark-accent2)', ...theme, backgroundImage: '' } : theme);
});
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
  busy.value = true; error.value = '';
  try {
    session.value = await request('POST', '/api/join', { code, name: name.value.trim() });
    localStorage.setItem(storageKey, JSON.stringify(session.value));
    localStorage.setItem('pq_session', JSON.stringify(session.value));
    state.value = await request('GET', `/api/state/${code}?token=${session.value.token}`);
    connect(code, session.value.token);
  } catch (err: any) { error.value = err.message; }
  finally { busy.value = false; }
}
function switchPlayer() {
  localStorage.removeItem(storageKey); localStorage.removeItem('pq_session'); sessionStorage.removeItem('pq_joined');
  leave(); session.value = null; router.replace('/');
}
async function submit(payload: any) {
  try { await request('POST', '/api/answer', { token: session.value.token, payload }); error.value = ''; }
  catch (err: any) { error.value = err.message; }
}
onMounted(restore);
onUnmounted(leave);
</script>
<template>
  <main :class="['phone-root', { game }]" :style="style">
  <div v-if="game" :class="['phone-game', 'mode-' + current.round.type]">
    <header class="row spread">
      <p><strong>{{ capital(nounOf(current.round.type).one) }} {{ current.question_num }} van {{ current.question_count }}</strong><small>{{ session.name }}</small></p>
      <p class="phone-score"><strong>{{ current.me?.score ?? 0 }} {{ current.me?.score === 1 ? 'punt' : 'punten' }}</strong><small v-if="current.hitster_target">{{ current.timeline.length }}/{{ current.hitster_target }} platen</small><button type="button" @click="switchPlayer">wissel</button></p>
    </header>
    <Countdown :state="current" />
    <small v-if="!connected" role="status">Verbinding herstellen…</small>
    <Message v-if="error" error>{{ error }}</Message>
    <component :is="modes[current.round.type].phone" :key="current.question.id" :state="current" :question="current.question" :locked="locked" :my-answer="current.my_answer" :timeline="current.timeline || []" :people="people" :top10="current.top10" :me-id="session.player_id" :on-submit="submit" />
  </div>
  <div v-else class="page stack">
    <header class="row spread"><h1>{{ current?.title || 'Meedoen' }}</h1><Countdown :state="current" /></header>
    <Message v-if="error" error>{{ error }}</Message>
    <form v-if="!session" class="card stack" @submit.prevent="join"><img src="/mark.png" alt="" class="join-mark" /><p>Speelcode: <strong>{{ code }}</strong></p><Field v-model="name" :label="current?.team_mode === 'individueel' ? 'Je naam' : 'Teamnaam'" required maxlength="80" autocomplete="off" /><Button primary type="submit" :disabled="busy || !name.trim()">Meedoen</Button></form>
    <template v-else-if="current"><div class="row spread"><p><strong>{{ session.name }}</strong><br />{{ current.me?.score ?? 0 }} {{ current.me?.score === 1 ? 'punt' : 'punten' }}</p><Button @click="switchPlayer">wissel</Button></div><small>{{ connected ? 'Verbonden' : 'Verbinding herstellen…' }}</small>
      <div v-if="current.phase === 'lobby'" class="card stack"><h2>Je doet mee</h2><p>Wacht tot de host de quiz start.</p><p>{{ current.players.length }} deelnemers</p></div>
      <div v-else-if="current.phase === 'round_intro'" class="card stack">
        <p>Ronde {{ current.round_idx + 1 }} van {{ current.round_count }}</p>
        <h2>{{ current.round?.title }}</h2>
        <template v-if="current.round?.config?.rules?.length"><h3>Spelregels</h3><ul><li v-for="rule in current.round.config.rules" :key="rule">{{ rule }}</li></ul></template>
      </div>
      <div v-else-if="current.phase === 'slide'" class="card stack"><h2>{{ current.question?.payload?.title }}</h2><p>{{ current.question?.payload?.text }}</p></div>
      <div v-else-if="['question', 'reveal'].includes(current.phase) && current.question" class="card stack"><p>{{ current.round?.title }} · Vraag {{ current.question_num || current.question_idx + 1 }} van {{ current.question_count }}</p><component :is="modes[current.round?.type]?.phone" :key="current.question.id" :question="current.question" :players="current.players" :people="people" :locked="locked" :submitted="!!current.my_answer" :my-answer="current.my_answer" :timeline="current.timeline || []" :target="current.hitster_target" :top10="current.top10" :meme="current.meme" :me-id="session.player_id" :on-submit="submit" /><p v-if="current.phase === 'reveal' && current.my_answer">Punten voor deze vraag: {{ current.my_answer.score ?? 'nog te beoordelen' }}</p></div>
      <div v-else-if="['scoreboard', 'finished'].includes(current.phase)" class="card stack"><h2>{{ current.phase === 'finished' ? 'Eindstand' : 'Tussenstand' }}</h2><ol><li v-for="score in current.scores" :key="score.player_id">{{ score.rank }}. {{ score.name }}: {{ score.score }} punten</li></ol></div>
      <div v-else class="card"><h2>Einde ronde</h2><p>Wacht op de volgende stap.</p></div>
    </template>
  </div></main>
</template>
