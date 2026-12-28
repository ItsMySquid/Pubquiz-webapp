<script setup lang="ts">
import { ref, watch } from 'vue';
import MediaView from '../components/MediaView.vue';
const props = defineProps<{ question: any; locked: boolean; submitted: boolean; onSubmit: (p: any) => void }>();
const text = ref(''); const choice = ref<number | null>(null);
watch(() => props.question?.id, () => { text.value = ''; choice.value = null; });
const kind = () => props.question?.payload?.kind || 'open';
</script>

<template>
  <div v-if="question">
    <p class="text-xl font-bold mb-2">{{ question.payload.text }}</p>
    <MediaView v-if="question.payload.image" :src="question.payload.image" klass="w-full rounded-xl mb-4 max-h-48 object-cover" />

    <div v-if="kind() === 'mc'" class="space-y-2">
      <button v-for="(opt, i) in question.payload.options" :key="i"
        :disabled="locked"
        @click="choice = i; onSubmit({ choice: i })"
        :class="['w-full py-3 px-4 rounded-xl border font-semibold text-left transition',
          choice === i ? 'bg-cyan/20 border-cyan text-cyan' : 'bg-panel2 border-white/10',
          locked ? 'opacity-60' : 'hover:border-cyan/60']">
        <span class="text-neon mr-2">{{ 'ABCD'[i] }}</span>{{ opt }}
      </button>
    </div>
    <div v-else class="flex gap-2">
      <input v-model="text" :disabled="locked" placeholder="Jouw antwoord…"
        class="flex-1 px-4 py-3 rounded-xl bg-panel2 border border-white/10 focus:border-cyan outline-none"
        @keyup.enter="text.trim() && onSubmit({ text: text.trim() })" />
      <button @click="onSubmit({ text: text.trim() })" :disabled="locked || !text.trim()"
        class="px-5 rounded-xl bg-cyan text-ink font-bold disabled:opacity-40">OK</button>
    </div>
    <p v-if="submitted" class="mt-3 text-cyan text-sm">✓ Antwoord verzonden{{ locked ? '' : ' — je mag nog wijzigen' }}</p>
    <p v-if="locked" class="mt-2 text-pink text-sm">Vraag gesloten</p>
  </div>
</template>
