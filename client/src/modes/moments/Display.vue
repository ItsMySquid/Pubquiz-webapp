<script setup lang="ts">
import { computed } from 'vue';
import MediaView from '../../components/MediaView.vue';
const props = defineProps<{ question: any; revealed: boolean }>();
const p = computed(() => props.question?.payload || {});
const a = computed(() => props.question?.answer || {});
const votes = computed(() => a.value.votes || {});
const total = computed(() => Object.values(votes.value).reduce((s: number, n: any) => s + +n, 0) || 1);
</script>

<template>
  <div v-if="question" class="max-w-5xl mx-auto">
    <p class="text-center text-xl uppercase tracking-[.3em] text-pink mb-2">{{ p.category }}</p>
    <h2 class="text-center text-4xl font-black mb-8">Beste momenten</h2>
    <div class="grid grid-cols-2 gap-4">
      <div v-for="(c, i) in p.nominees || []" :key="i"
        :class="['p-6 rounded-2xl border-2 transition-all',
          revealed && a.winner === i ? 'bg-neon/15 border-neon pop' : 'bg-panel2 border-white/10',
          revealed && a.winner !== i ? 'opacity-50' : '']">
        <p class="text-2xl font-bold mb-1">{{ c.title }} <span v-if="revealed && a.winner === i">🏆</span></p>
        <p class="text-white/50">{{ c.description }}</p>
        <p v-if="c.persons" class="text-cyan text-sm mt-2">👤 {{ c.persons }}</p>
        <MediaView v-if="c.image" :src="c.image" klass="mt-3 rounded-xl max-h-32 object-cover" />
        <div v-if="revealed" class="mt-3">
          <div class="h-3 rounded-full bg-black/40 overflow-hidden">
            <div class="h-full bg-pink transition-all duration-700" :style="{ width: ((votes[i] || 0) / total * 100) + '%' }"></div>
          </div>
          <p class="text-sm text-white/60 mt-1">{{ votes[i] || 0 }} stemmen</p>
        </div>
      </div>
    </div>
    <p v-if="!revealed" class="text-center text-2xl text-white/40 mt-8">🗳️ Stem nu op je telefoon!</p>
    <p v-else-if="a.winner != null" class="text-center text-2xl mt-8 text-neon">
      🎉 Winnaar: <b>{{ p.nominees?.[a.winner]?.title }}</b>
      <span v-if="p.nominees?.[a.winner]?.persons"> — {{ p.nominees[a.winner].persons }} mag een opdracht uitdelen!</span>
    </p>
  </div>
</template>
