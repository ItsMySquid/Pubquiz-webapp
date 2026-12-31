<script setup lang="ts">
import { computed } from 'vue';
import Avatar from './pub/Avatar.vue';
// Een opzet voor elke modus: wat gebeurde er, wie haalde wat, en wat komt hierna.
const props = defineProps<{ state: any; phone?: boolean }>();
const result = computed(() => props.state.round_result || { rows: [], summary: [], next: 'ronde' });
const scored = computed(() => result.value.rows.filter((r: any) => r.points > 0));
const best = computed(() => Math.max(1, ...result.value.rows.map((r: any) => r.points)));
const next = computed(() => ({ tussenstand: 'de tussenstand', ronde: 'de volgende ronde', einde: 'de einduitslag' } as Record<string, string>)[result.value.next]);
const headline = computed(() => {
  const s = props.state;
  if (s.round?.type === 'moments') return result.value.summary.length ? (result.value.summary.length > 1 ? 'Favorieten: ' : 'Favoriet: ') + result.value.summary.join(' en ') : 'Er is niet gestemd.';
  if (s.round?.type === 'top10' && s.top10) return s.top10.won ? 'De hele lijst is geraden!' : `${s.top10.found.length} op het bord gekregen`;
  if (s.round?.type === 'hitster') return `${s.timeline?.length || 0} platen op de tijdlijn`;
  return '';
});
const me = computed(() => result.value.me);
</script>
<template>
  <section :class="['round-result', { phone }]">
    <h2>{{ state.round?.title }} zit erop</h2>
    <p v-if="headline" class="rr-headline">{{ headline }}</p>
    <template v-if="phone && me">
      <template v-if="state.round?.type !== 'moments'">
        <p class="rr-big">+{{ me.points }}</p>
        <p>{{ me.points === 1 ? 'punt' : 'punten' }} in deze ronde</p>
      </template>
      <p v-if="result.next !== 'einde'" class="rr-place"><strong>{{ me.rank }}e</strong> van {{ state.players.length }}, {{ me.total }} {{ me.total === 1 ? 'punt' : 'punten' }} in totaal</p>
      <p class="rr-wait" role="status">Wacht op de host.</p>
    </template>
    <template v-else>
      <ol v-if="scored.length" class="rr-rows">
        <li v-for="row in scored.slice(0, 7)" :key="row.player_id" :class="{ top: row.points === best }">
          <Avatar :name="row.name" :id="row.player_id" /><span>{{ row.name }}</span>
          <i><em :style="{ width: row.points / best * 100 + '%' }" /></i><strong>+{{ row.points }}</strong>
        </li>
      </ol>
      <p v-else-if="state.round?.type !== 'moments'">Niemand scoorde in deze ronde.</p>
      <p v-if="scored.length > 7" class="rr-more">en nog {{ scored.length - 7 }} met punten</p>
      <p class="rr-next">Hierna: {{ next }}</p>
    </template>
  </section>
</template>
<style>
.round-result { display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center; width: 100%; padding: 4px; }
.round-result p, .round-result ol { margin: 0; padding: 0; list-style: none; }
.slide-canvas .round-result h2 { margin: 0; font-size: 62px; line-height: 1.05; }
.rr-headline { font-size: 30px; font-weight: 700; color: var(--quiz-accent); overflow-wrap: anywhere; }
.rr-rows { display: flex; flex-direction: column; gap: 8px; width: min(900px, 100%); margin-top: 8px !important; }
.rr-rows li { display: grid; grid-template-columns: auto minmax(0, 240px) 1fr 5rem; align-items: center; gap: 14px; text-align: left; font-size: 27px; }
.rr-rows li > span:not(.avatar) { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-weight: 700; }
.rr-rows .avatar { font-size: 22px; }
.rr-rows i { height: 16px; border-radius: 99px; background: color-mix(in srgb, var(--quiz-text) 14%, transparent); overflow: hidden; }
.rr-rows em { display: block; height: 100%; border-radius: 99px; background: #fbeeda; }
.rr-rows li.top em { background: var(--brand, #fc4a17); }
.rr-rows strong { font-family: var(--font-display); font-size: 1.3em; text-align: right; }
.rr-more, .rr-next { font-size: 20px; opacity: .8; }
.rr-next { margin-top: 8px !important; }
.round-result.phone { flex: 1; justify-content: center; gap: .6rem; }
.round-result.phone h2 { margin: 0; font-size: 2rem; }
.phone .rr-headline { font-size: 1.15rem; }
.rr-big { font-family: var(--font-display); font-weight: 800; font-size: 6rem; line-height: 1; color: var(--quiz-accent); }
.rr-place { margin-top: .8rem !important; font-size: 1.15rem; }
.rr-place strong { font-family: var(--font-display); font-size: 2rem; }
.rr-wait { margin-top: 1rem !important; opacity: .8; }
</style>
