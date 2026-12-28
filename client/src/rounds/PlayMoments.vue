<script setup lang="ts">
import { ref, watch, computed } from 'vue';
const props = defineProps<{ question: any; locked: boolean; submitted: boolean; onSubmit: (p: any) => void }>();
const pick = ref<number | null>(null);
watch(() => props.question?.id, () => pick.value = null);
const p = computed(() => props.question?.payload || {});
</script>

<template>
  <div v-if="question">
    <p class="text-xs uppercase tracking-widest text-pink mb-1">{{ p.category }}</p>
    <p class="text-xl font-bold mb-4">Stem op het beste moment!</p>
    <div class="space-y-2">
      <button v-for="(c, i) in p.nominees || []" :key="i" :disabled="locked"
        @click="pick = i; onSubmit({ choice: i })"
        :class="['w-full p-4 rounded-xl border text-left transition',
          pick === i ? 'bg-neon/15 border-neon' : 'bg-panel2 border-white/10 hover:border-neon/50',
          locked ? 'opacity-60' : '']">
        <p class="font-bold">{{ c.title }}</p>
        <p class="text-white/50 text-sm">{{ c.description }}</p>
      </button>
    </div>
    <p class="text-white/40 text-xs mt-3">Je stem is anoniem tot de uitslag.</p>
    <p v-if="submitted" class="mt-2 text-cyan text-sm">✓ Gestemd</p>
    <p v-if="locked" class="mt-2 text-pink text-sm">Stemronde gesloten</p>
  </div>
</template>
