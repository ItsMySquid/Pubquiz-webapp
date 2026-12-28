<script setup lang="ts">
import { computed } from 'vue';
import MediaView from '../../components/MediaView.vue';
const props = defineProps<{ question: any; revealed: boolean; players: any[] }>();
const q = computed(() => props.question?.payload || {});
const sender = computed(() => props.question?.answer?.sender);
</script>

<template>
  <div v-if="question" class="text-center max-w-4xl mx-auto">
    <div class="p-10 rounded-3xl bg-panel2 border-l-8 border-pink mb-8 shadow-2xl">
      <p class="text-5xl font-bold italic leading-snug">“{{ q.quote }}”</p>
      <p v-if="q.date" class="text-white/40 mt-4">{{ q.date }}</p>
    </div>
    <MediaView v-if="q.image" :src="q.image" klass="mx-auto rounded-2xl max-h-[25vh] mb-6" />
    <div v-if="revealed && sender" class="pop">
      <p class="text-2xl text-white/50 mb-2">Deze quote was van</p>
      <p class="text-6xl font-black text-pink glow">{{ sender }}</p>
    </div>
    <p v-else class="text-2xl text-white/40">💬 Van wie is deze quote?</p>
  </div>
</template>
