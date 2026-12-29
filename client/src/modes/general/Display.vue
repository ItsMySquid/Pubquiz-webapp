<script setup lang="ts">
import { computed } from 'vue';
import MediaView from '../../components/MediaView.vue';
import Tally from '../../components/pub/Tally.vue';
import Voters from '../../components/pub/Voters.vue';
const props = defineProps<{ question: any; revealed: boolean; state?: any; players?: any[]; answers?: number }>();
const p = computed(() => props.question?.payload || {});
const media = computed(() => p.value.video || p.value.image);
const choices = computed(() => ['mc', 'boolean'].includes(p.value.kind));
const results = computed<any[]>(() => props.revealed ? props.state?.results || [] : []);
const voters = (index: number) => results.value.filter(r => r.payload?.choice === index);
// Bij een open vraag: gelijke antwoorden bij elkaar, met wie ze gaf.
const typed = computed(() => {
  const by = new Map<string, { text: string; good: boolean; voters: any[] }>();
  for (const r of results.value) {
    const text = String(r.payload?.text || '').trim(), key = text.toLowerCase() + (r.score > 0);
    if (!by.has(key)) by.set(key, { text, good: r.score > 0, voters: [] });
    by.get(key)!.voters.push(r);
  }
  return [...by.values()].sort((a, b) => Number(b.good) - Number(a.good)).slice(0, 8);
});
const long = computed(() => (p.value.text || '').length > 140);
</script>

<template>
  <section v-if="question" class="pub-screen table-screen" :class="'question-layout-' + (p.layout || 'text')">
    <div class="table-card" :class="{ media, long }">
      <h2>{{ p.text }}</h2>
      <MediaView v-if="media" :src="media" klass="table-media" />
    </div>
    <div v-if="choices" class="table-answers">
      <div v-for="(option, index) in p.options" :key="index" class="table-answer" :class="{ right: revealed && question.answer?.choice === index, off: revealed && question.answer?.choice !== index }">
        <b>{{ 'ABCDEF'[index] }}</b> <span>{{ option }}</span>
        <span v-if="revealed && question.answer?.choice === index" class="sr-only">(juist)</span>
        <Voters :voters="voters(index)" />
      </div>
    </div>
    <template v-else-if="revealed">
      <p v-if="!typed.some(group => group.good)" class="table-open">{{ question.answer?.text }}</p>
      <div v-if="typed.length" class="table-answers"><div v-for="group in typed" :key="group.text + group.good" class="table-answer" :class="group.good ? 'right' : 'off'"><span>{{ group.text.toLowerCase() === String(question.answer?.text || '').trim().toLowerCase() ? question.answer.text : group.text }}</span><Voters :voters="group.voters" /></div></div>
    </template>
    <Tally v-if="!revealed && players?.length" :answers="answers || 0" :total="players.length" />
  </section>
</template>
