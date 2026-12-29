<script setup lang="ts">
import { computed } from 'vue';
import { safeMedia } from '../../themes';
import Bubbles from '../../components/pub/Bubbles.vue';
import { grouped } from '../../composables/plates';
const props = defineProps<{ question: any; revealed: boolean; state: any; players?: any[]; answers?: number }>();
const p = computed(() => props.question?.payload || {});
const solution = computed(() => props.question?.answer || {});
const published = computed(() => props.revealed && !!props.state?.plaat?.published);
const answered = computed(() => props.revealed ? grouped(props.state?.plaat?.answers) : []);
const good = computed(() => answered.value.filter(a => a.good).reduce((sum, a) => sum + a.count, 0));
// Om de beurt links, rechts en (bij veel antwoorden) onder de foto: zo overlapt er niets.
const places = computed(() => answered.value.length > 10 ? 3 : 2);
const side = (place: number) => answered.value.filter((_, i) => i % places.value === place);
const size = computed(() => {
  const letters = answered.value.reduce((sum, a) => sum + Math.max(12, a.text.length), 0);
  return answered.value.length > 27 || letters > 900 ? 15 : answered.value.length > 18 || letters > 560 ? 18 : answered.value.length > 10 || letters > 280 ? 22 : 27;
});
</script>

<template>
  <div v-if="question" class="plate-screen" :class="{ around: answered.length, three: places === 3 }" :style="{ '--bubble': size + 'px' }">
    <Bubbles v-if="answered.length" class="plate-left" :items="side(0)" />
    <div class="plate-photo">
      <img v-if="safeMedia(p.image)" :src="p.image" alt="Vervaagde foto" />
      <img v-if="revealed && safeMedia(solution.image)" class="sharp" :src="solution.image" alt="De foto, scherp" />
    </div>
    <Bubbles v-if="answered.length" class="plate-right" :items="side(1)" :from="1" />
    <Bubbles v-if="places === 3 && answered.length" class="plate-below" :items="side(2)" :from="2" />
    <div class="plate-caption" role="status">
      <template v-if="!revealed">
        <h2>{{ p.text || 'Wat zie je op deze foto?' }}</h2>
        <p>{{ answers || 0 }} van {{ players?.length || 0 }} inzendingen<template v-if="state?.question_open === false">. Gesloten, de host kijkt na.</template></p>
      </template>
      <template v-else>
        <h2>{{ solution.text }}</h2>
        <p v-if="!published">De host maakt de uitslag bekend.</p>
        <p v-else>{{ good ? good + (good === 1 ? ' had het goed.' : ' hadden het goed.') : 'Niemand had het goed.' }}</p>
      </template>
    </div>
  </div>
</template>
