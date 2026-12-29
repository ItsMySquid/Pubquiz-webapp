<script setup lang="ts">
import { computed } from 'vue';
const props = defineProps<{ question: any; results?: any[]; revealed?: boolean; meme?: any }>();
const q = () => props.question?.payload || {};
const stage = computed(() => props.meme?.stage || 'caption');
const caps = computed(() => props.meme?.captions || []);
const cur = computed(() => caps.value[props.meme?.idx || 0]);
</script>

<template>
  <div v-if="question" class="h-full flex flex-col items-center">
    <p class="text-2xl font-black mb-4">😂 {{ q().text || 'Meme ronde' }}</p>
    <div class="relative rounded-2xl overflow-hidden max-h-[46vh]">
      <img v-if="q().image" :src="q().image" class="max-h-[46vh] object-contain rounded-2xl" />
      <!-- huidige caption als meme-tekst onderaan -->
      <p v-if="stage === 'review' && cur"
        class="absolute bottom-0 inset-x-0 text-center text-2xl font-black uppercase px-4 py-3 bg-black/60 text-white"
        style="text-shadow: 2px 2px 0 #000, -2px 2px 0 #000">{{ cur.caption }}</p>
    </div>

    <p v-if="stage === 'caption'" class="text-white/50 text-xl mt-5">Iedereen bedenkt nu een caption op de telefoon…</p>
    <p v-else-if="stage === 'review' && cur" class="text-white/40 mt-4">Caption {{ (meme?.idx ?? 0) + 1 }} van {{ caps.length }}</p>
    <p v-else-if="stage === 'review'" class="text-white/40 mt-4">Geen captions — host: ga door naar de stemming</p>

    <template v-else-if="stage === 'vote'">
      <p class="text-2xl font-black text-neon mt-5 mb-3">🗳️ Stem nu op je telefoon!</p>
      <div class="grid grid-cols-2 gap-2 w-full max-w-4xl">
        <p v-for="(c, i) in caps" :key="i" class="p-3 rounded-xl bg-panel2 border border-white/10 font-semibold">{{ c.caption }}</p>
      </div>
      <p class="text-white/40 mt-3">{{ meme?.voters?.length || 0 }} gestemd</p>
    </template>

    <template v-else-if="stage === 'done'">
      <div class="mt-5 text-center pop">
        <p class="text-5xl mb-3">🏆</p>
        <p class="text-3xl font-black uppercase" style="text-shadow: 2px 2px 0 #000">“{{ caps[meme?.winner]?.caption }}”</p>
        <p class="text-neon text-2xl font-bold mt-2">— {{ caps[meme?.winner]?.name }} wint!</p>
        <p class="text-white/40 mt-1">{{ meme?.tally?.[meme?.winner] || 0 }} stemmen</p>
      </div>
    </template>
  </div>
</template>
