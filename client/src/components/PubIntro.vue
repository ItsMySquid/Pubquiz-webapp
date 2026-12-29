<script setup lang="ts">
import { computed } from 'vue';
const props = defineProps<{ state: any }>();
const rules = computed<string[]>(() => props.state.round?.config?.rules || []);
const stakes = computed(() => {
  const p = props.state.penalty || {};
  return [
    p.wrong && { kind: 'bad', icon: p.wrongIcon || '🍻', title: 'Fout antwoord', text: p.wrong },
    p.allCorrect && { kind: 'good', icon: p.allCorrectIcon || '✅', title: 'Alles goed', text: p.allCorrect },
    props.state.round?.config?.lossPenalty && { kind: 'bad', icon: p.wrongIcon || '🍻', title: 'Groep verliest', text: props.state.round.config.lossPenalty },
  ].filter(Boolean) as { kind: string; icon: string; title: string; text: string }[];
});
</script>

<template>
  <section class="intro">
    <p class="intro-count">Ronde {{ state.round_idx + 1 }} van {{ state.round_count }}</p>
    <h2>{{ state.round?.title }}</h2>
    <div class="intro-cards" :class="{ alone: !stakes.length || !rules.length }">
      <div v-if="rules.length" class="intro-rules"><h3>Zo werkt het</h3><ul><li v-for="rule in rules" :key="rule">{{ rule }}</li></ul></div>
      <ul v-if="stakes.length" class="intro-stakes" aria-label="Straffen">
        <li v-for="item in stakes" :key="item.title" :class="item.kind"><span aria-hidden="true">{{ item.icon }}</span><p><small>{{ item.title }}</small><strong>{{ item.text }}</strong></p></li>
      </ul>
    </div>
  </section>
</template>
