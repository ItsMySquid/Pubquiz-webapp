<script setup lang="ts">
import { computed } from 'vue';

// Het slotscherm van de ronde: rood bij verlies (met de straf), confetti bij winst.
// quiet: op de telefoon geen straf; die staat al op het grote scherm.
const props = defineProps<{ state: any; quiet?: boolean }>();
const won = computed(() => !!props.state.hitster_won);
const penalty = computed(() => props.state.round?.config?.lossPenalty || props.state.penalty?.wrong || '');
const icon = computed(() => props.state.penalty?.wrongIcon || '🍻');
const colors = ['#fc4a17', '#ffc15a', '#2fb8ff', '#ff3d8b', '#fdf1da', '#22c55e'];
// Vaste spreiding, zodat de snippers bij een nieuwe spelstatus niet verspringen.
const confetti = Array.from({ length: 90 }, (_, i) => ({
  left: (i * 37.7) % 100 + '%', background: colors[i % colors.length],
  '--wait': -((i * 0.53) % 4) + 's', '--fall': 3 + (i % 5) * 0.45 + 's',
  '--drift': ((i % 7) - 3) * 22 + 'px',
}));
</script>
<template>
  <div :class="['outro', won ? 'win' : 'loss']" role="status">
    <template v-if="won">
      <span class="outro-confetti" aria-hidden="true"><i v-for="(piece, i) in confetti" :key="i" :style="piece"></i></span>
      <span class="outro-icon" aria-hidden="true">🏆</span>
      <strong>Gewonnen!</strong>
      <p>Alle {{ state.hitster_target }} platen liggen op de tijdlijn.</p>
    </template>
    <template v-else>
      <strong>Jammer, jullie hebben gefaald</strong>
      <p v-if="penalty && !quiet" class="outro-penalty"><span aria-hidden="true">{{ icon }}</span><small>De straf</small>{{ penalty }}</p>
      <p v-else>Het doel van {{ state.hitster_target }} platen is niet meer haalbaar.</p>
    </template>
    <slot />
  </div>
</template>
<style>
/* Komt na een paar tellen, zodat iedereen eerst de laatste plaat ziet. */
.outro { position: fixed; inset: 0; z-index: 10; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1rem; padding: 2rem; text-align: center; color: #fff; overflow: hidden; animation: outro-in .5s ease-out var(--outro-wait, 3.5s) both; }
.outro.loss { background: radial-gradient(circle at 50% 40%, #e11d2e, #7f0d18 75%); }
.outro.win { background: radial-gradient(circle at 50% 40%, #35205c, #140a24 75%); }
.outro strong { font-family: var(--font-display); font-weight: 800; font-size: clamp(2.4rem, 11vw, 4rem); line-height: 1.05; z-index: 1; }
.outro.win strong { color: #ffc15a; text-shadow: 0 0 30px #fc4a17; }
.outro p { margin: 0; z-index: 1; font-size: 1.2rem; }
.outro-icon { font-size: 4rem; line-height: 1; z-index: 1; }
.outro-penalty { display: flex; flex-direction: column; align-items: center; gap: .3rem; max-width: 90%; padding: 1.2rem 2rem; border-radius: var(--radius-large); background: #fff; color: #7f0d18; font-weight: 800; overflow-wrap: anywhere; }
.outro-penalty span { font-size: 2.6em; line-height: 1; }
.outro-penalty small { font-weight: 600; font-size: .75em; }
.slide-canvas .outro { gap: 24px; animation: outro-in .5s ease-out var(--outro-wait, 3.5s) both !important; }
.slide-canvas .outro strong { font-size: 84px; }
.slide-canvas .outro p { font-size: 32px; }
.slide-canvas .outro-penalty { font-size: 52px; padding: 24px 60px; }
.slide-canvas .outro-icon { font-size: 130px; }
.outro-confetti { position: absolute; inset: 0; pointer-events: none; }
.outro-confetti i { position: absolute; top: -20px; width: 12px; height: 20px; border-radius: 2px; }
.outro-confetti i, .slide-canvas .outro-confetti i { animation: outro-fall var(--fall) linear var(--wait) infinite !important; }
@keyframes outro-in { from { opacity: 0; visibility: hidden; transform: scale(1.08); } to { opacity: 1; visibility: visible; transform: none; } }
@keyframes outro-fall { from { transform: translate(0, -20px) rotate(0); } to { transform: translate(var(--drift), 105vh) rotate(720deg); } }
.phone-root .outro-confetti i:nth-child(n+31) { display: none; }
@media (prefers-reduced-motion: reduce) { .outro-confetti { display: none; } }
</style>
