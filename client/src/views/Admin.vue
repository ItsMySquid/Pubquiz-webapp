<script setup lang="ts">
import { ref, onMounted, computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '../api';
import { connect, state } from '../socket';
import { ROUND_TYPES } from '../types';
import type { AdminQuiz, AdminRound } from '../types';
import QuestionForm from '../components/QuestionForm.vue';
import Scoreboard from '../components/Scoreboard.vue';
import { DEFAULT_RULES } from '../rounds/rules';

const route = useRoute();
const id = +route.params.id;
const quiz = ref<AdminQuiz | null>(null);
const tab = ref<'build' | 'live' | 'players'>('build');
const err = ref('');
const selRound = ref<number | null>(null);
const openQ = ref<number | null>(null);
const answers = ref<any[]>([]);
const newType = ref('general');

async function load() {
  try { quiz.value = await api.admin.quiz(id); } catch (e: any) { err.value = e.message; }
}
onMounted(async () => { await load(); if (quiz.value) connect(quiz.value.code); });
watch(state, () => load()); // live updates
const act = async (a: string, d?: any) => { err.value = ''; try { await api.admin.act(id, a, d); await load(); } catch (e: any) { err.value = e.message; } };
const busy = ref(false);
async function run(a: string, d?: any) {
  if (busy.value) return;
  busy.value = true; err.value = '';
  try { await api.admin.act(id, a, d); await load(); }
  catch (e: any) { err.value = e.message; }
  finally { busy.value = false; }
}
function onReset() {
  if (window.confirm('Quiz resetten? Alle antwoorden, scores en tijdlijnen worden gewist. Spelers blijven.')) run('reset');
}
function onFinish() {
  if (window.confirm('Quiz beëindigen? De eindstand wordt getoond.')) run('finish');
}
const round = computed<AdminRound | null>(() => quiz.value?.rounds.find(r => r.id === selRound.value) ?? null);

async function addRound() {
  const t = ROUND_TYPES.find(t => t.value === newType.value)!;
  await api.admin.addRound(id, newType.value, t.label, { rules: [...(DEFAULT_RULES[newType.value] || [])] }); await load();
}
async function saveQ(qid: number | 'new', data: any, roundId: number) {
  if (qid === 'new') await api.admin.addQuestion(roundId, data.payload, data.answer);
  else await api.admin.updateQuestion(qid, data);
  await load();
}
async function viewAnswers(qid: number) { answers.value = await api.admin.answers(qid); openQ.value = qid; }
async function setScore(aid: number, score: number) { await api.admin.setAnswerScore(aid, score); answers.value = await api.admin.answers(openQ.value!); await load(); }
async function adjust(pid: number, pts: number, reason: string) { await api.admin.adjust(id, pid, pts, reason); await load(); }

const curQ = computed(() => quiz.value?.rounds[quiz.value.round_idx]?.questions[quiz.value.question_idx]);
const nextLabel = computed(() => {
  const q = quiz.value; if (!q) return 'Volgende';
  if (q.status === 'draft' || q.status === 'lobby') return '▶ Start quiz';
  if (q.phase === 'round_intro') return '▶ Start vragen';
  if (q.phase === 'question' && q.question_open) return '⏸ Sluit antwoorden';
  if (q.phase === 'question') return '💡 Onthul antwoord';
  if (q.phase === 'reveal') return '➡ Volgende vraag';
  if (q.phase === 'round_end' || q.phase === 'scoreboard') return '➡ Volgende ronde';
  return '➡';
});
const adj = ref<Record<number, { pts: number | null; reason: string }>>({});

// Spotify
const spot = ref<any>(null); const spotCid = ref('');
async function loadSpot() { try { spot.value = await api.admin.spotify.get(); } catch { spot.value = null; } }
onMounted(loadSpot);
async function saveCid() { await api.admin.spotify.setClientId(spotCid.value); await loadSpot(); }
async function pickDevice(e: Event) {
  const id = (e.target as HTMLSelectElement).value;
  const d = spot.value.devices.find((x: any) => x.id === id);
  await api.admin.spotify.setDevice(id, d?.name); await loadSpot();
}
</script>

<template>
  <div class="min-h-full p-4 lg:p-8 bg-[radial-gradient(ellipse_at_top,#1e2340,#0d0f1a)]">
    <div v-if="quiz" class="max-w-5xl mx-auto">
      <div class="flex flex-wrap items-center gap-3 mb-6">
        <h1 class="text-3xl font-black text-neon">{{ quiz.title }}</h1>
        <span class="px-3 py-1 rounded-full bg-panel2 text-cyan font-bold">{{ quiz.code }}</span>
        <span class="text-white/40 text-sm">{{ quiz.status }} / {{ quiz.phase }}</span>
        <a :href="`/display/${quiz.code}`" target="_blank" class="ml-auto px-4 py-2 rounded-lg bg-cyan/20 text-cyan text-sm font-bold">🖥 Publieksscherm</a>
        <a :href="`/play/${quiz.code}`" target="_blank" class="px-4 py-2 rounded-lg bg-pink/20 text-pink text-sm font-bold">📱 Spelerslink</a>
      </div>
      <p v-if="err" class="mb-3 text-pink text-sm">{{ err }}</p>

      <div class="flex gap-2 mb-6">
        <button v-for="t in [['build', '🛠 Opbouw'], ['live', '🎮 Live'], ['players', '👥 Spelers & scores']]" :key="t[0]"
          @click="tab = t[0] as any"
          :class="['px-4 py-2 rounded-lg font-bold text-sm', tab === t[0] ? 'bg-neon text-ink' : 'bg-panel border border-white/10']">{{ t[1] }}</button>
      </div>

      <!-- BUILD -->
      <div v-if="tab === 'build'">
        <input :value="quiz.title" @change="api.admin.updateQuiz(id, { title: ($event.target as HTMLInputElement).value })"
          class="w-full mb-4 px-4 py-2 rounded-lg bg-panel border border-white/10 text-lg font-bold" />
        <div class="flex gap-2 mb-4">
          <select v-model="newType" class="px-3 py-2 rounded-lg bg-panel border border-white/10">
            <option v-for="t in ROUND_TYPES" :key="t.value" :value="t.value">{{ t.label }}</option>
          </select>
          <button @click="addRound" class="px-4 py-2 rounded-lg bg-neon text-ink font-bold">+ Ronde</button>
        </div>
        <div class="grid md:grid-cols-[260px_1fr] gap-4">
          <div class="space-y-2">
            <div v-for="(r, i) in quiz.rounds" :key="r.id" @click="selRound = r.id"
              :class="['p-3 rounded-xl border cursor-pointer', selRound === r.id ? 'border-neon bg-neon/10' : 'border-white/10 bg-panel']">
              <p class="font-bold">{{ i + 1 }}. {{ r.title }}</p>
              <p class="text-xs text-white/40">{{ r.type }} · {{ r.questions.length }} vragen</p>
            </div>
          </div>
          <div v-if="round">
            <div class="flex gap-2 mb-3">
              <input v-model="round.title" @change="api.admin.updateRound(round.id, { title: round.title, config: round.config })"
                class="flex-1 px-3 py-2 rounded-lg bg-panel border border-white/10 font-bold" />
              <button @click="api.admin.deleteRound(round.id).then(load); selRound = null" class="px-3 rounded-lg bg-pink/20 text-pink">🗑</button>
            </div>
            <div class="mb-3">
              <div class="flex items-center gap-2 mb-1">
                <span class="text-xs text-white/40">Regels (na 3 sec zichtbaar):</span>
                <button @click="(round.config.rules ||= []).push('')" class="w-6 h-6 rounded-md bg-neon text-ink font-black text-sm leading-none">+</button>
              </div>
              <div v-for="(_, i) in (round.config.rules = typeof round.config.rules === 'string' ? (round.config.rules ? [round.config.rules] : []) : (round.config.rules || []))" :key="i" class="flex gap-1 mb-1">
                <input v-model="round.config.rules[i]" @change="api.admin.updateRound(round.id, { title: round.title, config: round.config })"
                  :placeholder="'Regel ' + (i + 1) + ' — leeg = standaardtekst'"
                  class="flex-1 px-3 py-1.5 rounded-lg bg-panel border border-white/10 text-sm" />
                <button @click="round.config.rules.splice(i, 1); api.admin.updateRound(round.id, { title: round.title, config: round.config })"
                  class="w-6 text-pink">×</button>
              </div>
            </div>
            <div class="mb-1"></div>
            <div class="space-y-2">
              <div v-for="(q, qi) in round.questions" :key="q.id" class="rounded-xl bg-panel border border-white/10">
                <div class="p-3 flex items-center gap-2 cursor-pointer" @click="openQ = openQ === q.id ? null : q.id">
                  <span class="text-white/40 w-6">{{ qi + 1 }}</span>
                  <span class="flex-1 truncate">{{ q.payload.text || q.payload.quote || q.payload.title || q.payload.category || q.answer.title || '…' }}</span>
                  <span class="text-xs text-green-300/70 truncate max-w-40">
                    {{ q.answer.choice !== undefined ? 'ABCD'[q.answer.choice] + ': ' + (q.payload.options?.[q.answer.choice] || '') : q.answer.text || q.answer.price || q.answer.year || q.answer.player_id ? '✓' : '' }}
                  </span>
                  <button @click.stop="viewAnswers(q.id)" class="text-xs px-2 py-1 rounded bg-panel2 text-cyan">antwoorden</button>
                </div>
                <div v-if="openQ === q.id" class="p-3 border-t border-white/10">
                  <QuestionForm :type="round.type" :modelValue="{ payload: q.payload, answer: q.answer }" :players="quiz.players" :people="round.config.people"
                    @save="d => { round && saveQ(q.id, d, round.id); openQ = null }"
                    @delete="api.admin.deleteQuestion(q.id).then(load); openQ = null" />
                  <div v-if="answers.length && openQ === q.id" class="mt-4 space-y-1">
                    <p class="text-xs text-white/40 mb-1">Ingezonden antwoorden (score aanpasbaar):</p>
                    <div v-for="an in answers" :key="an.id" class="flex items-center gap-2 text-sm p-2 rounded bg-panel2">
                      <span class="w-24 truncate">{{ an.player_name }}</span>
                      <span class="flex-1 truncate text-white/60">{{ JSON.stringify(an.payload) }}</span>
                      <input type="number" :value="an.score" @change="setScore(an.id, +($event.target as HTMLInputElement).value)"
                        class="w-20 px-2 py-1 rounded bg-panel border border-white/10" />
                    </div>
                  </div>
                </div>
              </div>
              <div v-if="openQ === -1" class="p-3 rounded-xl bg-panel border border-neon/30">
                <QuestionForm :type="round.type" :modelValue="{ payload: {}, answer: {} }" :players="quiz.players" :people="round.config.people"
                  @save="d => { round && saveQ('new', d, round.id); openQ = null }" @delete="openQ = null" />
              </div>
              <button v-else @click="openQ = -1" class="w-full py-2 rounded-xl border border-dashed border-white/20 text-white/60 hover:border-neon/50">+ Vraag toevoegen</button>
            </div>
          </div>
        </div>
      </div>

      <!-- LIVE -->
      <div v-else-if="tab === 'live'" class="space-y-4">
        <div class="flex flex-wrap gap-2 items-center">
          <button @click="run('lobby')" :disabled="busy" class="px-4 py-2 rounded-lg bg-panel border border-white/10 disabled:opacity-40">🏠 Lobby</button>
          <button @click="run('next')" :disabled="busy" class="px-6 py-3 rounded-xl bg-neon text-ink font-black text-lg disabled:opacity-40">{{ nextLabel }}</button>
          <button @click="run('reveal')" :disabled="busy" class="px-4 py-2 rounded-lg bg-panel border border-white/10 disabled:opacity-40">💡 Onthul nu</button>
          <button @click="run('scoreboard')" :disabled="busy" class="px-4 py-2 rounded-lg bg-panel border border-white/10 disabled:opacity-40">📊 Tussenstand</button>
          <button @click="onFinish" :disabled="busy" class="px-4 py-2 rounded-lg bg-pink/20 text-pink disabled:opacity-40">🏁 Eindig quiz</button>
          <button @click="onReset" :disabled="busy" class="px-4 py-2 rounded-lg bg-pink/10 text-pink border border-pink/30 disabled:opacity-40">↺ Reset quiz</button>
          <span v-if="busy" class="text-white/40 text-sm">bezig…</span>
        </div>
        <!-- Top 10: open gok beoordelen -->
        <!-- Spotify -->
        <div class="p-4 rounded-xl bg-panel border border-green-500/30">
          <p class="font-bold mb-2">🎧 Spotify Connect <span :class="spot?.connected ? 'text-green-400' : 'text-white/30'">{{ spot?.connected ? '● verbonden' : '○ niet verbonden' }}</span></p>
          <div v-if="!spot?.configured" class="flex gap-2">
            <input v-model="spotCid" placeholder="Spotify Client ID (developer.spotify.com)"
              class="flex-1 px-3 py-2 rounded-lg bg-panel2 border border-white/10 text-sm" />
            <button @click="saveCid" class="px-4 rounded-lg bg-neon text-ink font-bold text-sm">Opslaan</button>
          </div>
          <div v-else-if="!spot.connected">
            <a :href="`/api/spotify/auth?quiz=${id}`" class="inline-block px-4 py-2 rounded-lg bg-green-500 text-ink font-bold text-sm">Verbind met Spotify →</a>
          </div>
          <div v-else class="flex flex-wrap items-center gap-2 text-sm">
            <span>Afspeelapparaat:</span>
            <select :value="spot.device_id || ''" @change="pickDevice" class="px-3 py-2 rounded-lg bg-panel2 border border-white/10">
              <option value="">— auto (actief apparaat) —</option>
              <option v-for="d in spot.devices" :key="d.id" :value="d.id">{{ d.name }} ({{ d.type }})</option>
            </select>
            <button @click="api.admin.spotify.pause().then(loadSpot)" class="px-3 py-2 rounded-lg bg-panel2 border border-white/10">⏸ Pauze</button>
            <button @click="loadSpot" class="px-3 py-2 rounded-lg bg-panel2 border border-white/10">↻ apparaten</button>
            <button @click="api.admin.spotify.disconnect().then(loadSpot)" class="px-3 py-2 rounded-lg bg-pink/15 text-pink">ontkoppel</button>
          </div>
          <p class="text-xs text-white/40 mt-2">Bij Hitster start elk nummer automatisch op dit apparaat. Zonder verbinding werkt de handmatige modus gewoon.</p>
        </div>
        <div v-if="(state as any)?.top10?.pending" class="p-4 rounded-xl bg-neon/10 border-2 border-neon">
          <p class="text-lg font-bold mb-3">⚖️ <b class="text-cyan">{{ (state as any).top10.pending.name }}</b> gokt: “{{ (state as any).top10.pending.guess }}”</p>
          <div class="flex flex-wrap gap-2 items-center">
            <span class="text-sm text-white/50">Goed op plek:</span>
            <button v-for="rank in (curQ?.payload.count || 10)" :key="rank"
              :disabled="(state as any).top10.found?.some((f: any) => f.rank === rank) || busy"
              @click="api.admin.judge(id, 'approve', rank).then(load).catch((e: any) => err = e.message)"
              :class="['w-11 h-11 rounded-lg font-black',
                (state as any).top10.found?.some((f: any) => f.rank === rank) ? 'bg-white/5 text-white/20' : 'bg-green-500/20 border border-green-400/50 text-green-300 hover:bg-green-500/40']">
              {{ rank }}
            </button>
            <button @click="api.admin.judge(id, 'reject').then(load).catch((e: any) => err = e.message)" :disabled="busy"
              class="px-4 h-11 rounded-lg bg-pink/20 border border-pink/40 text-pink font-bold">✗ Fout (-1 leven)</button>
          </div>
        </div>
        <div v-if="curQ" class="p-4 rounded-xl bg-panel border border-white/10">
          <p class="text-white/40 text-sm mb-1">Huidige vraag</p>
          <p class="font-bold">{{ curQ.payload.text || curQ.payload.quote || curQ.payload.title || curQ.answer.title }}</p>
          <a v-if="curQ.answer.spotifyUrl" :href="curQ.answer.spotifyUrl" target="_blank" class="text-cyan text-sm underline">▶ Open muzieklink</a>
          <button @click="viewAnswers(curQ.id); tab = 'build'" class="ml-4 text-cyan text-sm underline">bekijk antwoorden</button>
        </div>
        <div v-if="state" class="p-4 rounded-xl bg-panel border border-white/10 text-sm text-white/60">
          {{ state.answer_count }}/{{ state.players.length }} antwoorden binnen · fase: {{ state.phase }}
        </div>
        <Scoreboard :scores="quiz.scores" />
      </div>

      <!-- PLAYERS -->
      <div v-else class="space-y-2">
        <div v-for="p in quiz.players" :key="p.id" class="flex items-center gap-3 p-3 rounded-xl bg-panel border border-white/10">
          <span class="flex-1 font-bold">{{ p.name }}</span>
          <span class="text-cyan font-black">{{ quiz.scores.find(s => s.player_id === p.id)?.score ?? 0 }}</span>
          <input v-model.number="(adj[p.id] ||= { pts: null, reason: '' }).pts" type="number" placeholder="±pt"
            class="w-20 px-2 py-1 rounded bg-panel2 border border-white/10" />
          <input v-model="(adj[p.id] ||= { pts: null, reason: '' }).reason" placeholder="reden"
            class="w-32 px-2 py-1 rounded bg-panel2 border border-white/10 text-sm" />
          <button @click="adj[p.id].pts && adjust(p.id, adj[p.id].pts!, adj[p.id].reason)" class="px-3 py-1 rounded bg-cyan/20 text-cyan text-sm">corrigeer</button>
          <button @click="api.admin.removePlayer(id, p.id).then(load)" class="px-2 text-pink">×</button>
        </div>
        <p v-if="!quiz.players.length" class="text-white/40 text-center py-8">Nog geen spelers. Open de lobby en deel de code/QR.</p>
      </div>
    </div>
  </div>
</template>
