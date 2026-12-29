<script setup lang="ts">
import { computed } from 'vue';
import { safeMedia } from '../../themes';
const props = defineProps<{ question: any; revealed: boolean; state: any; players?: any[]; answers?: number }>();
const p = computed(() => props.question?.payload || {});
const solution = computed(() => props.question?.answer || {});
const good = computed<string[]>(() => (props.state?.results || []).filter((r: any) => r.score > 0).map((r: any) => r.name));
const published = computed(() => props.revealed && !!props.state?.plaat?.published);
</script>

<template>
  <div v-if="question" class="plate-screen">
    <div class="plate-photo">
      <img v-if="safeMedia(p.image)" :src="p.image" alt="Vervaagde foto" />
      <img v-if="revealed && safeMedia(solution.image)" class="sharp" :src="solution.image" alt="De foto, scherp" />
    </div>
    <div class="plate-caption" role="status">
      <template v-if="!revealed">
        <h2>{{ p.text || 'Wat zie je op deze foto?' }}</h2>
        <p>{{ answers || 0 }} van {{ players?.length || 0 }} inzendingen<template v-if="state?.question_open === false">. Gesloten, de host kijkt na.</template></p>
      </template>
      <template v-else>
        <h2>{{ solution.text }}</h2>
        <p v-if="!published">De host maakt de uitslag bekend.</p>
        <p v-else>{{ good.length ? 'Goed geraden: ' + good.join(', ') : 'Niemand had het goed.' }}</p>
      </template>
    </div>
  </div>
</template>
