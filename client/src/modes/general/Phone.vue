<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import PickList from '../../components/pub/PickList.vue';
import AnswerBar from '../../components/pub/AnswerBar.vue';
const props = defineProps<{ question: any; locked: boolean; myAnswer?: any; state?: any; onSubmit: (payload: any) => void }>();
const p = computed(() => props.question?.payload || {});
const choices = computed(() => ['mc', 'boolean'].includes(p.value.kind));
const revealed = computed(() => props.state?.phase === 'reveal');
const submitted = computed(() => !!props.myAnswer);
const text = ref(''), choice = ref<number | null>(null);
watch(() => [props.question?.id, props.myAnswer], () => {
  if (!props.myAnswer) return;
  text.value = props.myAnswer.payload?.text || '';
  choice.value = props.myAnswer.payload?.choice ?? null;
}, { immediate: true });
const ready = computed(() => choices.value ? choice.value !== null : !!text.value.trim());
function confirm() { if (ready.value) props.onSubmit(choices.value ? { choice: choice.value } : { text: text.value.trim() }); }
</script>

<template>
  <div v-if="question" class="pub-phone">
    <div class="pub-card question"><h2>{{ p.text }}</h2></div>
    <PickList v-if="choices" :items="p.options.map((label: string, key: number) => ({ key, label, badge: 'ABCDEF'[key] + '.' }))" :picked="choice" :disabled="locked || submitted" :revealed="revealed" :correct="question.answer?.choice" @pick="choice = $event" />
    <form v-else class="stack" @submit.prevent="confirm">
      <label class="pub-field">Jouw antwoord<input v-model="text" :disabled="locked || submitted" maxlength="2000" autocomplete="off" /></label>
      <p v-if="revealed" class="pub-card solution">Juiste antwoord: <strong>{{ question.answer?.text }}</strong></p>
    </form>
    <AnswerBar :label="choices ? 'Zet mijn antwoord vast' : 'Antwoord versturen'" :ready="ready" :submitted="submitted" :locked="locked" :revealed="revealed" :score="myAnswer?.score" @confirm="confirm" />
  </div>
</template>
