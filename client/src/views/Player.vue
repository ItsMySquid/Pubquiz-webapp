<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { connect, leave, state, connected } from '../socket';
import { request } from '../api';
import { modes } from '../modes';
import { themeStyle, safeMedia } from '../themes';
import Countdown from '../components/Countdown.vue';
import Penalty from '../components/Penalty.vue';
import Button from '../components/base/Button.vue';
import Field from '../components/base/Field.vue';
import Message from '../components/base/Message.vue';
const route = useRoute(), router = useRouter();
const code = String(route.params.code).toUpperCase();
const session = ref<any>(null), name = ref(''), error = ref(''), busy = ref(false);
const current = computed(() => state.value as any);
const locked = computed(() => !current.value?.question_open || current.value?.phase !== 'question');
const storageKey = 'pq_player_' + code;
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
  <main class="phone-root" :style="themeStyle(current?.theme)"><div class="page stack">
    <header class="row spread"><h1>{{ current?.title || 'Meedoen' }}</h1><Countdown :state="current" /></header>
    <Message v-if="error" error>{{ error }}</Message>
    <form v-if="!session" class="card stack" @submit.prevent="join"><img src="/mark.png" alt="" class="join-mark" /><p>Speelcode: <strong>{{ code }}</strong></p><Field v-model="name" :label="current?.team_mode === 'individueel' ? 'Je naam' : 'Teamnaam'" required maxlength="80" autocomplete="off" /><Button primary type="submit" :disabled="busy || !name.trim()">Meedoen</Button></form>
    <template v-else-if="current"><div class="row spread"><strong>{{ session.name }}</strong><Button @click="switchPlayer">wissel</Button></div><small>{{ connected ? 'Verbonden' : 'Verbinding herstellen…' }}</small>
      <div v-if="current.phase === 'lobby'" class="card stack"><h2>Je doet mee</h2><p>Wacht tot de host de quiz start.</p><p>{{ current.players.length }} deelnemers</p></div>
      <div v-else-if="current.phase === 'round_intro'" class="card stack">
        <p>Ronde {{ current.round_idx + 1 }} van {{ current.round_count }}</p>
        <h2>{{ current.round?.title }}</h2>
        <template v-if="current.round?.config?.rules?.length"><h3>Spelregels</h3><ul><li v-for="rule in current.round.config.rules" :key="rule">{{ rule }}</li></ul></template>
      </div>
      <div v-else-if="current.phase === 'slide'" class="card stack"><h2>{{ current.question?.payload?.title }}</h2><p>{{ current.question?.payload?.text }}</p><video v-if="safeMedia(current.question?.payload?.video)" :src="current.question.payload.video" controls playsinline /><img v-else-if="safeMedia(current.question?.payload?.image)" :src="current.question.payload.image" alt="" /></div>
      <div v-else-if="['question', 'reveal'].includes(current.phase) && current.question" class="card stack"><p>{{ current.round?.title }} · Vraag {{ current.question_num || current.question_idx + 1 }} van {{ current.question_count }}</p><component :is="modes[current.round?.type]?.phone" :key="current.question.id" :question="current.question" :players="current.players" :people="current.round?.config?.people?.length ? current.round.config.people : current.players.map((p: any) => p.name)" :locked="locked" :submitted="!!current.my_answer" :my-answer="current.my_answer" :timeline="current.timeline || []" :target="current.hitster_target" :top10="current.top10" :meme="current.meme" :me-id="session.player_id" :on-submit="submit" /><p v-if="current.phase === 'reveal' && current.my_answer">Punten voor deze vraag: {{ current.my_answer.score ?? 'nog te beoordelen' }}</p></div>
      <div v-else-if="['scoreboard', 'finished'].includes(current.phase)" class="card stack"><h2>{{ current.phase === 'finished' ? 'Eindstand' : 'Tussenstand' }}</h2><ol><li v-for="score in current.scores" :key="score.player_id">{{ score.rank }}. {{ score.name }}: {{ score.score }} punten</li></ol></div>
      <div v-else class="card"><h2>Einde ronde</h2><p>Wacht op de volgende stap.</p></div>
      <Penalty :penalty="current.penalty" />
    </template>
  </div></main>
</template>
