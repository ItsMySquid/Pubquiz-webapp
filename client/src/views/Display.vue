<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import QRCode from 'qrcode';
import { connect, state } from '../socket';
import Scoreboard from '../components/Scoreboard.vue';
import RoundIntro from '../components/RoundIntro.vue';
import DispGeneral from '../rounds/DispGeneral.vue';
import DispFunda from '../rounds/DispFunda.vue';
import DispHitster from '../rounds/DispHitster.vue';
import DispQuotes from '../rounds/DispQuotes.vue';
import DispMoments from '../rounds/DispMoments.vue';
import DispTop10 from '../rounds/DispTop10.vue';

const route = useRoute();
const base = ref(location.origin);
const qr = ref('');
const comps: Record<string, any> = { general: DispGeneral, funda: DispFunda, hitster: DispHitster, quotes: DispQuotes, moments: DispMoments, top10: DispTop10 };

onMounted(async () => {
  const code = route.params.code as string;
  connect(code);
  try { base.value = (await fetch('/api/host').then(r => r.json())).url; } catch { /* val terug op origin */ }
  qr.value = await QRCode.toDataURL(`${base.value}/play/${code}`, { width: 400, margin: 2, color: { dark: '#0d0f1a', light: '#f0b429' } });
});

const s = computed(() => state.value);
const revealed = computed(() => s.value?.phase === 'reveal');

// 30s afteltimer — alleen op het publieksscherm
const now = ref(Date.now());
setInterval(() => now.value = Date.now(), 200);
const timerLeft = computed(() => {
  if (!s.value || s.value.phase !== 'question' || !s.value.question_open || !(s.value as any).question_ts) return null;
  return Math.max(0, 30 - Math.floor((now.value - (s.value as any).question_ts) / 1000));
});
const timerPct = computed(() => timerLeft.value === null ? 0 : timerLeft.value / 30 * 100);

function fmtAnswer(type: string | undefined, q: any, p: any): string {
  if (!q || !p) return '—';
  const pl = q.payload || {};
  switch (type) {
    case 'general': return pl.kind === 'mc' ? `${'ABCD'[p.choice] ?? '?'}: ${pl.options?.[p.choice] ?? ''}` : (p.text || '—');
    case 'funda': return p.choice !== undefined ? `${'ABCD'[p.choice]}: € ${Number(pl.options?.[p.choice] || 0).toLocaleString('nl-NL')}` : '€ ' + Number(p.amount || 0).toLocaleString('nl-NL');
    case 'hitster': return `positie ${(p.position ?? 0) + 1}`;
    case 'quotes': return p.sender || '—';
    case 'moments': return pl.nominees?.[p.choice]?.title || `optie ${(p.choice ?? 0) + 1}`;
    case 'top10': { const g = p.guesses || []; return g.length ? g.slice(0, 4).join(', ') + (g.length > 4 ? `… (+${g.length - 4})` : '') : '—'; }
    default: return JSON.stringify(p);
  }
}
</script>

<template>
  <div class="min-h-full bg-[radial-gradient(ellipse_at_center,#1e2340,#0d0f1a)] p-10 flex flex-col">
    <div v-if="s" class="flex-1 flex flex-col">
      <div class="relative flex items-center justify-between mb-1">
        <p class="text-xl font-black text-neon tracking-widest">{{ s.title }}</p>
        <p v-if="timerLeft !== null" :class="['absolute left-1/2 -translate-x-1/2 text-4xl font-black tabular-nums',
          timerLeft <= 5 ? 'text-pink animate-pulse' : 'text-neon']">{{ timerLeft }}</p>
        <p class="text-white/30">{{ s.players.length }} spelers</p>
      </div>
      <div class="h-1.5 rounded-full bg-white/5 mb-6 overflow-hidden">
        <div v-if="timerLeft !== null" class="h-full rounded-full bg-neon transition-[width] duration-200" :style="{ width: timerPct + '%' }"></div>
      </div>

      <transition name="fade" mode="out-in" class="flex-1 flex flex-col justify-center">
        <!-- LOBBY -->
        <div v-if="s.phase === 'lobby'" key="lobby" class="flex-1 flex items-center gap-12">
          <div class="flex-1">
            <h1 class="text-7xl font-black text-neon glow mb-6">PUBQUIZ</h1>
            <p class="text-3xl text-white/70 mb-8">Scan de QR-code of ga naar<br /><b class="text-cyan">{{ base }}/play/{{ s.code }}</b></p>
            <p class="text-5xl font-black tracking-[.3em] bg-panel2 inline-block px-8 py-4 rounded-2xl border border-white/10">{{ s.code }}</p>
          </div>
          <div class="text-center">
            <img v-if="qr" :src="qr" class="w-64 h-64 rounded-2xl shadow-2xl mb-6" />
            <p class="text-xl text-white/50 mb-3">Deelnemers</p>
            <div class="flex flex-wrap gap-2 max-w-md justify-center">
              <span v-for="p in s.players" :key="p.id" class="px-4 py-2 rounded-full bg-panel2 border border-cyan/30 text-cyan pop">{{ p.name }}</span>
            </div>
          </div>
        </div>

        <!-- ROUND INTRO -->
        <div v-else-if="s.phase === 'round_intro'" key="ri" class="flex-1 flex flex-col items-center justify-center">
          <RoundIntro big :roundIdx="s.round_idx" :roundCount="s.round_count" :title="s.round?.title" :type="s.round?.type" :rules="s.round?.config?.rules" />
        </div>

        <!-- QUESTION / REVEAL -->
        <div v-else-if="(s.phase === 'question' || s.phase === 'reveal') && s.question" :key="'q' + s.question.id" class="flex-1 flex flex-col justify-center">
          <div class="flex items-center justify-between mb-6">
            <p class="text-lg text-white/40 uppercase tracking-widest">{{ s.round?.title }} · vraag {{ s.question_idx + 1 }}/{{ s.question_count }}</p>
            <p class="text-lg text-cyan">{{ s.answer_count }}/{{ s.players.length }} geantwoord</p>
          </div>
          <component :is="comps[s.round?.type || 'general']" :question="s.question" :revealed="revealed" :players="s.players"
            :timeline="(s as any).timeline" :target="(s as any).hitster_target" :won="(s as any).hitster_won" :top10="(s as any).top10" />

          <!-- Resultaten per speler bij reveal -->
          <div v-if="revealed && (s as any).results?.length" class="mt-8 max-w-3xl mx-auto w-full">
            <div class="grid grid-cols-2 gap-2">
              <div v-for="r in (s as any).results" :key="r.name"
                :class="['flex items-center gap-3 px-4 py-2 rounded-xl text-lg slideup',
                  (r.score ?? 0) > 0 ? 'bg-green-500/15 border border-green-400/40' : 'bg-pink/10 border border-pink/30']">
                <span>{{ (r.score ?? 0) > 0 ? '✓' : '✗' }}</span>
                <span class="font-bold">{{ r.name }}</span>
                <span class="flex-1 text-right text-white/60 text-base truncate">{{ fmtAnswer(s.round?.type, s.question, r.payload) }}</span>
                <span v-if="r.score" class="font-black text-neon">+{{ r.score }}</span>
              </div>
            </div>
            <p v-if="(s as any).no_answer?.length" class="mt-3 text-center text-white/40">
              💤 Geen antwoord: {{ (s as any).no_answer.join(', ') }}
            </p>
          </div>
        </div>

        <!-- ROUND END -->
        <div v-else-if="s.phase === 'round_end'" key="re" class="flex-1 flex flex-col items-center justify-center pop">
          <p class="text-6xl mb-4">✅</p>
          <h1 class="text-6xl font-black">Einde ronde {{ s.round_idx + 1 }}</h1>
        </div>

        <!-- SCOREBOARD (geheim) / FINISHED -->
        <div v-else-if="s.phase === 'scoreboard'" key="sb" class="flex-1 flex flex-col items-center justify-center pop">
          <p class="text-7xl mb-6">🤫</p>
          <h1 class="text-5xl font-black text-cyan">De tussenstand blijft geheim…</h1>
          <p class="text-2xl text-white/40 mt-4">Je ziet je eigen score op je telefoon rechtsboven!</p>
        </div>
        <div v-else-if="s.phase === 'finished'" key="fin" class="flex-1 flex flex-col items-center justify-center">
          <h1 class="text-6xl font-black mb-4 text-neon glow">🏆 Eindstand 🏆</h1>
          <p v-if="s.scores[0]" class="text-5xl font-black mb-8 pop">{{ s.scores[0].name }} wint met {{ s.scores[0].score }} punten!</p>
          <div class="w-full max-w-2xl"><Scoreboard :scores="s.scores" big /></div>
        </div>

        <div v-else key="w" class="flex-1"></div>
      </transition>
    </div>
    <div v-else class="flex-1 flex items-center justify-center text-white/40 text-2xl">Verbinden…</div>
  </div>
</template>


