<script setup lang="ts">
import MediaView from '../components/MediaView.vue';
defineProps<{ question: any; revealed: boolean }>();
</script>

<template>
  <div v-if="question" class="text-center max-w-5xl mx-auto">
    <MediaView v-if="question.payload.image" :src="question.payload.image" klass="mx-auto rounded-2xl max-h-[40vh] mb-8 shadow-2xl" />
    <h2 class="text-5xl font-black leading-tight mb-8">{{ question.payload.text }}</h2>
    <div v-if="question.payload.kind === 'mc'" class="grid grid-cols-2 gap-4 max-w-3xl mx-auto">
      <div v-for="(opt, i) in question.payload.options" :key="i"
        :class="['p-5 rounded-2xl text-2xl font-bold border-2 transition-all',
          revealed && question.answer?.choice === i ? 'bg-green-500/20 border-green-400 text-green-300 pop' : 'bg-panel2 border-white/10',
          revealed && question.answer?.choice !== i ? 'opacity-40' : '']">
        <span class="text-neon mr-3">{{ 'ABCD'[i] }}</span>{{ opt }}
      </div>
    </div>
    <div v-else-if="revealed" class="pop inline-block px-10 py-5 rounded-2xl bg-green-500/20 border-2 border-green-400">
      <p class="text-4xl font-black text-green-300">{{ question.answer?.text }}</p>
    </div>
    <p v-else class="text-white/40 text-xl">⏳ Antwoorden zijn open…</p>
  </div>
</template>
