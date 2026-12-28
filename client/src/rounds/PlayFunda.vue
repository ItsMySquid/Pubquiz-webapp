<script setup lang="ts">
import { ref, watch, computed } from 'vue';
const props = defineProps<{ question: any; locked: boolean; submitted: boolean; onSubmit: (p: any) => void }>();
const amount = ref(''); const choice = ref<number | null>(null);
watch(() => props.question?.id, () => { amount.value = ''; choice.value = null; });
const p = computed(() => props.question?.payload || {});
const options = computed(() => (p.value.options?.length === 4 ? p.value.options : null));
const fmt = (n: any) => '€ ' + Number(n).toLocaleString('nl-NL');
const send = () => { const n = +amount.value.replace(/[^0-9]/g, ''); if (n > 0) props.onSubmit({ amount: n }); };
</script>

<template>
  <div v-if="question">
    <p class="text-xl font-bold mb-1">{{ p.title || 'Wat kost dit huis?' }}</p>
    <p class="text-white/60 text-sm mb-3">
      {{ [p.location, p.area && p.area + ' m²', p.buildYear].filter(Boolean).join(' · ') }}
    </p>
    <a v-if="p.fundaUrl" :href="p.fundaUrl" target="_blank" class="text-cyan text-sm underline mb-3 inline-block">Bekijk op Funda ↗</a>

    <div v-if="options" class="space-y-2 mt-3">
      <button v-for="(o, i) in options" :key="i" :disabled="locked"
        @click="choice = i; onSubmit({ choice: i })"
        :class="['w-full py-3 px-4 rounded-xl border font-bold text-left transition',
          choice === i ? 'bg-neon/20 border-neon text-neon' : 'bg-panel2 border-white/10',
          locked ? 'opacity-60' : 'hover:border-neon/60']">
        <span class="text-white/40 mr-2">{{ 'ABCD'[i] }}</span>{{ fmt(o) }}
      </button>
    </div>
    <div v-else class="flex gap-2 items-center mt-2">
      <span class="text-2xl text-neon font-bold">€</span>
      <input v-model="amount" :disabled="locked" inputmode="numeric" placeholder="Vraagprijs…"
        class="flex-1 px-4 py-3 rounded-xl bg-panel2 border border-white/10 text-xl font-bold focus:border-neon outline-none"
        @keyup.enter="send" />
      <button @click="send" :disabled="locked || !amount" class="px-5 py-3 rounded-xl bg-neon text-ink font-black disabled:opacity-40">Taxeer!</button>
    </div>
    <p v-if="submitted" class="mt-3 text-cyan text-sm">✓ Taxatie verzonden</p>
    <p v-if="locked" class="mt-2 text-pink text-sm">Vraag gesloten</p>
  </div>
</template>
