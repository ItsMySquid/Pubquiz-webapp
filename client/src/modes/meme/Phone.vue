<script setup lang="ts">
import { ref, computed } from 'vue';
const props = defineProps<{ question: any; players: any[]; locked: boolean; submitted: boolean; meId?: number; meme?: any; onSubmit: (p: any) => void }>();
const q = () => props.question?.payload || {};
const caption = ref('');
const voted = ref<number | null>(null);
const stage = computed(() => props.meme?.stage || 'caption');
const hasVoted = computed(() => voted.value !== null || (props.meme?.voters || []).includes(props.meId));
function send() { const c = caption.value.trim(); if (c) props.onSubmit({ caption: c.slice(0, 200) }); }
function vote(i: number) { voted.value = i; props.onSubmit({ vote: i }); }
</script>

<template>
  <div v-if="question">
    <img v-if="q().image" :src="q().image" class="w-full rounded-xl mb-3 max-h-52 object-cover" />

    <!-- caption invullen -->
    <template v-if="stage === 'caption'">
      <p class="text-lg font-bold mb-3">😂 {{ q().text || 'Bedenk de beste caption!' }}</p>
      <template v-if="!submitted">
        <textarea v-model="caption" rows="2" maxlength="200" placeholder="Jouw caption…"
          class="w-full px-3 py-2 rounded-xl bg-panel2 border border-white/10 mb-2" />
        <button @click="send" :disabled="locked || !caption.trim()"
          class="w-full py-3 rounded-xl bg-neon text-ink font-bold disabled:opacity-40">Verstuur caption</button>
      </template>
      <p v-else class="text-cyan text-sm">✓ Caption verzonden — wacht tot de tijd om is</p>
    </template>

    <!-- host loopt captions af -->
    <div v-else-if="stage === 'review'" class="p-6 rounded-2xl bg-panel2 border border-white/10 text-center">
      <p class="text-4xl mb-2">👀</p>
      <p class="text-lg font-bold">Kijk naar het grote scherm!</p>
      <p class="text-white/50 text-sm mt-1">De host loopt alle captions door…</p>
    </div>

    <!-- stemmen -->
    <div v-else-if="stage === 'vote'">
      <p class="text-lg font-bold mb-3">🗳️ Stem op de grappigste caption!</p>
      <div class="stack">
        <button v-for="(c, i) in meme?.captions || []" :key="i" :disabled="hasVoted"
          @click="vote(i)"
          :class="['p-3 rounded-xl border text-left font-semibold transition',
            voted === i ? 'bg-neon/20 border-neon text-neon' : 'bg-panel2 border-white/10 hover:border-neon/50',
            hasVoted && voted !== i ? 'opacity-40' : '']">
          {{ c.caption || `Caption ${i + 1}` }}
        </button>
      </div>
      <p v-if="hasVoted" class="text-cyan text-sm mt-2">✓ Stem uitgebracht</p>
    </div>

    <!-- klaar -->
    <div v-else class="p-6 rounded-2xl bg-panel2 border border-white/10 text-center">
      <p class="text-4xl mb-2">🏆</p>
      <p class="text-lg font-bold">Kijk naar het scherm voor de winnaar!</p>
    </div>
  </div>
</template>
