<script setup lang="ts">
import { computed, ref, onMounted, watch } from 'vue';
import { DEFAULT_RULES } from '../rounds/rules';

const props = defineProps<{ roundIdx: number; roundCount: number; title?: string; type?: string; rules?: string | string[]; big?: boolean }>();
const rules = computed(() => {
  const r = Array.isArray(props.rules) ? props.rules.filter(s => s.trim()) : props.rules?.trim() ? [props.rules.trim()] : [];
  return r.length ? r : (DEFAULT_RULES[props.type || ''] || []);
});
const showRules = ref(false);
let t: any;
const start = () => { clearTimeout(t); showRules.value = false; t = setTimeout(() => showRules.value = true, 3000); };
onMounted(start);
watch(() => props.roundIdx, start);
</script>

<template>
  <div class="flex flex-col items-center justify-center text-center">
    <p :class="['uppercase tracking-[.4em] text-cyan mb-4', big ? 'text-2xl' : 'text-sm']">
      Ronde {{ roundIdx + 1 }} van {{ roundCount }}
    </p>
    <h1 :class="['font-black pop', big ? 'text-8xl' : 'text-3xl']">{{ title }}</h1>
    <transition name="fade">
      <div v-if="showRules" :class="['mt-8 rounded-2xl bg-panel2 border border-cyan/20 slideup text-left', big ? 'px-10 py-6 text-2xl max-w-3xl' : 'px-5 py-3 text-sm']">
        <p v-for="(r, i) in rules" :key="i" class="text-white/70" :class="i > 0 ? 'mt-2' : ''">📜 {{ r }}</p>
      </div>
    </transition>
  </div>
</template>
