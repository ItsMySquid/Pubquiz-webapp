<script setup lang="ts">
import { computed, ref } from 'vue';
import Bubbles from '../../components/pub/Bubbles.vue';
import { grouped } from '../../composables/plates';
const props = defineProps<{ state: any; question: any; locked: boolean; myAnswer?: any; onSubmit: (p: any) => void }>();
const p = computed(() => props.question?.payload || {});
const revealed = computed(() => props.state.phase !== 'question');
const mine = computed<string>(() => props.myAnswer?.payload?.text || '');
const guess = ref('');
const score = computed(() => props.myAnswer?.score);
const send = () => { if (guess.value.trim()) props.onSubmit({ text: guess.value.trim() }); };
</script>

<template>
  <div v-if="question" class="pub-phone plate-phone">
    <h2>{{ p.text || 'Wat zie je op deze foto?' }}</h2>
    <p v-if="revealed" class="plate-solution">{{ question.answer?.text }}</p>
    <Bubbles v-if="revealed && state.plaat?.answers" :items="grouped(state.plaat.answers)" />
    <p v-if="mine" class="plate-mine">Jouw antwoord: <strong>{{ mine }}</strong></p>
    <form class="pub-bar" @submit.prevent="send">
      <template v-if="revealed">
        <p v-if="!state.plaat?.published" class="pub-wait" role="status">De host maakt de uitslag bekend.</p>
        <p v-else-if="!mine" class="pub-result" role="status">Geen antwoord gegeven</p>
        <p v-else class="pub-result" :class="score > 0 ? 'good' : 'bad'" role="status">{{ score > 0 ? 'Goedgekeurd, +' + score + ' punten' : 'Afgekeurd' }}</p>
      </template>
      <p v-else-if="mine" class="pub-wait" role="status">Antwoord ontvangen.</p>
      <p v-else-if="locked" class="pub-wait" role="status">De inzendingen zijn gesloten.</p>
      <template v-else>
        <label class="pub-field"><span class="sr-only">Jouw antwoord</span><input v-model="guess" maxlength="100" placeholder="Wat zie je?" autocomplete="off" enterkeyhint="done" /></label>
        <button type="submit" class="pub-action" :disabled="!guess.trim()">Antwoord vastzetten</button>
      </template>
    </form>
  </div>
</template>
