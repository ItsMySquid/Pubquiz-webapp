<script setup lang="ts">
import { computed } from 'vue';
import MediaView from '../../components/MediaView.vue';
const props = defineProps<{ question: any; revealed: boolean }>();
const p = computed(() => props.question?.payload || {});
const imgs = computed(() => (p.value.images?.length ? p.value.images : p.value.image ? [p.value.image] : []));
const fmt = (n: number) => '€ ' + Number(n).toLocaleString('nl-NL');
const ranking = computed(() => props.question?.answer?.ranking || null);
const options = computed(() => (p.value.options?.length === 4 ? p.value.options : null));
const correctIdx = computed(() => props.question?.answer?.choice);
</script>

<template>
  <div v-if="question" class="max-w-5xl mx-auto text-center">
    <h2 class="text-5xl font-black mb-4">{{ p.title || 'Funda Taxatie' }}</h2>
    <p class="text-2xl text-cyan mb-6">{{ [p.location, p.area && p.area + ' m²', p.buildYear && 'bouwjaar ' + p.buildYear].filter(Boolean).join(' · ') }}</p>
    <div v-if="imgs.length" class="flex gap-3 justify-center mb-6 flex-wrap">
      <MediaView v-for="(im, i) in imgs" :key="i" :src="im" klass="rounded-2xl max-h-[32vh] shadow-2xl object-cover" />
    </div>
    <div v-if="options" class="grid grid-cols-2 gap-4 max-w-3xl mx-auto mb-6">
      <div v-for="(o, i) in options" :key="i"
        :class="['p-5 rounded-2xl text-3xl font-bold border-2 transition-all',
          revealed && correctIdx === i ? 'bg-green-500/20 border-green-400 text-green-300 pop' : 'bg-panel2 border-white/10',
          revealed && correctIdx !== i ? 'opacity-40' : '']">
        <span class="text-neon mr-3">{{ 'ABCD'[i] }}</span>{{ fmt(o) }}
      </div>
    </div>
    <div v-if="revealed" class="pop">
      <p class="text-2xl text-white/60 mb-2">De vraagprijs was</p>
      <p class="text-7xl font-black text-neon glow mb-6">{{ fmt(question.answer?.price) }}</p>
      <div v-if="ranking" class="max-w-lg mx-auto space-y-1">
        <div v-for="(r, i) in ranking.slice(0, 5)" :key="i" class="flex justify-between px-4 py-2 rounded-lg bg-panel2 text-lg">
          <span>{{ i + 1 }}. {{ r.name }}</span><span class="text-cyan">{{ fmt(r.amount) }}</span>
        </div>
      </div>
    </div>
    <p v-else class="text-2xl text-white/40">💶 Taxeer de vraagprijs op je telefoon!</p>
  </div>
</template>
