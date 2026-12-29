<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import Vinyl from './Vinyl.vue';
import Outcome from './Outcome.vue';

// Het telefoonscherm is een spel: de plaat, de tijdlijn en één knop.
const props = defineProps<{ state: any; question: any; locked: boolean; myAnswer: any; timeline: any[]; onSubmit: (p: any) => void | Promise<void> }>();
const revealed = computed(() => ['reveal', 'round_end'].includes(props.state.phase));
const over = computed(() => props.state.hitster_won || props.state.hitster_lost);
const answer = computed(() => props.question?.answer || {});
const cards = computed(() => (props.timeline || []).map(card => ({ ...card, key: card.q ?? `${card.title}|${card.year}` })));
const earned = computed(() => revealed.value && cards.value.some(card => card.q === props.question.id));
const right = computed(() => revealed.value && props.myAnswer?.score > 0);
const confirmed = computed<number | null>(() => props.myAnswer?.payload?.position ?? null);
const picked = ref<number | null>(null), busy = ref(false);
// Waar de eigen (nog gesloten) kaart ligt: eerst de keuze, na bevestigen het vaste antwoord.
const mine = computed(() => revealed.value ? null : confirmed.value ?? (props.locked ? null : picked.value));
const slots = computed(() => cards.value.length + 1);
const where = (slot: number) => !cards.value.length ? 'op de tijdlijn' : slot === 0 ? `vóór ${cards.value[0].year}` : slot === cards.value.length ? `na ${cards.value[slot - 1].year}` : `tussen ${cards.value[slot - 1].year} en ${cards.value[slot].year}`;

const tight = computed(() => {
  const s = props.state;
  if (s.hitster_won) return { kind: 'won', text: 'Doel gehaald!' };
  if (s.hitster_lost) return { kind: 'lost', text: 'Verloren: niet meer haalbaar' };
  if (!s.hitster_reachable || !(s.hitster_remaining <= 2 || s.hitster_needed === s.hitster_remaining)) return null;
  const songs = s.hitster_remaining === 1 ? 'Laatste nummer' : `Nog ${s.hitster_remaining} nummers`;
  return { kind: 'tight', text: `${songs}, ${s.hitster_needed} ${s.hitster_needed === 1 ? 'plaat' : 'platen'} nodig` };
});

// Op de telefoon kun je het slotscherm wegtikken om de tijdlijn terug te zien.
const dismissed = ref(false);
const line = ref<HTMLElement>();
function center(selector: string) {
  nextTick(() => {
    const box = line.value, item = box?.querySelector<HTMLElement>(selector);
    // Even wachten tot de buren opzij zijn geschoven.
    if (box && item) setTimeout(() => box.scrollTo({ left: item.offsetLeft - (box.clientWidth - item.offsetWidth) / 2, behavior: 'smooth' }), 320);
  });
}
function pick(slot: number) {
  if (props.locked || confirmed.value !== null) return;
  picked.value = slot;
  center(`[data-slot="${slot}"]`);
}
async function place() {
  if (picked.value === null || busy.value) return;
  busy.value = true;
  await props.onSubmit({ position: picked.value });
  busy.value = false;
}
watch(earned, value => { if (value) center('.fresh'); });
onMounted(() => { if (earned.value) center('.fresh'); else if (confirmed.value !== null) center(`[data-slot="${confirmed.value}"]`); });
</script>

<template>
  <div class="hp">
    <p v-if="tight" :class="['hp-banner', tight.kind]" role="status">{{ tight.text }}</p>
    <Outcome v-if="revealed && over && !dismissed" :state="state" quiet style="--outro-wait: 2.5s"><button type="button" class="hp-dismiss" @click="dismissed = true">Bekijk de tijdlijn</button></Outcome>

    <div class="hp-stage">
      <div :key="revealed ? 'open' : 'dicht'" :class="['hp-record', { flip: revealed }]">
        <Vinyl :hidden="!revealed" :image="answer.image" :spinning="state.phase === 'question'" />
      </div>
      <div v-if="revealed" class="hp-answer">
        <strong>{{ answer.year }}</strong>
        <span>{{ answer.title }}</span>
        <small>{{ answer.artist }}</small>
      </div>
      <p v-if="revealed" class="hp-verdicts" role="status">
        <span :class="right ? 'good' : 'bad'">{{ myAnswer ? (right ? 'Jij zat goed' : 'Jij zat niet goed') : 'Jij legde geen kaart' }}</span>
        <span :class="earned ? 'good' : 'bad'">{{ earned ? 'Kaart verdiend' : 'Kaart niet verdiend' }}</span>
      </p>
    </div>

    <div ref="line" class="hp-line" role="group" aria-label="Tijdlijn">
      <template v-for="slot in slots" :key="slot">
        <div :data-slot="slot - 1" :class="['hp-slot', { open: mine === slot - 1, hidden: revealed || (confirmed !== null && mine !== slot - 1) || (locked && mine !== slot - 1) }]">
          <button v-if="mine !== slot - 1" type="button" :aria-label="`Optie ${slot}: ${where(slot - 1)}`" @click="pick(slot - 1)"><span>{{ slot }}</span></button>
          <div v-else :class="['hp-card', 'mine', { sealed: confirmed !== null }]" :aria-label="`Jouw kaart, ${where(slot - 1)}`">
            <Vinyl hidden /><strong>?</strong><span>{{ confirmed !== null ? 'Ligt vast' : 'Jouw plaat' }}</span>
          </div>
        </div>
        <div v-if="slot <= cards.length" :key="cards[slot - 1].key" :class="['hp-card', { fresh: revealed && cards[slot - 1].q === question.id }]">
          <Vinyl :image="cards[slot - 1].image" />
          <strong>{{ cards[slot - 1].year }}</strong>
          <span>{{ cards[slot - 1].title }}</span>
          <small>{{ cards[slot - 1].artist }}</small>
        </div>
      </template>
    </div>

    <div class="hp-action">
      <p v-if="state.phase === 'round_end'" class="hp-wait">{{ over ? 'De ronde is klaar.' : 'Alle nummers zijn geweest.' }} Wacht op de volgende ronde.</p>
      <p v-else-if="revealed" class="hp-wait">Wacht op de volgende plaat…</p>
      <p v-else-if="confirmed !== null" class="hp-wait" role="status">Kaart ligt vast {{ where(confirmed) }}. {{ state.answer_count }} van {{ state.players.length }} gestemd.</p>
      <p v-else-if="locked" class="hp-wait" role="status">Te laat, de ronde is gesloten.</p>
      <template v-else>
        <p class="hp-hint">{{ picked === null ? 'Tik op een plek in de tijdlijn' : where(picked) }}</p>
        <button type="button" class="hp-place" :disabled="picked === null || busy" @click="place">{{ picked === null ? 'Kies een plek' : 'Plaats mijn kaart' }}</button>
      </template>
    </div>
  </div>
</template>

<style>
.hp { flex: 1; display: flex; flex-direction: column; gap: .8rem; min-height: 0; --cream: #fdf1da; --coal: #22150e; --orange: #fc4a17; }
.hp p { margin: 0; }
.hp-dismiss { z-index: 1; margin-top: 1rem; background: transparent; border-color: #ffffffaa; color: #fff; }
.hp small, .phone-game > header small { color: inherit; }
.hp-banner { text-align: center; font-weight: 600; font-size: .95rem; }
.hp-banner.tight { color: #f5b547; }
.hp-banner.won { color: #6fd694; }
.hp-banner.lost { color: #ff8a80; }
.hp-stage { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .6rem; }
.hp-record { width: min(54vw, 28dvh, 230px); }
.hp-record > .vinyl { width: 100%; }
.hp-record.flip { animation: hp-flip .5s ease-out; }
@keyframes hp-flip { from { transform: perspective(900px) rotateY(90deg); } to { transform: none; } }
.hp .vinyl-disc.spinning { animation: vinyl-spin 14s linear infinite; }
.hp-answer { display: flex; flex-direction: column; align-items: center; text-align: center; line-height: 1.2; }
.hp-answer strong { font-family: var(--font-display); font-size: 3rem; line-height: 1; color: var(--quiz-accent); }
.hp-answer span { font-weight: 700; font-size: 1.1rem; }
.hp-verdicts { display: flex; flex-wrap: wrap; justify-content: center; gap: 1rem; font-weight: 600; font-size: .95rem; }
.hp-verdicts .good { color: #6fd694; }
.hp-verdicts .bad { color: #ff8a80; }

.hp-line { display: flex; align-items: center; margin: 0 -1rem; padding: .8rem 1rem 1rem; overflow-x: auto; scroll-snap-type: x proximity; overscroll-behavior-x: contain; scrollbar-width: none; position: relative;
  background: linear-gradient(#fdf1da2e, #fdf1da2e) left 50% / 100% 2px no-repeat local; }
/* auto-marges centreren een korte tijdlijn zonder bij een lange het begin af te snijden */
.hp-line > :first-child { margin-left: auto; }
.hp-line > :last-child { margin-right: auto; }
.hp-slot { flex: none; width: 3.2rem; display: flex; justify-content: center; scroll-snap-align: center; transition: width .3s ease, opacity .3s ease; }
.hp-slot.open { width: 7.6rem; }
.hp-slot.hidden { width: .7rem; opacity: 0; pointer-events: none; }
.hp-slot button { width: 2.75rem; min-height: 7rem; padding: 0; background: transparent; border: 0; display: grid; place-items: center; cursor: pointer; }
.hp-slot button span { display: grid; place-items: center; width: 2.4rem; height: 2.4rem; border-radius: 50%; border: 2px solid var(--orange); background: var(--quiz-bg); color: var(--quiz-text); font-weight: 700; font-size: 1rem; }
.hp-card { flex: none; width: 6.6rem; display: flex; flex-direction: column; align-items: center; gap: .1rem; padding: .45rem .4rem .55rem; border-radius: .9rem; background: var(--cream); color: var(--coal); text-align: center; line-height: 1.2; box-shadow: 0 4px 10px -6px #000a; }
.hp-card > .vinyl { width: 100%; margin-bottom: .2rem; }
.hp-card strong { font-family: var(--font-display); font-size: 1.7rem; line-height: 1; }
.hp-card span, .hp-card small { width: 100%; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.hp-card span { font-weight: 700; font-size: .8rem; }
.hp-card small { font-size: .7rem; opacity: .75; }
.hp-card.mine, .hp-card.fresh { animation: hp-in .3s ease-out; box-shadow: 0 0 0 2px var(--orange); }
.hp-card.mine.sealed { box-shadow: none; opacity: .85; }
@keyframes hp-in { from { opacity: 0; } to { opacity: 1; } }

/* de knop blijft altijd in beeld, ook als een klein scherm moet scrollen */
.hp-action { position: sticky; bottom: 0; z-index: 3; display: flex; flex-direction: column; gap: .4rem; min-height: 5rem; justify-content: flex-end; padding-bottom: .3rem; text-align: center; background: var(--quiz-bg); }
.hp-hint { font-size: .95rem; opacity: .85; }
.hp-wait { padding: .9rem; font-size: .95rem; opacity: .8; }
.hp-place { width: 100%; min-height: 3.4rem; border: 0; border-radius: 2rem; background: var(--orange); color: var(--coal); font-weight: 700; font-size: 1.1rem; }
.hp-place:disabled { background: color-mix(in srgb, var(--quiz-text) 14%, transparent); color: var(--quiz-text); box-shadow: none; opacity: .7; }
@media (max-height: 700px) {
  .hp { gap: .4rem; }
  .hp-record { width: min(40vw, 20dvh); }
  .hp-answer strong { font-size: 2.2rem; }
  .hp-line { padding-block: .4rem .6rem; }
  .hp-card { width: 5.4rem; padding: .3rem .3rem .4rem; }
  .hp-card > .vinyl { width: 76%; }
  .hp-card strong { font-size: 1.35rem; }
  .hp-slot.open { width: 6.4rem; }
  .hp-slot button { min-height: 5rem; }
  .hp-action { min-height: 4rem; }
  .hp-hint { font-size: .8rem; }
  .hp-place { min-height: 2.9rem; }
}
@media (prefers-reduced-motion: reduce) {
  .hp-record.flip, .hp-card.mine, .hp-card.fresh, .hp .vinyl-disc.spinning { animation: none; }
  .hp-slot { transition: none; }
}
</style>
