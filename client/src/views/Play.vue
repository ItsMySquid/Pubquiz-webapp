<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { connect, leave, state, connected } from '../socket';
import { api } from '../api';
import Scoreboard from '../components/Scoreboard.vue';
import RoundIntro from '../components/RoundIntro.vue';
import PlayGeneral from '../rounds/PlayGeneral.vue';
import PlayFunda from '../rounds/PlayFunda.vue';
import PlayHitster from '../rounds/PlayHitster.vue';
import PlayQuotes from '../rounds/PlayQuotes.vue';
import PlayMoments from '../rounds/PlayMoments.vue';
import PlayTop10 from '../rounds/PlayTop10.vue';

const route = useRoute(); const router = useRouter();
const session = ref<any>(null); const err = ref('');
const roundComps: Record<string, any> = { general: PlayGeneral, funda: PlayFunda, hitster: PlayHitster, quotes: PlayQuotes, moments: PlayMoments, top10: PlayTop10 };

onMounted(async () => {
  const code = route.params.code as string;
  const s = localStorage.getItem('pq_session');
  // Altijd expliciet inschrijven per sessie: geen join in dit tabblad → naam invullen
  if (!s || sessionStorage.getItem('pq_joined') !== code.toUpperCase()) {
    router.replace(`/?code=${code}`);
    return;
  }
  session.value = JSON.parse(s);
  connect(code, session.value.token);
});

function switchPlayer() {
  sessionStorage.removeItem('pq_joined');
  localStorage.removeItem('pq_session');
  leave();
  router.replace('/');
}

const s = computed(() => state.value);
const myScore = computed(() => s.value?.scores.find(x => x.player_id === session.value?.player_id));
const locked = computed(() => !s.value?.question_open || s.value?.phase !== 'question');
const submitted = computed(() => !!s.value?.my_answer);

async function submit(payload: any) {
  try { await api.answer(session.value.token, payload); }
  catch (e: any) { err.value = e.message; setTimeout(() => err.value = '', 3000); }
}
</script>

<template>
  <div class="min-h-full bg-[radial-gradient(ellipse_at_bottom,#1e2340,#0d0f1a)] p-4">
    <div v-if="s" class="max-w-md mx-auto">
      <!-- header -->
      <div class="flex items-center justify-between mb-4 pt-2">
        <div>
          <p class="font-bold">{{ session?.name }}
            <button @click="switchPlayer"
              class="ml-2 text-[10px] text-white/30 underline font-normal">wissel</button>
          </p>
          <p class="text-xs" :class="connected ? 'text-green-400' : 'text-pink'">{{ connected ? '● verbonden' : '○ verbinden…' }}</p>
        </div>
        <div class="text-right">
          <p class="text-2xl font-black text-neon">{{ myScore?.score ?? 0 }}</p>
          <p class="text-xs text-white/40">#{{ myScore?.rank ?? '–' }}</p>
        </div>
      </div>
      <p v-if="err" class="mb-3 text-center text-pink text-sm">{{ err }}</p>

      <!-- phases -->
      <transition name="fade" mode="out-in">
        <div v-if="s.phase === 'lobby'" key="lobby" class="text-center pt-16 pop">
          <p class="text-5xl mb-4">🍻</p>
          <h2 class="text-2xl font-black mb-2">{{ s.title }}</h2>
          <p class="text-white/50">Wachten tot de quiz begint…</p>
          <p class="mt-6 text-sm text-white/40">{{ s.players.length }} spelers</p>
        </div>

        <div v-else-if="s.phase === 'round_intro'" key="ri" class="pt-16">
          <RoundIntro :roundIdx="s.round_idx" :roundCount="s.round_count" :title="s.round?.title" :type="s.round?.type" :rules="s.round?.config?.rules" />
        </div>

        <div v-else-if="(s.phase === 'question' || s.phase === 'reveal') && s.question" :key="'q' + s.question.id" class="pop">
          <p class="text-xs uppercase tracking-widest text-white/40 mb-3">
            {{ s.round?.title }} — vraag {{ s.question_idx + 1 }}/{{ s.question_count }}
          </p>
          <component :is="roundComps[s.round?.type || 'general']"
            :question="s.question" :players="s.players"
            :people="s.round?.config?.people?.length ? s.round.config.people : s.players.map(p => p.name)"
            :locked="locked"
            :submitted="submitted" :timeline="(s as any).timeline || []" :target="(s as any).hitster_target" :myAnswer="s.my_answer"
            :top10="(s as any).top10" :meId="session?.player_id" :onSubmit="submit" />
          <div v-if="s.phase === 'reveal' && s.my_answer" class="mt-4 p-3 rounded-xl text-center"
            :class="(s.my_answer.score ?? 0) > 0 ? 'bg-green-500/15 text-green-300' : 'bg-panel2 text-white/50'">
            {{ (s.my_answer.score ?? 0) > 0 ? `+${s.my_answer.score} punten!` : 'Helaas, geen punten' }}
          </div>
        </div>

        <div v-else-if="s.phase === 'round_end'" key="re" class="text-center pt-16 pop">
          <p class="text-4xl mb-3">✅</p>
          <h2 class="text-2xl font-black">Einde {{ s.round?.title }}</h2>
        </div>

        <div v-else-if="s.phase === 'scoreboard'" key="sb" class="text-center pt-16 pop">
          <p class="text-5xl mb-4">🤫</p>
          <h2 class="text-2xl font-black">De tussenstand blijft geheim…</h2>
          <p class="text-white/40 mt-2 text-sm">Jouw score zie je rechtsboven.</p>
        </div>

        <div v-else-if="s.phase === 'finished'" key="fin" class="pop">
          <h2 class="text-3xl font-black text-center mb-4 text-neon glow">Eindstand</h2>
          <Scoreboard :scores="s.scores" :meId="session?.player_id" />
          <p v-if="s.scores[0]" class="text-center mt-6 text-xl">🏆 <b>{{ s.scores[0].name }}</b> wint!</p>
        </div>

        <div v-else key="wait" class="text-center pt-16 text-white/40">Even wachten…</div>
      </transition>
    </div>
    <div v-else class="text-center pt-24 text-white/40">Verbinden…</div>
  </div>
</template>
