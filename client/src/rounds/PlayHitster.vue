<script setup lang="ts">
import { computed, ref, watch } from 'vue';

const props = defineProps<{ question: any; locked: boolean; submitted: boolean; timeline: any[]; myAnswer: any; target?: number; onSubmit: (p: any) => void }>();
const tl = computed(() => props.timeline || []);
const picked = ref<number | null>(null);
watch(() => props.question?.id, () => picked.value = props.myAnswer?.payload?.position ?? null);
const result = computed(() => props.myAnswer?.score);
const slots = computed(() => Array.from({ length: tl.value.length + 1 }, (_, i) => i));
</script>

<template>
  <div v-if="question">
    <p class="text-center text-xs uppercase tracking-widest text-cyan">Gezamenlijke tijdlijn — {{ tl.length }}/{{ target || 10 }} kaarten</p>
    <p class="text-center text-lg font-bold mb-1 mt-1">🎵 Nummer {{ question.idx + 1 }} wordt gespeeld</p>
    <p class="text-center text-white/50 text-sm mb-4">Kijk op het scherm waar de plekken zitten en kies een optie</p>

    <!-- Genummerde optielijst: tijdlijn is op het grote scherm te zien -->
    <div class="space-y-2">
      <button v-for="slot in slots" :key="slot" :disabled="locked"
        @click="picked = slot; onSubmit({ position: slot })"
        :class="['w-full py-4 rounded-xl border-2 font-black text-xl transition flex items-center justify-between px-5',
          picked === slot ? 'bg-neon text-ink border-neon pop' : 'bg-panel2 border-cyan/40 text-cyan',
          locked ? 'opacity-70' : 'hover:bg-cyan/10']">
        <span>Optie {{ slot + 1 }}</span>
        <span class="text-xs font-normal opacity-70">{{ slot === 0 ? 'helemaal links' : slot === tl.length ? 'helemaal rechts' : 'tussen ' + slot + ' en ' + (slot + 1) }}</span>
      </button>
    </div>

    <p v-if="submitted && !locked" class="mt-3 text-cyan text-sm text-center">✓ Optie {{ (picked ?? 0) + 1 }} vastgelegd — aanpassen kan nog</p>
    <div v-if="locked && result !== null && result !== undefined" class="mt-4 p-4 rounded-xl text-center pop"
      :class="result > 0 ? 'bg-green-500/15 border border-green-400/40' : 'bg-pink/10 border border-pink/30'">
      <p class="font-bold" :class="result > 0 ? 'text-green-300' : 'text-pink'">
        {{ result > 0 ? '🎉 Jij had het goed!' : '💨 Jouw plek was niet goed.' }}
      </p>
      <p class="text-xs text-white/50 mt-1">Het kaartje komt erop als de meerderheid goed zat.</p>
    </div>
    <p v-else-if="locked" class="mt-3 text-pink text-sm text-center">Plaatsing gesloten</p>
  </div>
</template>
