<script setup lang="ts">
import { computed } from 'vue';
import MemeImage from './MemeImage.vue';
const props = defineProps<{ question: any; revealed: boolean; state: any; players?: any[]; answers?: number }>();
const p = computed(() => props.question?.payload || {});
const meme = computed(() => props.state?.meme || { stage: 'make' });
const current = computed(() => meme.value.entries?.[meme.value.idx]);
const winners = computed<any[]>(() => meme.value.winners || []);
// Kolommen zo kiezen dat de miniaturen zo groot mogelijk blijven.
const columns = (count: number) => count <= 3 ? count || 1 : count <= 4 ? 2 : count <= 9 ? 3 : count <= 16 ? 4 : 6;
</script>

<template>
  <div v-if="question" class="meme-screen" :class="meme.stage">
    <template v-if="meme.stage === 'present' && current">
      <MemeImage class="meme-full" :src="p.image" :top="current.top" :bottom="current.bottom" />
      <p class="meme-counter" role="status">{{ meme.idx + 1 }} van {{ meme.entries.length }}</p>
    </template>
    <template v-else-if="meme.stage === 'overview'">
      <ol class="meme-wall" :style="{ '--cols': columns(meme.entries.length), '--rows': Math.ceil(meme.entries.length / columns(meme.entries.length)) }">
        <li v-for="(entry, i) in meme.entries" :key="entry.id"><MemeImage :src="p.image" :top="entry.top" :bottom="entry.bottom" /><span>{{ Number(i) + 1 }}</span></li>
      </ol>
      <p class="meme-line" role="status">Wie heeft gewonnen?</p>
    </template>
    <template v-else-if="meme.stage === 'awarded'">
      <ul v-if="winners.length" class="meme-wall winners" :style="{ '--cols': columns(winners.length), '--rows': Math.ceil(winners.length / columns(winners.length)) }">
        <li v-for="winner in winners" :key="winner.id"><MemeImage :src="p.image" :top="winner.top" :bottom="winner.bottom" /><p><strong>{{ winner.name }}</strong> +{{ winner.points }}</p></li>
      </ul>
      <p v-else class="meme-line" role="status">Geen punten deze keer.</p>
    </template>
    <template v-else>
      <MemeImage class="meme-full" :src="p.image" />
      <p class="meme-line" role="status">{{ answers || 0 }} van {{ players?.length || 0 }} memes binnen<template v-if="state?.question_open === false">. De host start de presentatie.</template></p>
    </template>
  </div>
</template>
