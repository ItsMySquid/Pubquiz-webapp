<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue';
import { modes } from '../modes';
import { themeStyle, safeMedia } from '../themes';
import Countdown from './Countdown.vue';
import Penalty from './Penalty.vue';
import PubLobby from './PubLobby.vue';
const props = withDefaults(defineProps<{ state: any; qr?: string; joinUrl?: string }>(), { qr: '', joinUrl: '' });
const shell = ref<HTMLElement>();
const main = ref<HTMLElement>();
const content = ref<HTMLElement>();
const scale = ref(1), left = ref(0), top = ref(0), fit = ref(1);
let observer: ResizeObserver;
// Een speelveldmodus krijgt de hele dia, met een eigen achtergrond zolang de maker er geen koos.
const board = computed(() => !!modes[props.state?.round?.type]?.board && ['question', 'reveal'].includes(props.state.phase) && !!props.state.question);
const backdrop = computed(() => board.value && !props.state.theme?.backgroundImage && !props.state.theme?.backgroundColor ? modes[props.state.round.type].board : '');
const style = computed(() => themeStyle(backdrop.value ? { backgroundColor: '#1d0f33', panelColor: '#2f1a4a', textColor: '#fff5e8', accentColor: 'var(--dark-accent)', accentColor2: 'var(--dark-accent2)', ...props.state.theme, backgroundImage: '' } : props.state?.theme));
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
      <header><div class="row"><img v-if="safeMedia(state.theme?.logo)" :src="state.theme.logo" alt="Quizlogo" class="logo" /><img v-else src="/mark.png" alt="" class="canvas-mark" /><h1>{{ state.title }}</h1></div><Countdown :state="state" /><span>{{ state.players?.length || 0 }} {{ state.team_mode === 'individueel' ? (state.players?.length === 1 ? 'deelnemer' : 'deelnemers') : (state.players?.length === 1 ? 'team' : 'teams') }}</span></header>
      <main v-if="board">
        <component :is="modes[state.round.type].display" :question="state.question" :revealed="state.phase === 'reveal'" :players="state.players || []" :timeline="state.timeline" :target="state.hitster_target" :won="state.hitster_won" :answers="state.answer_count || 0" />
      </main>
      <main v-else ref="main">
        <div ref="content" class="fitted-content" :style="{ transform: `translate(-50%, -50%) scale(${fit})` }">
          <section v-if="state.phase === 'round_intro'" class="stack">
            <p>Ronde {{ state.round_idx + 1 }} van {{ state.round_count }}</p><h2>{{ state.round?.title }}</h2><ul><li v-for="rule in state.round?.config?.rules || []" :key="rule">{{ rule }}</li></ul>
          </section>
          <section v-else-if="state.phase === 'slide'" :class="['stack', 'layout-' + (state.question?.payload?.layout || 'text')]">
            <div><h2>{{ state.question?.payload?.title }}</h2><p>{{ state.question?.payload?.text }}</p></div>
            <video v-if="safeMedia(state.question?.payload?.video)" :src="state.question.payload.video" controls playsinline class="slide-media" />
            <img v-else-if="safeMedia(state.question?.payload?.image)" :src="state.question.payload.image" alt="" class="slide-media" />
          </section>
          <section v-else-if="['question', 'reveal'].includes(state.phase) && state.question" class="stack mode-content">
            <p>{{ state.round?.title }} · Vraag {{ state.question_num || state.question_idx + 1 }} van {{ state.question_count }} · {{ state.answer_count || 0 }} antwoorden</p>
            <component :is="modes[state.round?.type]?.display" :question="state.question" :revealed="state.phase === 'reveal'" :players="state.players || []" :timeline="state.timeline" :target="state.hitster_target" :won="state.hitster_won" :top10="state.top10" />
          </section>
          <section v-else-if="['scoreboard', 'finished'].includes(state.phase)" class="stack">
            <h2>{{ state.phase === 'finished' ? 'Eindstand' : 'Tussenstand' }}</h2><ol class="score-grid"><li v-for="score in state.scores" :key="score.player_id"><span>{{ score.rank }}. {{ score.name }}</span><strong>{{ score.score }}</strong></li></ol>
          </section>
          <section v-else-if="state.phase === 'round_end'"><h2>Einde ronde {{ state.round_idx + 1 }}</h2><p>Wacht op de host.</p></section>
        </div>
      </main>
      <Penalty :penalty="state.penalty" />
      </template>
    </article>
    <p v-else>Verbinden met de sessie…</p>
  </div>
</template>
