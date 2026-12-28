<script setup lang="ts">
import { ref, watch } from 'vue';
const props = defineProps<{ question: any; locked: boolean; submitted: boolean; myAnswer?: any; onSubmit: (payload: any) => void }>();
const text = ref('');
const choice = ref<number | null>(null);
watch(() => [props.question?.id, props.myAnswer], () => {
  text.value = props.myAnswer?.payload?.text || '';
  choice.value = props.myAnswer?.payload?.choice ?? null;
}, { immediate: true });
</script>

<template>
  <div v-if="question" class="stack">
    <h2>{{ question.payload.text }}</h2>
    <div v-if="['mc', 'boolean'].includes(question.payload.kind)" class="stack">
      <button v-for="(option, index) in question.payload.options" :key="index" :disabled="locked" :aria-pressed="choice === index" @click="choice = index; onSubmit({ choice: index })">{{ 'ABCDEF'[index] }}. {{ option }}</button>
    </div>
    <form v-else class="stack" @submit.prevent="text.trim() && onSubmit({ text: text.trim() })">
      <label>Jouw antwoord<input v-model="text" :disabled="locked" maxlength="2000" /></label>
      <button :disabled="locked || !text.trim()" type="submit">Antwoord versturen</button>
    </form>
    <p v-if="submitted" role="status">Antwoord ontvangen{{ locked ? '.' : '; je kunt het nog wijzigen.' }}</p>
    <p v-if="locked">Antwoorden gesloten.</p>
  </div>
</template>
