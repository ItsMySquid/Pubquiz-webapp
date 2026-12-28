<script setup lang="ts">
import { ref, watch, computed } from 'vue';
const props = defineProps<{ question: any; locked: boolean; submitted: boolean; top10: any; meId?: number; onSubmit: (p: any) => void }>();
const guess = ref('');
watch(() => props.question?.id, () => guess.value = '');
const p = computed(() => props.question?.payload || {});
const g = computed(() => props.top10 || {});
const myTurn = computed(() => !props.locked && g.value.turn_player_id === props.meId);
const turnName = computed(() => g.value.order?.find((o: any) => o.id === g.value.turn_player_id)?.name);
const lives = computed(() => g.value.lives ?? 3);
const send = () => { if (guess.value.trim()) { props.onSubmit({ guess: guess.value.trim() }); guess.value = ''; } };
</script>

<template>
  <div v-if="question">
    <p class="text-xs uppercase tracking-widest text-cyan mb-1">{{ p.category }}</p>
    <p class="text-xl font-bold mb-3">{{ p.title || 'Raad de top 10' }}</p>

    <!-- Gedeelde teamlevens -->
    <p class="mb-4 text-lg">Teamlevens: <span class="tracking-widest">{{ '❤️'.repeat(lives) }}{{ '🖤'.repeat(Math.max(0, 3 - lives)) }}</span></p>

    <!-- Gevonden items -->
    <div v-if="g.found_items?.length" class="flex flex-wrap gap-1.5 mb-4">
      <span v-for="f in g.found_items" :key="f.rank" class="px-2 py-1 rounded-lg bg-green-500/15 border border-green-400/40 text-green-300 text-xs font-bold">#{{ f.rank }} {{ f.text }}</span>
    </div>

    <div v-if="g.pending && g.done !== true" class="p-4 rounded-xl bg-panel2 text-center mb-3">
      <p class="text-white/60">⏳ <b class="text-cyan">{{ g.pending.name }}</b> gokte “{{ g.pending.guess }}” — de host beoordeelt…</p>
    </div>
    <div v-if="myTurn && g.done !== true && !g.pending" class="pop">
      <p class="text-neon font-bold mb-2">Jij bent aan de beurt!</p>
      <div class="flex gap-2">
        <input v-model="guess" placeholder="Jouw gok…" @keyup.enter="send"
          class="flex-1 px-4 py-3 rounded-xl bg-panel2 border border-neon/50 text-lg font-bold outline-none focus:border-neon" />
        <button @click="send" :disabled="!guess.trim()" class="px-5 rounded-xl bg-neon text-ink font-black disabled:opacity-40">Gok!</button>
      </div>
    </div>
    <div v-else-if="g.done !== true && !g.pending" class="p-4 rounded-xl bg-panel2 text-center">
      <p class="text-white/50">⏳ <b class="text-cyan">{{ turnName }}</b> is aan de beurt…</p>
    </div>
    <div v-else class="p-4 rounded-xl text-center font-bold" :class="g.won ? 'bg-green-500/15 text-green-300' : 'bg-pink/10 text-pink'">
      {{ g.won ? '🎉 Alle 10 geraden!' : '💀 Teamlevens op — verloren!' }}
    </div>

    <p v-if="g.last" class="mt-3 text-sm text-center text-white/60">
      Laatste gok: <b>{{ g.last.by }}</b> — “{{ g.last.guess }}” {{ g.last.hit ? '→ ✓ ' + g.last.hit : '→ ✗' }}
    </p>
  </div>
</template>
