<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Board from './Board.vue';
const props = defineProps<{ state: any; question: any; locked: boolean; myAnswer?: any; meId?: number; onSubmit: (p: any) => unknown }>();
const sketch = computed(() => props.state.sketch || { stage: 'pick' });
const revealed = computed(() => props.state.phase !== 'question');
const artist = computed(() => sketch.value.drawer?.id === props.meId);
const mine = computed<string>(() => props.myAnswer?.payload?.text || '');
const score = computed(() => props.myAnswer?.score);
const board = ref<InstanceType<typeof Board> | null>(null);
const guess = ref(''), sending = ref(false);
async function hand() {
  if (!board.value || sending.value) return;
  sending.value = true;
  try { await props.onSubmit({ image: board.value.image() }); } finally { sending.value = false; }
}
// Is de tekentijd om, dan gaat wat er op papier staat vanzelf mee.
watch(() => !revealed.value && sketch.value.stage === 'draw' && artist.value && props.locked && !!board.value, due => { if (due) hand(); }, { immediate: true, flush: 'post' });
const send = () => { if (guess.value.trim()) props.onSubmit({ text: guess.value.trim() }); };
</script>

<template>
  <div v-if="question" class="pub-phone sketch-phone">
    <template v-if="!revealed && sketch.stage === 'draw' && artist">
      <p class="sketch-task">{{ sketch.assignment }}</p>
      <Board ref="board" :store-key="'sketch-' + state.code + '-' + question.id" />
      <button type="button" class="pub-action" :disabled="sending" @click="hand">Tekening klaar</button>
    </template>
    <template v-else>
      <p v-if="!revealed && sketch.stage === 'pick'" class="sketch-status" role="status"><template v-if="artist">Jij gaat tekenen! Wacht op de host.</template><template v-else><strong>{{ sketch.drawer?.name }}</strong> gaat tekenen.</template></p>
      <p v-else-if="!revealed && sketch.stage === 'draw'" class="sketch-status" role="status"><strong>{{ sketch.drawer?.name }}</strong> is aan het tekenen.</p>
      <p v-if="revealed && sketch.skipped" class="sketch-status" role="status">Deze tekening is overgeslagen.</p>
      <img v-if="sketch.image" class="sketch-shown" :src="sketch.image" :alt="'Tekening van ' + (sketch.drawer?.name || 'de tekenaar')" />
      <template v-if="revealed && !sketch.skipped">
        <p class="sketch-solution">{{ sketch.assignment }}</p>
        <p class="sketch-outcome" :class="sketch.winners?.length ? 'good' : 'bad'" role="status">{{ sketch.winners?.length ? 'Geraden! De host neemt een shotje.' : 'Niet geraden! Iedereen neemt een shotje.' }}</p>
        <p v-if="mine" class="sketch-mine">Jouw gok: <strong>{{ mine }}</strong>{{ score > 0 ? ', goed, +' + score : ', fout' }}</p>
      </template>
      <form v-else-if="!revealed && sketch.stage === 'guess'" class="pub-bar" @submit.prevent="send">
        <p v-if="artist" class="pub-wait" role="status">De anderen raden wat dit is.</p>
        <p v-else-if="mine" class="pub-wait" role="status">Jouw gok: {{ mine }}</p>
        <p v-else-if="locked" class="pub-wait" role="status">Het raden is gesloten.</p>
        <template v-else>
          <label class="pub-field"><span class="sr-only">Jouw gok</span><input v-model="guess" maxlength="100" placeholder="Wat is dit?" autocomplete="off" enterkeyhint="send" /></label>
          <button type="submit" class="pub-action" :disabled="!guess.trim()">Verstuur mijn gok</button>
        </template>
      </form>
    </template>
  </div>
</template>
