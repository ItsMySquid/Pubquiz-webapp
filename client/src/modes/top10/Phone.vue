<script setup lang="ts">
import { ref, watch, computed } from 'vue';
import { secondsLeft } from '../../composables/secondsLeft';
const props = defineProps<{ question: any; locked: boolean; top10?: any; meId?: number; myAnswer?: any; state?: any; onSubmit: (p: any) => void }>();
const guess = ref('');
const seconds = secondsLeft(() => props.state);
// Elke beurt begint met een leeg veld.
watch(() => [props.question?.id, props.top10?.turn_no], () => guess.value = '');
const p = computed(() => props.question?.payload || {});
const g = computed(() => props.top10 || {});
const revealed = computed(() => props.state?.phase === 'reveal');
const myTurn = computed(() => !props.locked && g.value.turn_player_id === props.meId);
const turnName = computed(() => g.value.order?.find((o: any) => o.id === g.value.turn_player_id)?.name);
const lives = computed(() => g.value.lives ?? 3);
const norm = (s: any) => String(s ?? '').trim().toLowerCase().replace(/[^a-z0-9à-ÿ ]/gi, '').replace(/\s+/g, ' ');
const hit = (text: string) => (g.value.found || []).find((f: any) => norm(f.text) === norm(text));
const mine = computed<string[]>(() => props.myAnswer?.payload?.guesses || []);
const waiting = computed(() => g.value.pending?.player_id === props.meId);
const tried = computed(() => !!guess.value.trim() && mine.value.some(x => norm(x) === norm(guess.value)));
const onBoard = computed(() => !!guess.value.trim() && !!hit(guess.value));
function send() {
  if (!guess.value.trim() || tried.value || onBoard.value) return;
  props.onSubmit({ guess: guess.value.trim(), turn: g.value.turn_no });
  guess.value = '';
}
</script>

<template>
  <div v-if="question" class="pub-phone">
    <div class="pub-card question">
      <h2>{{ p.title || 'Raad de top 10' }}</h2>
      <p class="t10-lives"><span class="chips" aria-hidden="true"><i v-for="n in 3" :key="n" :class="{ gone: n > lives }" /></span> {{ lives }} {{ lives === 1 ? 'leven' : 'levens' }}, {{ (g.found || []).length }} geraden</p>
    </div>

    <ul v-if="mine.length || waiting" class="t10-mine" aria-label="Jouw antwoorden">
      <li v-for="text in mine" :key="text" :class="hit(text) ? 'good' : 'bad'"><b>{{ hit(text) ? hit(text).rank : '×' }}</b><span>{{ text }}</span><small>{{ hit(text) ? 'plek ' + hit(text).rank : 'niet in de lijst' }}</small></li>
      <li v-if="waiting"><b>…</b><span>{{ g.pending.guess }}</span><small>de host kijkt</small></li>
    </ul>

    <p v-if="g.pending && !waiting && !g.done" class="pub-wait"><strong>{{ g.pending.name }}</strong> gokte “{{ g.pending.guess }}”. De host kijkt.</p>
    <p v-else-if="g.last && !g.done && !revealed" class="pub-wait">{{ g.last.late ? g.last.by + ' was te laat.' : g.last.by + ': “' + g.last.guess + '”, ' + (g.last.hit ? 'raak' : 'mis') + '.' }}</p>

    <div class="pub-bar">
      <p v-if="revealed || g.done" class="pub-result" :class="g.won ? 'good' : g.done ? 'bad' : ''" role="status">{{ g.won ? 'De hele lijst is geraden!' : g.done ? 'De levens zijn op.' : 'De lijst staat op het grote scherm.' }}</p>
      <form v-else-if="myTurn && !g.pending" class="stack" @submit.prevent="send">
        <p class="t10-mytime">Jij bent aan de beurt <b v-if="seconds !== null" role="timer">{{ seconds }}</b></p>
        <label class="pub-field"><span class="sr-only">Jouw antwoord</span><input v-model="guess" maxlength="2000" autocomplete="off" placeholder="Jouw antwoord" /></label>
        <p v-if="tried || onBoard" class="pub-wait" role="alert">{{ tried ? 'Die heb je al geprobeerd.' : 'Die staat al op het bord.' }}</p>
        <button type="submit" class="pub-action" :disabled="!guess.trim() || tried || onBoard">Zet mijn gok in</button>
      </form>
      <p v-else-if="!g.pending" class="pub-wait" role="status">{{ locked ? 'De ronde is gesloten.' : turnName + ' is aan de beurt' + (seconds !== null ? ', nog ' + seconds + ' s.' : '.') }}</p>
    </div>
  </div>
</template>
