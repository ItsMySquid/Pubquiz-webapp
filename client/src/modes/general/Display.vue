<script setup lang="ts">
import MediaView from '../../components/MediaView.vue';
defineProps<{ question: any; revealed: boolean }>();
</script>

<template>
  <section v-if="question" class="general-display" :class="'question-layout-' + (question.payload.layout || 'text')">
    <h2>{{ question.payload.text }}</h2>
    <MediaView v-if="question.payload.image" :src="question.payload.image" klass="question-media" />
    <div v-if="['mc', 'boolean'].includes(question.payload.kind)" class="answer-grid">
      <div v-for="(option, index) in question.payload.options" :key="index" class="answer-option" :class="{ correct: revealed && question.answer?.choice === index }">
        <strong>{{ 'ABCDEF'[index] }}.</strong> {{ option }}
        <span v-if="revealed && question.answer?.choice === index"> (juist)</span>
      </div>
    </div>
    <p v-else-if="revealed" class="correct">Juiste antwoord: {{ question.answer?.text }}</p>
    <p v-else>Geef je antwoord op de telefoon.</p>
  </section>
</template>
