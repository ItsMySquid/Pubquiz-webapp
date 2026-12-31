<script setup lang="ts">
// Anonieme antwoorden als losse ballonnen; gelijke antwoorden staan er eenmaal met een teller.
defineProps<{ items: { text: string; good: boolean | null; count: number }[]; from?: number }>();
</script>
<template>
  <ul class="bubbles">
    <li v-for="(item, i) in items" :key="item.text" :class="{ good: item.good, bad: item.good === false }" :style="{ '--wait': ((from || 0) + i) * 0.12 + 's' }">
      <span>{{ item.text }}</span><b v-if="item.count > 1">×{{ item.count }}</b>
      <i v-if="item.good !== null" :aria-label="item.good ? 'goed' : 'fout'">{{ item.good ? '✓' : '✗' }}</i>
    </li>
  </ul>
</template>
<style>
.bubbles { display: flex; flex-wrap: wrap; align-content: center; justify-content: center; gap: .55em; margin: 0; padding: 0; list-style: none; min-width: 0; min-height: 0; }
.bubbles li { display: flex; align-items: baseline; gap: .4em; max-width: 100%; padding: .3em .8em .35em; border-radius: 1.1em 1.1em 1.1em .25em; background: #fbeeda; color: #2b1b12; font-weight: 700; line-height: 1.2; box-shadow: 0 10px 18px -12px #000d; overflow-wrap: anywhere; }
.bubbles li span { min-width: 0; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.bubbles li.good { background: #17693a; color: #fff; }
.bubbles li.bad { background: #cdbfa6; }
.bubbles li i { font-style: normal; }
@media (prefers-reduced-motion: no-preference) {
  .bubbles li, .slide-canvas .bubbles li { animation: bubble-in .5s ease-out var(--wait) both !important; }
}
@keyframes bubble-in { from { opacity: 0; transform: translateY(14px) scale(.85); } to { opacity: 1; transform: none; } }
</style>
