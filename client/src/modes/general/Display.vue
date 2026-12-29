<script setup lang="ts">
import { computed } from 'vue';
import MediaView from '../../components/MediaView.vue';
import Tally from '../../components/pub/Tally.vue';
const props = defineProps<{ question: any; revealed: boolean; state?: any; players?: any[]; answers?: number }>();
const p = computed(() => props.question?.payload || {});
const media = computed(() => p.value.video || p.value.image);
const choices = computed(() => ['mc', 'boolean'].includes(p.value.kind));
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
      </div>
    </div>
    <p v-else-if="revealed" class="table-open">{{ question.answer?.text }}</p>
    <Tally v-if="!revealed && players?.length" :answers="answers || 0" :total="players.length" />
  </section>
</template>
