<script setup lang="ts">
import { computed } from 'vue';
import Card from '../../components/base/Card.vue';

// Voorleeskaart voor de host: alleen feiten die uit de quiz zelf volgen, plus het eigen weetje van de maker.
const props = defineProps<{ host: any }>();
const answer = computed(() => props.host.question?.answer || {});
const facts = computed(() => {
  const a = answer.value, year = +a.year;
  if (!a.title || !year) return [];
  const age = new Date().getFullYear() - year;
  const others = (props.host.state.timeline || []).filter((card: any) => card.q !== props.host.question.id);
  const before = others.filter((card: any) => card.year <= year).at(-1);
  const after = others.find((card: any) => card.year > year);
  const years = (n: number) => n === 1 ? '1 jaar' : n + ' jaar';
  return [
    age > 0 ? `Uit ${year}, dat is ${years(age)} geleden.` : `Uit ${year}.`,
    a.album ? `Staat op het album “${a.album}”.` : '',
    before ? (before.year === year ? `Zelfde jaar als “${before.title}” van ${before.artist}.` : `${years(year - before.year)} na “${before.title}” van ${before.artist}.`) : others.length ? 'Ouder dan alles wat al op de tijdlijn ligt.' : '',
    after ? `${years(after.year - year)} vóór “${after.title}” van ${after.artist}.` : others.length ? 'Nieuwer dan alles wat al op de tijdlijn ligt.' : '',
  ].filter(Boolean);
});
const standing = computed(() => {
  const s = props.host.state;
  if (s.hitster_won) return 'Doel gehaald. De ronde is klaar.';
  if (s.hitster_lost) return 'Niet meer haalbaar. De groep heeft verloren.';
  return `Nog ${s.hitster_needed} ${s.hitster_needed === 1 ? 'plaat' : 'platen'} nodig, ${s.hitster_remaining} ${s.hitster_remaining === 1 ? 'nummer' : 'nummers'} te gaan.`;
});
</script>
<template>
  <Card class="stack" aria-label="Voorlezen">
    <h2>Voorlezen na de onthulling</h2>
    <template v-if="answer.title">
      <p class="hit-read"><strong>{{ answer.title }}</strong> van {{ answer.artist }}</p>
      <p v-if="answer.fact" class="hit-fact">{{ answer.fact }}</p>
      <ul><li v-for="fact in facts" :key="fact">{{ fact }}</li></ul>
      <small v-if="!answer.fact">Voeg in de quizbouwer een eigen weetje toe bij dit nummer.</small>
    </template>
    <p><strong>{{ standing }}</strong></p>
  </Card>
</template>
<style scoped>
.hit-read { font-size: 1.25rem; }
.hit-fact { font-size: 1.15rem; white-space: pre-line; }
</style>
