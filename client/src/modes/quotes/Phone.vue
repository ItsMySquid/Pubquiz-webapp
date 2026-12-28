<script setup lang="ts">
import { ref, watch, computed } from 'vue';
import MediaView from '../../components/MediaView.vue';
const props = defineProps<{ question: any; people: string[]; locked: boolean; submitted: boolean; onSubmit: (p: any) => void }>();
const pick = ref<string | null>(null);
watch(() => props.question?.id, () => pick.value = null);
const q = () => props.question?.payload || {};
const options = computed(() => (q().options?.filter(Boolean).length ? q().options.filter(Boolean) : props.people));
</script>

<template>
  <div v-if="question">
    <div class="p-4 rounded-2xl bg-panel2 border-l-4 border-pink mb-4">
      <p class="text-lg italic">“{{ q().quote }}”</p>
      <p v-if="q().date" class="text-white/40 text-xs mt-2">{{ q().date }}</p>
    </div>
    <MediaView v-if="q().image" :src="q().image" klass="w-full rounded-xl mb-4 max-h-44 object-cover" />
    <p class="text-sm text-white/60 mb-2">Van wie is deze quote?</p>
    <div class="grid grid-cols-2 gap-2">
      <button v-for="n in options" :key="n" :disabled="locked"
        @click="pick = n; onSubmit({ sender: n })"
        :class="['py-3 rounded-xl border font-semibold transition',
          pick === n ? 'bg-pink/20 border-pink text-pink' : 'bg-panel2 border-white/10 hover:border-pink/50',
          locked ? 'opacity-60' : '']">
        {{ n }}
      </button>
    </div>
    <p v-if="submitted" class="mt-3 text-cyan text-sm">✓ Keuze verzonden</p>
    <p v-if="locked" class="mt-2 text-pink text-sm">Stemmen gesloten</p>
  </div>
</template>
