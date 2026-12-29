<script setup lang="ts">
const same = (a: string | null, b: string) => String(a || '').trim().toLowerCase() === b.trim().toLowerCase();
// Goed of fout over het hele scherm; woord en teken zeggen het ook zonder kleur.
defineProps<{ verdict: { good: boolean; mine: string | null; right: string; penalty: string; points: number }; icon?: string }>();
</script>
<template>
  <section class="verdict-screen" role="status">
    <p class="verdict-mark" aria-hidden="true">{{ verdict.good ? '✓' : '✗' }}</p>
    <h2>{{ verdict.good ? 'Goed!' : verdict.mine === null ? 'Geen antwoord' : 'Fout' }}</h2>
    <p v-if="verdict.good && verdict.points" class="verdict-points">+{{ verdict.points }} {{ verdict.points === 1 ? 'punt' : 'punten' }}</p>
    <dl>
      <template v-if="verdict.mine !== null && !(verdict.good && same(verdict.mine, verdict.right))"><dt>Jouw antwoord</dt><dd>{{ verdict.mine }}</dd></template>
      <dt>{{ verdict.good && same(verdict.mine, verdict.right) ? 'Jouw antwoord was juist' : 'Het juiste antwoord' }}</dt><dd class="right">{{ verdict.right }}</dd>
    </dl>
    <p v-if="verdict.penalty" class="verdict-penalty"><span aria-hidden="true">{{ icon || '🍻' }}</span><small>Jouw straf</small><strong>{{ verdict.penalty }}</strong></p>
    <slot />
  </section>
</template>
<style>
.verdict-screen { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .5rem; text-align: center; color: #fff; padding-block: .5rem; }
.verdict-screen p, .verdict-screen dl, .verdict-screen dd { margin: 0; }
.verdict-mark { display: grid; place-items: center; width: 4.6rem; height: 4.6rem; border-radius: 50%; background: #fff; color: #14532d; font-size: 2.8rem; font-weight: 700; line-height: 1; }
.verdict-bad .verdict-mark { color: #8f1d14; }
.verdict-screen h2, .phone-root .verdict-screen h2 { margin: 0; font-size: 3rem; line-height: 1; }
.verdict-points { font-family: var(--font-display); font-size: 1.8rem; font-weight: 800; }
.verdict-screen dl { width: 100%; margin-top: .6rem; }
.verdict-screen dt { font-size: .95rem; opacity: .85; margin-top: .6rem; }
.verdict-screen dd { font-size: 1.15rem; font-weight: 600; overflow-wrap: anywhere; }
.verdict-screen dd.right { font-size: 1.4rem; font-weight: 700; }
.verdict-penalty { display: flex; flex-direction: column; align-items: center; margin-top: .9rem !important; width: 100%; padding: .8rem 1rem; border-radius: 1rem; background: #fff; color: #8f1d14; overflow-wrap: anywhere; }
.verdict-penalty span { font-size: 1.9rem; line-height: 1.2; }
.verdict-penalty small { font-size: .85rem; font-weight: 600; }
.verdict-penalty strong { font-size: 1.35rem; line-height: 1.25; }
</style>
