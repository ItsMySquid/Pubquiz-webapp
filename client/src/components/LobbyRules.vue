<script setup lang="ts">
// Na het aanschuiven: de regels en straffen van deze quiz, per ronde uit te klappen.
defineProps<{ rules: any }>();
</script>
<template>
  <section v-if="rules" class="lobby-rules" aria-label="Pubquizregels">
    <h2>De regels van vanavond</h2>
    <ul v-if="rules.rules.length" class="lr-general"><li v-for="rule in rules.rules" :key="rule">{{ rule }}</li></ul>
    <ul v-if="rules.penalty" class="lr-penalty" aria-label="Straffen">
      <li v-if="rules.penalty.wrong" class="bad"><span aria-hidden="true">{{ rules.penalty.wrongIcon }}</span><p><small>Fout antwoord</small>{{ rules.penalty.wrong }}</p></li>
      <li v-if="rules.penalty.allCorrect" class="good"><span aria-hidden="true">{{ rules.penalty.allCorrectIcon }}</span><p><small>Alles goed</small>{{ rules.penalty.allCorrect }}</p></li>
    </ul>
    <details v-for="(round, i) in rules.rounds" :key="i">
      <summary><b>{{ Number(i) + 1 }}</b> {{ round.title }}</summary>
      <ul><li v-for="rule in round.rules" :key="rule">{{ rule }}</li></ul>
      <p v-if="round.penalty?.wrong" class="lr-line">Fout: {{ round.penalty.wrong }}</p>
      <p v-if="round.penalty?.allCorrect" class="lr-line">Alles goed: {{ round.penalty.allCorrect }}</p>
      <p v-if="round.loss" class="lr-line">Groep verliest: {{ round.loss }}</p>
    </details>
  </section>
</template>
<style>
.lobby-rules { display: flex; flex-direction: column; gap: .5rem; text-align: left; }
.lobby-rules h2 { margin: .4rem 0 .2rem; font-size: 1.5rem; }
.lobby-rules ul { margin: 0; padding-left: 1.1rem; }
.lobby-rules .lr-penalty { list-style: none; padding: 0; display: flex; flex-direction: column; gap: .4rem; }
.lr-penalty li { display: flex; align-items: center; gap: .7rem; padding: .55rem .8rem; border-radius: .8rem; color: #fff; }
.lr-penalty li.bad { background: #a92a1d; }
.lr-penalty li.good { background: #17693a; }
.lr-penalty li > span { font-size: 1.5rem; }
.lr-penalty p { margin: 0; font-weight: 700; overflow-wrap: anywhere; }
.lr-penalty small { display: block; font-weight: 400; font-size: .85rem; color: #fff; }
.lobby-rules details { border: 1px solid #fbeeda2e; border-radius: .8rem; padding: .1rem .8rem; }
.lobby-rules summary { min-height: 2.9rem; display: flex; align-items: center; gap: .6rem; cursor: pointer; font-weight: 600; overflow-wrap: anywhere; }
.lobby-rules summary::after { content: '+'; margin-left: auto; font-size: 1.3rem; }
.lobby-rules details[open] summary::after { content: '−'; }
.lobby-rules summary b { flex: none; display: grid; place-items: center; width: 1.6rem; height: 1.6rem; border-radius: 50%; background: var(--brand, #fc4a17); color: #2b1b12; }
.lobby-rules details ul { padding-bottom: .5rem; }
.lr-line { margin: 0 0 .5rem; font-weight: 600; }
</style>
