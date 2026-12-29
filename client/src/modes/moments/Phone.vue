<script setup lang="ts">
import { ref, computed, watch, onUnmounted } from 'vue';
import { moments, SUSPENSE } from './wall';
const props = defineProps<{ state: any; question: any; locked: boolean; myAnswer?: any; onSubmit: (p: any) => void }>();
const p = computed(() => props.question?.payload || {});
const list = computed(() => moments(p.value));
const mine = computed<number | null>(() => props.myAnswer?.payload?.choice ?? null);
const pick = ref<number | null>(null);
const shown = computed(() => mine.value ?? pick.value);
const revealed = computed(() => props.state.phase !== 'question');
// De telefoon verklapt de winnaar niet eerder dan het grote scherm.
const ready = ref(false);
let timer: ReturnType<typeof setTimeout>;
watch(revealed, value => { clearTimeout(timer); ready.value = false; if (value) timer = setTimeout(() => ready.value = true, SUSPENSE); }, { immediate: true });
onUnmounted(() => clearTimeout(timer));
const winners = computed<number[]>(() => ready.value ? props.question?.answer?.winners || [] : []);
</script>

<template>
  <div v-if="question" class="pub-phone memory-phone">
    <div class="pub-card question"><h2>{{ p.category || 'Onze momenten' }}</h2></div>
    <div class="pub-picks">
      <button v-for="(m, i) in list" :key="m.index" type="button" class="pub-pick" :class="{ right: winners.includes(m.index) }"
        :disabled="revealed || locked || mine !== null" :aria-pressed="shown === m.index" @click="pick = m.index">
        <b aria-hidden="true">{{ i + 1 }}.</b> <span>{{ m.title || 'Moment ' + (i + 1) }}</span>
      </button>
    </div>
    <div class="pub-bar">
      <p v-if="revealed" class="pub-wait" role="status">{{ !ready ? 'Kijk naar het grote scherm…' : !winners.length ? 'Er is niet gestemd.' : winners.length > 1 ? 'Gelijkspel' : 'De favoriet staat groen.' }}</p>
      <p v-else-if="mine !== null" class="pub-wait" role="status">Je stem staat vast.</p>
      <p v-else-if="locked" class="pub-wait" role="status">De stemming is gesloten.</p>
      <button v-else type="button" class="pub-action" :disabled="pick === null" @click="onSubmit({ choice: pick })">Stem vastzetten</button>
    </div>
  </div>
</template>
