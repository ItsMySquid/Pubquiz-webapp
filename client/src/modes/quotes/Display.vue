<script setup lang="ts">
import { computed } from 'vue';
import MediaView from '../../components/MediaView.vue';
import Tally from '../../components/pub/Tally.vue';
import Voters from '../../components/pub/Voters.vue';
const props = defineProps<{ question: any; revealed: boolean; state?: any; players?: any[]; answers?: number }>();
const q = computed(() => props.question?.payload || {});
const sender = computed(() => props.question?.answer?.sender);
const names = computed(() => q.value.free ? [] : (q.value.options || []).filter(Boolean));
// Na de onthulling: elke gekozen (of voorgestelde) naam met wie erop stemde.
const picks = computed(() => {
  const results: any[] = props.revealed ? props.state?.results || [] : [];
  const all = [...new Set<string>([...names.value, ...results.map(r => r.payload?.sender).filter(Boolean)])];
  const same = (a: string, b: string) => a.trim().toLowerCase() === String(b || '').trim().toLowerCase();
  return all.filter((n, i) => all.findIndex(other => same(other, n)) === i).slice(0, 8)
    .map(name => ({ name, right: same(name, sender.value || ''), voters: results.filter(r => same(name, r.payload?.sender)) }));
});
</script>

<template>
  <div v-if="question" class="pub-screen quote-screen">
    <div class="quote-row">
      <figure class="quote-card" :class="{ long: (q.quote || '').length > 160 }"><blockquote>{{ q.quote }}</blockquote><figcaption v-if="q.date">{{ q.date }}</figcaption></figure>
      <MediaView v-if="q.image" :src="q.image" klass="quote-photo" />
    </div>
    <template v-if="revealed && sender">
      <div class="speaker"><b aria-hidden="true">{{ sender.charAt(0).toUpperCase() }}</b><p><small>Gezegd door</small><strong>{{ sender }}</strong></p></div>
      <div v-if="picks.length" class="table-answers"><div v-for="pick in picks" :key="pick.name" class="table-answer" :class="pick.right ? 'right' : 'off'"><span>{{ pick.name }}</span><Voters :voters="pick.voters" /></div></div>
    </template>
    <template v-else>
      <div v-if="names.length" class="name-tags"><span v-for="n in names" :key="n">{{ n }}</span></div>
      <p v-else class="quote-ask">Van wie is deze quote?</p>
      <Tally v-if="players?.length" :answers="answers || 0" :total="players.length" />
    </template>
  </div>
</template>
