<script setup lang="ts">
import { ref, computed, watch, onUnmounted } from 'vue';
import MomentCard from './MomentCard.vue';
import { moments, names, voteLabel, SUSPENSE, SPOTLIGHT } from './wall';
const props = defineProps<{ question: any; revealed: boolean; players?: any[]; answers?: number }>();
const p = computed(() => props.question?.payload || {});
const list = computed(() => moments(p.value));
const votes = computed<Record<number, number>>(() => props.question?.answer?.votes || {});
const winners = computed(() => list.value.filter(m => props.question?.answer?.winners?.includes(m.index)));
const most = computed(() => Math.max(1, ...Object.values(votes.value).map(Number)));
const columns = computed(() => { const n = list.value.length; return n <= 4 ? Math.max(2, n) : n <= 6 ? 3 : n <= 8 ? 4 : 5; });
const rows = computed(() => Math.ceil(list.value.length / columns.value));

// Onthulling in drie stappen: spanning, de winnaar groot, daarna de wand met stemmen.
const stage = ref<'vote' | 'wait' | 'winner' | 'wall'>('vote');
let timers: ReturnType<typeof setTimeout>[] = [];
const stop = () => { timers.forEach(clearTimeout); timers = []; };
watch(() => props.revealed, revealed => {
  stop();
  if (!revealed) { stage.value = 'vote'; return; }
  stage.value = 'wait';
  timers = [setTimeout(() => stage.value = winners.value.length ? 'winner' : 'wall', SUSPENSE), setTimeout(() => stage.value = 'wall', SUSPENSE + SPOTLIGHT)];
}, { immediate: true });
onUnmounted(stop);
</script>

<template>
  <div v-if="question" class="pub-screen memory-screen">
    <h2 class="memory-category">{{ p.category || 'Onze momenten' }}</h2>

    <div v-if="stage === 'winner'" class="memory-winner" role="status">
      <p>{{ winners.length > 1 ? 'Gelijkspel: deze momenten delen de winst' : 'De favoriet van de avond' }}</p>
      <ul :class="{ tie: winners.length > 1 }">
        <li v-for="m in winners" :key="m.index"><MomentCard :moment="m"><span class="snap-count">{{ voteLabel(votes[m.index] || 0) }}</span></MomentCard></li>
      </ul>
    </div>

    <ul v-else class="memory-wall" :class="{ hush: stage === 'wait', dense: rows > 1 }" :style="{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }">
      <li v-for="m in list" :key="m.index" :class="{ won: stage === 'wall' && winners.some(w => w.index === m.index) }">
        <MomentCard :moment="m">
          <span v-if="stage === 'wall'" class="snap-result">
            <span class="snap-bar"><i :style="{ width: (votes[m.index] || 0) / most * 100 + '%' }" /></span>
            {{ voteLabel(votes[m.index] || 0) }}<template v-if="winners.some(w => w.index === m.index)">, {{ winners.length > 1 ? 'gedeelde favoriet' : 'favoriet' }}</template>
          </span>
        </MomentCard>
      </li>
    </ul>

    <p v-if="stage === 'vote'" class="memory-status">{{ answers || 0 }} van {{ players?.length || 0 }} {{ (players?.length || 0) === 1 ? 'stem' : 'stemmen' }} binnen. Stem op je telefoon.</p>
    <p v-else-if="stage === 'wait'" class="memory-status drum" role="status">En de favoriet is…</p>
    <p v-else-if="stage === 'wall' && !winners.length" class="memory-status">Er is niet gestemd.</p>
    <p v-else-if="stage === 'wall' && winners.length === 1 && names(winners[0].persons).length" class="memory-status">{{ names(winners[0].persons).join(' en ') }} {{ names(winners[0].persons).length > 1 ? 'mogen' : 'mag' }} een opdracht uitdelen.</p>
  </div>
</template>
