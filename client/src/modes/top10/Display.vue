<script setup lang="ts">
import { computed } from 'vue';
const props = defineProps<{ question: any; revealed: boolean; top10: any }>();
const p = computed(() => props.question?.payload || {});
const items = computed(() => props.question?.answer?.items || []);
const g = computed(() => props.top10 || {});
const count = computed(() => p.value.count || items.value.length || 10);
const foundAt = (rank: number) => (g.value.found || []).find((f: any) => f.rank === rank);
const textFor = (rank: number) => foundAt(rank)?.text || items.value.find((i: any) => i.rank === rank)?.text || '—';
const turnName = computed(() => g.value.order?.find((o: any) => o.id === g.value.turn_player_id)?.name);
</script>

<template>
  <div v-if="question" class="max-w-5xl mx-auto text-center">
    <p class="text-xl uppercase tracking-[.3em] text-cyan mb-2">{{ p.category }}</p>
    <h2 class="text-5xl font-black mb-6">{{ p.title || 'Top 10' }}</h2>

    <!-- Beurt + gedeelde teamlevens -->
    <div v-if="!revealed && g.order?.length" class="mb-6">
      <p class="text-3xl mb-3 tracking-widest">{{ '❤️'.repeat(g.lives ?? 3) }}{{ '🖤'.repeat(Math.max(0, 3 - (g.lives ?? 3))) }}</p>
      <p class="text-2xl mb-3">🎯 Aan de beurt: <b class="text-neon glow">{{ turnName }}</b></p>
      <div class="flex flex-wrap justify-center gap-2">
        <span v-for="o in g.order" :key="o.id"
          :class="['px-3 py-1.5 rounded-full text-sm border',
            o.id === g.turn_player_id ? 'bg-neon/20 border-neon text-neon font-bold' : 'bg-panel2 border-white/10']">
          {{ o.name }}
        </span>
      </div>
    </div>

    <!-- 10 slots -->
    <div class="grid grid-cols-2 gap-x-8 gap-y-2 text-left mb-6">
      <div v-for="rank in count" :key="rank"
        :class="['flex items-center gap-3 p-3 rounded-xl',
          revealed || foundAt(rank) ? 'bg-panel2' : 'bg-panel',
          revealed && !foundAt(rank) ? 'border border-pink/40 opacity-70' : '',
          foundAt(rank) && !revealed ? 'border border-green-400/40 slideup' : '']">
        <span class="text-2xl font-black w-10" :class="rank <= 3 ? 'text-neon' : 'text-white/40'">{{ rank }}</span>
        <span class="text-xl font-semibold">{{ (revealed || foundAt(rank)) ? textFor(rank) : '???' }}</span>
      </div>
    </div>

    <p v-if="g.pending && !revealed" class="text-2xl text-cyan pop mb-2">
      ⏳ <b>{{ g.pending.name }}</b> gokt: “{{ g.pending.guess }}” — de host beoordeelt…
    </p>
    <p v-else-if="g.last && !revealed" class="text-xl text-white/60">
      <b>{{ g.last.by }}</b> gokte “{{ g.last.guess }}” <span :class="g.last.hit ? 'text-green-300' : 'text-pink'">{{ g.last.hit ? '→ ✓ ' + g.last.hit : '→ ✗ leven kwijt' }}</span>
    </p>

    <!-- Win / verlies -->
    <div v-if="revealed" class="pop mt-6">
      <div v-if="g.won" class="p-6 rounded-3xl bg-neon/15 border-2 border-neon">
        <p class="text-5xl font-black text-neon glow mb-2">🎉 GEWONNEN!</p>
        <p class="text-3xl">Alle {{ count }} geraden — <b>de host neemt een shotje! 🥃</b></p>
      </div>
      <div v-else class="p-6 rounded-3xl bg-pink/10 border-2 border-pink/40">
        <p class="text-5xl font-black text-pink mb-2">💀 VERLOREN</p>
        <p class="text-2xl text-white/60">De 3 teamlevens waren op voordat de top {{ count }} compleet was.</p>
      </div>
    </div>
    <p v-else class="text-xl text-white/40 mt-2">Om de beurt gokken — een foute gok kost het team een leven</p>
  </div>
</template>
