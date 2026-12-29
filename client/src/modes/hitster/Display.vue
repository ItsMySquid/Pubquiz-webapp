<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import Vinyl from './Vinyl.vue';
import Outcome from './Outcome.vue';
import Voters from '../../components/pub/Voters.vue';
import { layoutBoard, showArtist, showTitle, yearSize } from './layout';

const props = defineProps<{ question: any; revealed: boolean; timeline?: any[]; target?: number; won?: boolean; players?: any[]; answers?: number; state?: any }>();
// Pas in beeld als het ertoe doet: gewonnen, verloren of bijna geen ruimte meer voor een misser.
const standing = computed(() => {
  const s = props.state;
  if (!s) return null;
  if (s.hitster_won || s.hitster_lost || !s.hitster_reachable || !(s.hitster_remaining <= 2 || s.hitster_needed === s.hitster_remaining)) return null;
  const songs = s.hitster_remaining === 1 ? 'Laatste nummer' : `Nog ${s.hitster_remaining} nummers`;
  return { kind: 'tight', text: `${songs}, nog ${s.hitster_needed} ${s.hitster_needed === 1 ? 'plaat' : 'platen'} nodig` };
});
const answer = computed(() => props.question?.answer || {});
const cards = computed(() => (props.timeline || []).map(card => ({ ...card, key: card.q ?? `${card.title}|${card.year}` })));
const placed = computed(() => props.revealed && cards.value.some(card => card.q === props.question?.id));

// Na de onthulling: wie zijn kaart waar legde, met de nummers van de plekken.
const picks = computed(() => {
  const by = new Map<number, any[]>();
  for (const r of props.state?.results || []) by.set(r.payload.position, [...(by.get(r.payload.position) || []), r]);
  return [...by].sort((a, b) => a[0] - b[0]).map(([position, voters]) => ({ position, voters }));
});
const root = ref<HTMLElement>(), width = ref(1240), height = ref(560);
const stage = computed(() => cards.value.length > 12 ? 156 : 190);
// De melding over winst of verlies krijgt een eigen strook, zodat hij niets bedekt.
const layout = computed(() => layoutBoard(cards.value.length, width.value, height.value - stage.value - (standing.value ? 62 : 0)));
let observer: ResizeObserver;
onMounted(() => {
  observer = new ResizeObserver(() => { width.value = root.value!.clientWidth; height.value = root.value!.clientHeight; });
  observer.observe(root.value!);
});
onUnmounted(() => observer?.disconnect());

// Een nieuwe plaat vertrekt vanaf de draaitafel; de rest schuift via dezelfde overgang opzij.
const entering = reactive(new Set<unknown>());
watch(() => cards.value.map(card => card.key), (keys, before) => {
  for (const key of keys) {
    if (before.includes(key)) continue;
    entering.add(key);
    requestAnimationFrame(() => requestAnimationFrame(() => entering.delete(key)));
  }
});
const position = (card: any, index: number) => {
  const size = layout.value.size;
  const point = entering.has(card.key) ? { x: (width.value - size) / 2, y: height.value - stage.value } : layout.value.at(index);
  return { transform: `translate(${point.x}px, ${point.y}px)`, width: size + 'px', '--text': size + layout.value.gap - 4 + 'px' };
};
</script>

<template>
  <div v-if="question" ref="root" class="hit-board">
    <svg class="hit-line" :width="width" :height="height" aria-hidden="true"><path :d="layout.path" /></svg>
    <template v-if="!revealed">
      <span v-for="i in cards.length + 1" :key="'slot' + i" class="hit-slot" :style="{ transform: `translate(${layout.slot(i - 1).x}px, ${layout.slot(i - 1).y}px) translate(-50%, -50%)` }" :aria-label="'Optie ' + i">{{ i }}</span>
    </template>
    <ol class="hit-cards" aria-label="Tijdlijn">
      <li v-for="(card, index) in cards" :key="card.key" :class="['hit-card', { fresh: revealed && card.q === question.id }]" :style="position(card, index)">
        <Vinyl :image="card.image" />
        <strong :style="{ fontSize: yearSize(layout.size) + 'px' }">{{ card.year }}</strong>
        <span v-if="showTitle(layout.size)" class="hit-title">{{ card.title }}</span>
        <span v-if="showArtist(layout.size)" class="hit-artist">{{ card.artist }}</span>
      </li>
    </ol>

    <p v-if="standing" :class="['hit-standing', standing.kind]" :style="{ bottom: stage + 8 + 'px' }" role="status">{{ standing.text }}</p>

    <Outcome v-if="revealed && state && (state.hitster_won || state.hitster_lost)" :state="state" style="--outro-wait: 1.6s" />

    <div class="hit-stage" :style="{ height: stage + 'px' }">
      <template v-if="!revealed">
        <p class="hit-side"><strong>Nummer {{ state?.question_num || question.idx + 1 }}</strong><span>Waar hoort deze plaat?</span></p>
        <Vinyl class="hit-active" hidden spinning />
        <div class="hit-side hit-votes" role="status">
          <p><strong>{{ answers || 0 }}<template v-if="players?.length"> van {{ players.length }}</template></strong> gestemd</p>
          <span v-if="players?.length && players.length <= 24" class="hit-pips" aria-hidden="true"><i v-for="n in players.length" :key="n" :class="{ in: n <= (answers || 0) }"></i></span>
        </div>
      </template>
      <template v-else>
        <p class="hit-side"><strong class="hit-year">{{ answer.year }}</strong></p>
        <Vinyl v-if="!placed" class="hit-active" :image="answer.image" />
        <p class="hit-side hit-answer"><strong>{{ answer.title }}</strong><span>{{ answer.artist }}</span>
          <em v-if="placed || players?.length" :class="placed ? 'good' : 'bad'">{{ placed ? 'Op de tijdlijn' : 'Geen meerderheid, telt niet mee' }}</em></p>
      </template>
      <ul v-if="revealed && picks.length" class="hit-picks" aria-label="Wie koos welke plek">
        <li v-for="pick in picks" :key="pick.position"><b>{{ pick.position + 1 }}</b><Voters :voters="pick.voters" /></li>
      </ul>
      <p class="hit-count"><strong>{{ cards.length }}<template v-if="!won"> / {{ target || 10 }}</template></strong><span>{{ won ? 'doel gehaald' : 'platen' }}</span></p>
    </div>
  </div>
</template>

<style>
.hit-board { position: absolute; inset: 0; }
.hit-board p, .hit-cards { margin: 0; padding: 0; list-style: none; }
.hit-line { position: absolute; inset: 0; fill: none; stroke: color-mix(in srgb, var(--quiz-accent) 70%, transparent); stroke-width: 5; stroke-linejoin: round; stroke-linecap: round; }
.hit-slot { position: absolute; top: 0; left: 0; z-index: 2; display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; background: var(--quiz-accent); color: var(--quiz-bg); font-size: 18px; font-weight: 800; }
.hit-card { position: absolute; top: 0; left: 0; display: flex; flex-direction: column; align-items: center; text-align: center; line-height: 1.25; }
.slide-canvas .hit-card { transition: transform .8s cubic-bezier(.22, .9, .25, 1), width .8s cubic-bezier(.22, .9, .25, 1) !important; }
.hit-card > .vinyl { width: 100%; }
.hit-card strong { font-family: var(--font-display); font-weight: 800; line-height: 1.05; font-variant-numeric: tabular-nums; }
.hit-title, .hit-artist { width: var(--text); flex: none; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; font-size: 16px; line-height: 19px; font-weight: 650; }
.hit-artist { -webkit-line-clamp: 1; font-size: 14px; font-weight: 400; opacity: .8; margin-top: 2px; }
.hit-card.fresh > .vinyl { filter: drop-shadow(0 0 14px var(--quiz-accent)); }
.hit-card.fresh strong { color: var(--quiz-accent); }

.vinyl { position: relative; aspect-ratio: 1; flex: none; border-radius: 50%; box-shadow: 0 10px 22px -8px #000c; }
.vinyl-disc { position: absolute; inset: 0; border-radius: 50%; background: radial-gradient(circle, transparent 69%, #000 70%, transparent 71%), repeating-radial-gradient(circle, #141110 0 2px, #2b2624 3px, #141110 4px); box-shadow: inset 0 0 0 1px #ffffff2e; }
.vinyl-label { position: absolute; inset: 24%; border-radius: 50%; overflow: hidden; }
.vinyl-label img, .vinyl-label svg { display: block; width: 100%; height: 100%; }
.slide-canvas .vinyl-label img { object-fit: cover; max-height: none; }
.vinyl-label::after { content: ''; position: absolute; top: 50%; left: 50%; width: 9%; height: 9%; border-radius: 50%; background: #0c0a09; transform: translate(-50%, -50%); }
.vinyl-shine { position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(from 20deg, transparent 0 8%, #ffffff24 13%, transparent 19% 57%, #ffffff1c 63%, transparent 69%); -webkit-mask: radial-gradient(circle, transparent 27%, #000 28%); mask: radial-gradient(circle, transparent 27%, #000 28%); }
.slide-canvas .vinyl-disc.spinning { animation: vinyl-spin 5s linear infinite !important; }
@keyframes vinyl-spin { to { transform: rotate(1turn); } }
@media (prefers-reduced-motion: reduce) {
  .slide-canvas .vinyl-disc.spinning { animation: none !important; }
  .slide-canvas .hit-card { transition: none !important; }
}

.hit-board .hit-standing { position: absolute; left: 50%; transform: translateX(-50%); width: max-content; white-space: nowrap; font-family: var(--font-display); font-weight: 800; font-size: 30px; line-height: 1.3; padding: 2px 34px; border-radius: 99px; letter-spacing: .01em; }
.hit-standing.tight { background: #f5a524; color: #22150e; }
.hit-stage { position: absolute; left: 0; right: 0; bottom: 0; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; column-gap: 36px; padding: 0 130px; }
.hit-active { grid-column: 2; height: calc(100% - 14px); }
.hit-side { display: flex; flex-direction: column; min-width: 0; font-size: 22px; line-height: 1.3; }
.hit-side:first-child { grid-column: 1; align-items: flex-end; text-align: right; }
.hit-side:nth-of-type(2), .hit-votes { grid-column: 3; align-items: flex-start; }
.hit-votes p strong { font-size: 56px; line-height: 1.1; }
.hit-pips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; max-width: 320px; }
.hit-pips i { width: 20px; height: 20px; border-radius: 50%; border: 2px solid var(--quiz-accent); }
.hit-pips i.in { background: var(--quiz-accent); }
.hit-side strong { font-family: var(--font-display); font-weight: 800; font-size: 40px; }
.hit-side .hit-year { font-size: 84px; line-height: 1; color: var(--quiz-accent); }
.hit-answer strong { font-size: 34px; overflow-wrap: anywhere; }
.hit-answer em { margin-top: 6px; font-style: normal; font-weight: 700; font-size: 19px; padding: 2px 12px; border-radius: var(--radius); color: #fff; }
.hit-answer em.good { background: #15803d; }
.hit-answer em.bad { background: #b91c1c; }
.hit-picks { position: absolute; left: 0; bottom: 0; display: flex; flex-direction: column; gap: 4px; max-width: 330px; max-height: 100%; overflow: hidden; margin: 0; padding: 0; list-style: none; }
.hit-picks li { display: flex; align-items: center; gap: 6px; }
.hit-picks li > b { flex: none; display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; background: var(--quiz-accent); color: var(--quiz-bg); font-size: 16px; }
.hit-picks .voters { margin: 0; max-width: none; justify-content: flex-start; }
.hit-count { position: absolute; right: 0; bottom: 4px; max-width: 120px; text-align: right; display: flex; flex-direction: column; align-items: flex-end; font-size: 17px; line-height: 1.2; opacity: .85; }
.hit-count strong { font-family: var(--font-display); font-size: 30px; }
</style>
