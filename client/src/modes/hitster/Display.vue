<script setup lang="ts">
import { computed } from 'vue';
import HitsterCard from '../../components/HitsterCard.vue';

const props = defineProps<{ question: any; revealed: boolean; timeline?: any[]; target?: number; won?: boolean }>();
const a = computed(() => props.question?.answer || {});
const tl = computed(() => props.timeline || []);
const target = computed(() => props.target || 10);
const placed = computed(() => props.revealed && tl.value.some(c => c.title === a.value.title && c.year === a.value.year));
</script>

<template>
  <div v-if="question" class="text-center">
    <!-- Voortgang -->
    <div class="flex items-center justify-center gap-3 mb-6">
      <p class="text-xl font-bold text-cyan">🃏 {{ tl.length }} / {{ target }} kaarten</p>
      <span v-if="won" class="px-4 py-1 rounded-full bg-neon text-ink font-black pop">🏆 GEWONNEN!</span>
    </div>

    <!-- Gedeelde tijdlijn met optienummers -->
    <div v-if="tl.length" class="mb-8 overflow-x-auto pb-2">
      <div class="flex items-center justify-center gap-2 min-w-max">
        <template v-for="i in tl.length + 1" :key="i">
          <span class="shrink-0 w-9 h-9 rounded-lg border-2 border-dashed border-cyan/40 text-cyan font-black flex items-center justify-center">{{ i }}</span>
          <HitsterCard v-if="i <= tl.length" :card="tl[i - 1]" size="sm" />
        </template>
      </div>
    </div>

    <!-- Reveal -->
    <div v-if="revealed" class="pop">
      <HitsterCard v-if="a.title" :card="a" class="mx-auto mb-6" />
      <p class="text-6xl font-black text-neon glow mb-3">{{ a.year }}</p>
      <p class="text-4xl font-bold">{{ a.title }}</p>
      <p class="text-2xl text-cyan">{{ a.artist }}</p>
      <p class="text-2xl mt-4 font-bold" :class="placed ? 'text-green-300' : 'text-pink'">
        {{ placed ? '✓ Meerderheid goed — kaartje erbij!' : '✗ Minderheid goed — geen kaartje erbij' }}
      </p>
    </div>

    <!-- Tijdens spelen -->
    <div v-else class="flex items-center justify-center gap-8">
      <div class="w-40 h-40 rounded-full bg-gradient-to-br from-panel2 to-black border-8 border-panel flex items-center justify-center animate-[spin_4s_linear_infinite] shrink-0">
        <div class="w-14 h-14 rounded-full bg-neon"></div>
      </div>
      <div class="text-left">
        <p class="text-5xl font-black mb-2">🎵 Nummer {{ question.idx + 1 }}</p>
        <p class="text-xl text-white/60">Overleg en kies op je telefoon een positie:</p>
        <p class="text-lg text-white/40">1 = helemaal links (oudst) · {{ tl.length + 1 }} = helemaal rechts (nieuwst)</p>
      </div>
    </div>
  </div>
</template>
