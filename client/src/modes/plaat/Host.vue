<script setup lang="ts">
import { computed } from 'vue';
import Button from '../../components/base/Button.vue';
import Card from '../../components/base/Card.vue';
import { safeMedia } from '../../themes';
const props = defineProps<{ host: any; act: (action: string, body?: any) => unknown; busy: boolean }>();
const active = computed(() => ['question', 'reveal'].includes(props.host.phase) && !!props.host.question?.answer?.image);
const open = computed(() => props.host.phase === 'question' && !!props.host.state.question_open);
const revealed = computed(() => props.host.phase === 'reveal');
const published = computed(() => !!props.host.state.plaat?.published);
const todo = computed(() => props.host.answers.filter((a: any) => a.score === null).length);
const status = (score: number | null) => score === null ? 'Nog beoordelen' : score > 0 ? 'Goedgekeurd' : 'Afgekeurd';
</script>

<template>
  <Card v-if="active" class="stack plate-host" aria-label="Raad de plaat">
    <h2>Raad de plaat</h2>
    <img v-if="safeMedia(host.question.answer.image)" :src="host.question.answer.image" alt="Originele foto" class="plate-original" />
    <p>Verwacht antwoord: <strong>{{ host.question.answer.text }}</strong></p>
    <div class="row">
      <Button :primary="open" :disabled="busy || !open" @click="act('close')">1. Inzendingen sluiten</Button>
      <Button :primary="!open && !revealed" :disabled="busy || open || revealed" @click="act('reveal')">2. Foto onthullen</Button>
      <Button :primary="revealed && !published" :disabled="busy || !revealed || published || todo > 0" @click="act('mode/publish')">3. Uitslag publiceren</Button>
    </div>
    <p role="status">{{ published ? 'De uitslag is gepubliceerd. Corrigeren kan nog.' : open ? 'Sluit eerst de inzendingen; daarna verschijnen Goedkeuren en Afkeuren.' : todo ? `Nog ${todo} te beoordelen.` : 'Alles is beoordeeld.' }}</p>
    <p v-if="!host.answers.length">Nog geen inzendingen.</p>
    <ul class="plate-entries">
      <li v-for="answer in host.answers" :key="answer.id">
        <div><strong>{{ answer.payload.text }}</strong><small>{{ answer.player_name }}</small></div>
        <span v-if="!open" class="plate-status" :class="answer.score === null ? '' : answer.score > 0 ? 'good' : 'bad'">{{ status(answer.score) }}</span>
        <Button v-if="!open" :disabled="busy" :aria-pressed="answer.score > 0" :aria-label="'Goedkeuren: ' + answer.player_name" @click="act('mode/judge', { answer_id: answer.id, good: true })">Goedkeuren</Button>
        <Button v-if="!open" :disabled="busy" :aria-pressed="answer.score === 0" :aria-label="'Afkeuren: ' + answer.player_name" @click="act('mode/judge', { answer_id: answer.id, good: false })">Afkeuren</Button>
      </li>
    </ul>
  </Card>
</template>
