<script setup lang="ts">
import { computed } from 'vue';
import { secondsLeft } from '../../composables/secondsLeft';
const props = defineProps<{ question: any; revealed: boolean; top10?: any; state?: any }>();
const p = computed(() => props.question?.payload || {});
const items = computed(() => props.question?.answer?.items || []);
const g = computed(() => props.top10 || {});
const count = computed(() => p.value.count || items.value.length || 10);
const foundAt = (rank: number) => (g.value.found || []).find((f: any) => f.rank === rank);
const textFor = (rank: number) => foundAt(rank)?.text || items.value.find((i: any) => i.rank === rank)?.text || '—';
const open = (rank: number) => props.revealed || !!foundAt(rank);
const turnName = computed(() => g.value.order?.find((o: any) => o.id === g.value.turn_player_id)?.name);
const lives = computed(() => g.value.lives ?? 3);
const seconds = secondsLeft(() => props.state);
</script>

<template>
  <div v-if="question" class="pub-screen t10-screen">
    <header class="t10-head">
      <div><p v-if="p.category" class="pub-round">{{ p.category }}</p><h2>{{ p.title || 'Top 10' }}</h2></div>
      <div v-if="!revealed && g.order?.length" class="t10-turn">
        <p>Aan de beurt<strong>{{ turnName }}</strong></p>
        <b v-if="seconds !== null && !g.done" class="t10-clock" :class="{ low: seconds <= 5 }" role="timer" :aria-label="seconds + ' seconden'">{{ seconds }}</b>
        <span class="chips" role="img" :aria-label="lives + ' van 3 levens over'"><i v-for="n in 3" :key="n" :class="{ gone: n > lives }" /></span>
      </div>
    </header>
    <ol class="t10-board" :style="{ gridTemplateRows: 'repeat(' + Math.ceil(count / 2) + ', auto)' }">
      <!-- Onthullen gaat van onderaan de lijst naar de nummer 1; al geraden kaartjes blijven liggen. -->
      <li v-for="rank in count" :key="rank" :class="['t10-slot', { open: open(rank), found: !!foundAt(rank), flip: revealed && !foundAt(rank) }]" :style="{ '--wait': (count - rank) * 0.45 + 's' }">
        <b>{{ rank }}</b><span>{{ open(rank) ? textFor(rank) : '???' }}</span>
      </li>
    </ol>
    <p v-if="g.pending && !revealed" class="t10-note"><strong>{{ g.pending.name }}</strong> gokt “{{ g.pending.guess }}”. De host beoordeelt.</p>
    <p v-else-if="g.last?.late && !revealed" class="t10-note bad"><strong>{{ g.last.by }}</strong> was te laat: een leven kwijt</p>
    <p v-else-if="g.last && !revealed" class="t10-note" :class="g.last.hit ? 'good' : 'bad'"><strong>{{ g.last.by }}</strong> gokte “{{ g.last.guess }}”: {{ g.last.hit ? 'raak, plek ' + g.last.hit.slice(1) : 'mis, een leven kwijt' }}</p>
    <p v-if="revealed && g.done" class="t10-note" :class="g.won ? 'good' : 'bad'">{{ g.won ? 'Alle ' + count + ' geraden. De host neemt een shotje!' : 'De levens zijn op voordat de lijst compleet was.' }}</p>
  </div>
</template>
