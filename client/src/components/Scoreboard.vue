<script setup lang="ts">
import { computed } from 'vue';
import type { Score } from '../types';
const props = defineProps<{ scores: Score[]; big?: boolean; meId?: number }>();
const prevFirst = computed(() => props.scores[0]?.player_id);
const medals = ['🥇', '🥈', '🥉'];
</script>

<template>
  <div class="w-full">
    <transition-group name="fade" tag="div" class="space-y-2">
      <div v-for="s in scores" :key="s.player_id"
        :class="['flex items-center gap-3 rounded-xl px-4 transition-all',
          big ? 'py-3 text-2xl' : 'py-2 text-base',
          s.rank === 1 ? 'bg-neon/15 border border-neon/50' : 'bg-panel border border-white/5',
          s.player_id === meId ? 'ring-2 ring-cyan' : '']">
        <span :class="big ? 'w-12 text-3xl' : 'w-8'">{{ medals[s.rank - 1] ?? s.rank }}</span>
        <span class="flex-1 font-bold truncate" :class="s.rank === 1 ? 'text-neon' : ''">{{ s.name }}</span>
        <span class="font-black" :class="s.rank === 1 ? 'text-neon' : 'text-cyan'">{{ s.score }}</span>
      </div>
    </transition-group>
    <p v-if="!scores.length" class="text-white/40 text-center py-4">Nog geen scores</p>
  </div>
</template>
