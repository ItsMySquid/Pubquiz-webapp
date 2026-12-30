<script setup lang="ts">
import { computed } from 'vue';
const props = defineProps<{ question: any; revealed: boolean; state: any; players?: any[]; answers?: number }>();
// In het voorbeeld van de bouwer is er nog geen spel: dan komt de opdracht uit de vraag zelf.
const sketch = computed(() => props.state?.sketch || { stage: 'pick', assignment: props.question?.payload?.text });
const guessers = computed(() => Math.max(0, (props.players?.length || 0) - 1));
const won = computed(() => !!sketch.value.winners?.length);
</script>

<template>
  <div v-if="question" class="sketch-screen" :class="{ revealed }">
    <div v-if="sketch.image" class="sketch-frame"><img :src="sketch.image" :alt="'Tekening van ' + (sketch.drawer?.name || 'de tekenaar')" /></div>
    <div v-else class="sketch-frame empty" aria-hidden="true"><span>?</span></div>
    <div class="sketch-caption" role="status">
      <template v-if="revealed && sketch.skipped"><h2>Overgeslagen</h2></template>
      <template v-else-if="revealed">
        <p v-if="sketch.drawer" class="sketch-by">{{ sketch.drawer.name }} tekende</p>
        <h2>{{ sketch.assignment }}</h2>
        <p v-if="state?.sketch" class="sketch-stamp" :class="won ? 'good' : 'bad'">{{ won ? 'Geraden! De host neemt een shotje.' : 'Niet geraden! Iedereen neemt een shotje.' }}</p>
        <p v-if="won">{{ sketch.winners.length }} {{ sketch.winners.length === 1 ? 'had' : 'hadden' }} het goed.</p>
      </template>
      <template v-else-if="sketch.stage === 'guess'">
        <h2>Wat heeft {{ sketch.drawer?.name }} getekend?</h2>
        <p>{{ answers || 0 }} van {{ guessers }} gokken binnen<template v-if="!state?.question_open">. Gesloten, de host kijkt na.</template></p>
      </template>
      <template v-else-if="sketch.stage === 'draw'"><h2>{{ sketch.drawer?.name }} is aan het tekenen</h2><p>Niet meekijken.</p></template>
      <template v-else><h2>{{ sketch.drawer ? sketch.drawer.name + ' gaat tekenen' : 'Wie gaat er tekenen?' }}</h2></template>
    </div>
  </div>
</template>
