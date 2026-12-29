<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue';
import { modes, onBoard, nounOf, capital } from '../modes';
import PubIntro from './PubIntro.vue';
import { themeStyle, safeMedia } from '../themes';
import Countdown from './Countdown.vue';
import Penalty from './Penalty.vue';
import PubLobby from './PubLobby.vue';
import RoundResult from './RoundResult.vue';
import Podium from './Podium.vue';
const props = withDefaults(defineProps<{ state: any; qr?: string; joinUrl?: string }>(), { qr: '', joinUrl: '' });
const shell = ref<HTMLElement>();
const main = ref<HTMLElement>();
const content = ref<HTMLElement>();
const scale = ref(1), left = ref(0), top = ref(0), fit = ref(1);
let observer: ResizeObserver;
// Een speelveldmodus krijgt de hele dia, met een eigen achtergrond zolang de maker er geen koos.
const board = computed(() => onBoard(props.state));
const mode = computed(() => modes[props.state?.round?.type]);
const intro = computed(() => props.state?.phase === 'round_intro');
const roundEnd = computed(() => props.state?.phase === 'round_end' && !board.value);
const standings = computed(() => ['scoreboard', 'finished'].includes(props.state?.phase));
// De aankondiging van een ronde krijgt al de achtergrond van die ronde.
// Het podium hoort bij geen enkele ronde en krijgt de warme kroegtafel.
const backdrop = computed(() => !props.state?.theme?.backgroundImage && !props.state?.theme?.backgroundColor ? standings.value ? '/bg-general.svg' : (board.value || (intro.value || roundEnd.value) && mode.value?.board) ? mode.value!.board! : '' : '');
// Rechtsboven: welke vraag (of welk nummer) dit is; buiten de vragen het aantal deelnemers.
const counter = computed(() => {
  const s = props.state;
  if (['question', 'reveal'].includes(s?.phase) && s.question) return `${capital(nounOf(s.round?.type).one)} ${s.question_num || s.question_idx + 1} van ${s.question_count}`;
  const n = s?.players?.length || 0;
  return `${n} ${s?.team_mode === 'individueel' ? (n === 1 ? 'deelnemer' : 'deelnemers') : (n === 1 ? 'team' : 'teams')}`;
});
const style = computed(() => themeStyle(backdrop.value ? { backgroundColor: (!standings.value && mode.value?.colors?.[0]) || '#1a100b', panelColor: (!standings.value && mode.value?.colors?.[1]) || '#2b1b12', textColor: '#fff5e8', accentColor: 'var(--dark-accent)', accentColor2: 'var(--dark-accent2)', ...props.state.theme, backgroundImage: '' } : props.state?.theme));
function resize() {
  if (!shell.value) return;
  const width = shell.value.clientWidth, height = shell.value.clientHeight;
  scale.value = Math.min(width / 1280, height / 720);
  left.value = (width - 1280 * scale.value) / 2;
  top.value = (height - 720 * scale.value) / 2;
  if (main.value && content.value) fit.value = Math.min(1, (main.value.clientHeight - 4) / Math.max(1, content.value.scrollHeight));
}
onMounted(() => {
  observer = new ResizeObserver(resize);
  if (shell.value) observer.observe(shell.value);
  if (content.value) observer.observe(content.value);
  resize();
});
onUnmounted(() => observer?.disconnect());
watch(() => props.state, () => nextTick(resize), { deep: true });
</script>

<template>
  <div ref="shell" class="canvas-shell" :style="style">
    <article v-if="state" :class="['slide-canvas', { board }]" :style="{ ...style, ...(backdrop ? { backgroundImage: `url('${backdrop}')` } : {}), transform: `scale(${scale})`, left: left + 'px', top: top + 'px' }" @load.capture="resize">
      <PubLobby v-if="state.phase === 'lobby'" :state="state" :qr="qr" :join-url="joinUrl" />
      <template v-else>
      <header v-if="!mode?.immersive?.(state)"><div class="row"><img v-if="safeMedia(state.theme?.logo)" :src="state.theme.logo" alt="Quizlogo" class="logo" /><img v-else src="/mark.png" alt="" class="canvas-mark" /><h1>{{ state.title }}</h1></div><Countdown :state="state" /><span class="counter">{{ counter }}</span></header>
      <main v-if="board && mode?.fit" ref="main">
        <div ref="content" class="fitted-content" :style="{ transform: `translate(-50%, -50%) scale(${fit})` }">
          <component :is="mode.display" :key="state.question.id" :question="state.question" :revealed="state.phase !== 'question'" :state="state" :players="state.players || []" :answers="state.answer_count || 0" :top10="state.top10" />
        </div>
      </main>
      <main v-else-if="board">
        <component :is="modes[state.round.type].display" :question="state.question" :revealed="state.phase !== 'question'" :state="state" :players="state.players || []" :timeline="state.timeline" :target="state.hitster_target" :won="state.hitster_won" :answers="state.answer_count || 0" />
      </main>
      <main v-else ref="main">
        <div ref="content" class="fitted-content" :style="{ transform: `translate(-50%, -50%) scale(${fit})` }">
          <PubIntro v-if="intro" :state="state" />
          <section v-else-if="state.phase === 'slide'" :class="['stack', 'layout-' + (state.question?.payload?.layout || 'text')]">
            <div><h2>{{ state.question?.payload?.title }}</h2><p>{{ state.question?.payload?.text }}</p></div>
            <video v-if="safeMedia(state.question?.payload?.video)" :src="state.question.payload.video" controls playsinline class="slide-media" />
            <img v-else-if="safeMedia(state.question?.payload?.image)" :src="state.question.payload.image" alt="" class="slide-media" />
          </section>
          <section v-else-if="['question', 'reveal'].includes(state.phase) && state.question" class="stack mode-content">
            <p>{{ state.answer_count || 0 }} antwoorden</p>
            <component :is="modes[state.round?.type]?.display" :question="state.question" :revealed="state.phase === 'reveal'" :players="state.players || []" :timeline="state.timeline" :target="state.hitster_target" :won="state.hitster_won" :top10="state.top10" :results="state.results" :meme="state.meme" />
          </section>
          <section v-else-if="standings" class="stack podium-page">
            <h2>{{ state.phase === 'finished' ? 'En de winnaar is…' : 'Tussenstand' }}</h2>
            <Podium :scores="state.scores" :final="state.phase === 'finished'" />
          </section>
          <RoundResult v-else-if="roundEnd" :state="state" />
        </div>
      </main>
      <Penalty v-if="!intro && state.phase !== 'round_end'" :penalty="state.penalty" />
      </template>
    </article>
    <p v-else>Verbinden met de sessie…</p>
  </div>
</template>
