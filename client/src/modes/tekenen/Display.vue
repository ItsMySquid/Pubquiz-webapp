<script setup lang="ts">
import MediaView from '../../components/MediaView.vue';
const props = defineProps<{ question: any; results?: any[]; revealed?: boolean }>();
const q = () => props.question?.payload || {};
const isVideo = (src: string) => /\.(mp4|webm|mov|quicktime)/i.test(src || '');
</script>

<template>
  <div v-if="question" class="h-full flex flex-col">
    <p class="text-3xl font-black mb-4">✏️ Teken: <span class="text-neon">{{ q().text }}</span></p>
    <MediaView v-if="q().image && isVideo(q().image)" :src="q().image" klass="max-h-40 rounded-xl mb-3 object-contain" />
    <img v-else-if="q().image" :src="q().image"
      :class="['max-h-40 rounded-xl mb-3 object-contain transition-all duration-1000', revealed ? '' : 'blur-md opacity-70 scale-[0.98]']" />
    <template v-if="!revealed || !results?.length">
      <p class="text-white/50 text-xl mt-6">Iedereen tekent nu op zijn of haar telefoon…</p>
    </template>
    <div v-else class="grid grid-cols-3 gap-3 mt-2 overflow-auto">
      <div v-for="r in results" :key="r.player_id" class="rounded-xl bg-panel2 border border-white/10 p-2">
        <img v-if="r.payload?.image" :src="r.payload.image" class="w-full rounded-lg bg-[#0b0f1a]" />
        <div class="flex justify-between items-center mt-1 px-1">
          <span class="font-bold text-sm">{{ r.name }}</span>
          <span class="text-sm" :class="r.score === null || r.score === undefined ? 'text-white/40' : r.score > 0 ? 'text-green-400' : 'text-pink'">
            {{ r.score === null || r.score === undefined ? '⏳' : r.score > 0 ? '✓ +' + r.score : '✗' }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>
