<script setup lang="ts">
import { computed } from 'vue';
import Button from '../../components/base/Button.vue';
import Card from '../../components/base/Card.vue';
import { safeMedia } from '../../themes';
import { kmLabel } from './map';
const props = defineProps<{ host: any; act: (action: string, body?: any) => unknown; busy: boolean }>();
const phase = computed(() => props.host.phase);
const active = computed(() => ['round_intro', 'question', 'reveal'].includes(phase.value));
const open = computed(() => phase.value === 'question' && !!props.host.state.question_open);
const solution = computed(() => ['question', 'reveal'].includes(phase.value) ? props.host.question?.answer : null);
const guesses = computed<any[]>(() => props.host.state.locatie?.guesses || []);
const more = computed(() => (props.host.state.question_num || 0) < (props.host.state.question_count || 0));
</script>

<template>
  <Card v-if="active" class="stack trip-host" aria-label="Waar zijn we">
    <h2>Waar zijn we?</h2>
    <template v-if="solution">
      <img v-if="safeMedia(host.question.payload.media?.url)" :src="host.question.payload.media.url" alt="Locatiefoto" class="plate-original" />
      <p>Echte locatie: <strong>{{ solution.name || `${solution.lat}, ${solution.lng}` }}</strong></p>
    </template>
    <div class="row">
      <Button :primary="phase === 'round_intro'" :disabled="busy || phase !== 'round_intro'" @click="act('next')">1. Ronde starten</Button>
      <Button :primary="open" :disabled="busy || !open" @click="act('close')">2. Inzendingen sluiten</Button>
      <Button :primary="phase === 'question' && !open" :disabled="busy || phase !== 'question'" @click="act('reveal')">3. Locatie en uitslag onthullen</Button>
      <Button :primary="phase === 'reveal'" :disabled="busy || phase !== 'reveal'" @click="act('next')">{{ more ? '4. Volgende locatie starten' : '4. Ronde afronden' }}</Button>
    </div>
    <p v-if="phase === 'question'" role="status">{{ host.answers.length }} van {{ host.players.length }} pins binnen.</p>
    <ol v-if="phase === 'reveal'"><li v-for="guess in guesses" :key="guess.player_id">{{ guess.name }}: {{ kmLabel(guess.km) }}, {{ guess.points }} punten</li></ol>
  </Card>
</template>
