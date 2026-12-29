<script setup lang="ts">
import { computed } from 'vue';
import Avatar from './pub/Avatar.vue';
import type { Score } from '../types';
// Een treetje per plaats: bij een gelijke stand staan de namen samen op dezelfde tree.
const props = defineProps<{ scores: Score[]; final?: boolean; meId?: number; phone?: boolean }>();
const SHOTS: Record<number, number> = { 1: 3, 2: 2, 3: 1 };
const steps = computed(() => [2, 1, 3].map(rank => ({ rank, players: props.scores.filter(s => s.rank === rank) })));
const rest = computed(() => props.scores.filter(s => s.rank > 3));
const limit = computed(() => props.phone ? 3 : 4);
const me = computed(() => props.scores.find(s => s.player_id === props.meId));
</script>
<template>
  <div :class="['podium-view', { phone, final, crowd: rest.length > 12 }]">
    <ol class="podium" aria-label="Podium">
      <li v-for="step in steps" :key="step.rank" :class="['step', 'place-' + step.rank, { empty: !step.players.length }]">
        <ul>
          <li v-for="p in step.players.slice(0, limit)" :key="p.player_id" :class="{ me: p.player_id === meId }">
            <Avatar :name="p.name" :id="p.player_id" /><span>{{ p.name }}</span><strong>{{ p.score }} <small>{{ p.score === 1 ? 'punt' : 'punten' }}</small></strong>
          </li>
          <li v-if="step.players.length > limit" class="more">+{{ step.players.length - limit }} met {{ step.players[0].score }}</li>
        </ul>
        <div class="block">
          <b>{{ step.players.length ? step.rank : '' }}</b>
          <p v-if="final && step.players.length">{{ step.players.length > 1 ? 'mogen ieder' : 'mag' }} {{ SHOTS[step.rank] }} {{ SHOTS[step.rank] === 1 ? 'shotje' : 'shotjes' }} uitdelen</p>
        </div>
      </li>
    </ol>
    <ol v-if="rest.length" class="rest" aria-label="Overige deelnemers">
      <li v-for="p in (phone ? rest : rest.slice(0, 18))" :key="p.player_id" :class="{ me: p.player_id === meId }"><b>{{ p.rank }}.</b><Avatar :name="p.name" :id="p.player_id" /><span>{{ p.name }}</span><strong>{{ p.score }}</strong></li>
      <li v-if="!phone && rest.length > 18" class="more">en nog {{ rest.length - 18 }}</li>
    </ol>
    <p v-if="phone && me && !rest.length" class="sr-only">Jij staat op plek {{ me.rank }}</p>
  </div>
</template>
<style>
.podium-view { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 18px; }
.podium-view ol, .podium-view ul { margin: 0; padding: 0; list-style: none; }
.podium { display: grid; grid-template-columns: 1fr 1.15fr 1fr; align-items: end; gap: 10px; width: min(960px, 100%); }
.step { display: flex; flex-direction: column; justify-content: flex-end; min-width: 0; text-align: center; }
.step ul { display: flex; flex-direction: column; gap: 6px; padding-bottom: 8px; }
.step ul li { display: flex; flex-direction: column; align-items: center; min-width: 0; line-height: 1.15; }
.step .avatar { font-size: 26px; margin-bottom: 2px; }
.step.place-1 ul li:first-child:nth-last-child(1) .avatar { font-size: 46px; }
.step li span:not(.avatar) { max-width: 100%; font-weight: 700; font-size: 26px; overflow-wrap: anywhere; }
.step li strong { font-family: var(--font-display); font-weight: 800; font-size: 28px; color: var(--quiz-accent); }
.step li strong small { font-size: .65em; color: var(--quiz-text); }
.step li.me { border-radius: 12px; box-shadow: 0 0 0 3px var(--quiz-accent); padding: 4px; }
.block { display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 4px; padding: 8px 8px 10px; border-radius: 12px 12px 0 0; color: #2b1b12; }
.block b { font-family: var(--font-display); font-weight: 800; font-size: 58px; line-height: 1; }
.block p { margin: 0; font-weight: 700; font-size: 20px; line-height: 1.2; }
.place-1 .block { min-height: 150px; background: #ffc15a; }
.place-2 .block { min-height: 112px; background: #fbeeda; }
.place-3 .block { min-height: 88px; background: #e0a273; }
.step.empty .block { opacity: .3; }
.rest { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; width: min(960px, 100%); }
.rest li { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 5px 12px; border-radius: 10px; background: color-mix(in srgb, var(--quiz-text) 10%, transparent); font-size: 19px; }
.rest li span:not(.avatar) { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.rest li strong { font-family: var(--font-display); font-size: 1.2em; }
.rest li.me { box-shadow: inset 0 0 0 3px var(--quiz-accent); font-weight: 700; }
.rest .more { justify-content: center; opacity: .8; }
.podium-view.crowd .block { min-height: 70px; }
.podium-view.crowd .place-1 .block { min-height: 100px; }
.podium-view.phone { gap: 12px; }
.phone .podium { gap: 4px; }
.phone .step li span:not(.avatar) { font-size: 1rem; }
.phone .step li strong { font-size: 1.15rem; }
.phone .step .avatar { font-size: 1.1rem; }
.phone .block { padding: 6px 4px 8px; }
.phone .block b { font-size: 2.2rem; }
.phone .block p { font-size: .8rem; }
.phone .place-1 .block { min-height: 6.5rem; }
.phone .place-2 .block { min-height: 5rem; }
.phone .place-3 .block { min-height: 4rem; }
.phone .rest { grid-template-columns: 1fr; }
.phone .rest li { font-size: 1rem; }
@media (prefers-reduced-motion: no-preference) {
  .slide-canvas .podium .step { animation: podium-up .6s ease-out both !important; }
  .slide-canvas .podium .place-2 { animation-delay: .25s !important; }
  .slide-canvas .podium .place-1 { animation-delay: .6s !important; }
}
@keyframes podium-up { from { opacity: 0; transform: translateY(40px); } to { opacity: 1; transform: none; } }
</style>
