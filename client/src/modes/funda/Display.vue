<script setup lang="ts">
import { computed } from 'vue';
import MediaView from '../../components/MediaView.vue';
import Tally from '../../components/pub/Tally.vue';
import { euro, photos, labels, priceChoices } from './dossier';
const props = defineProps<{ question: any; revealed: boolean; state?: any; players?: any[]; answers?: number }>();
const p = computed(() => props.question?.payload || {});
const imgs = computed(() => photos(p.value));
const options = computed(() => priceChoices(p.value));
const ranking = computed(() => props.question?.answer?.ranking || null);
// Alleen aantallen: de server stuurt hier geen namen mee.
const picked = (i: number) => (props.state?.results || []).filter((r: any) => +r.payload?.choice === i).length;
</script>

<template>
  <div v-if="question" class="pub-screen funda-screen">
    <div class="folder">
      <div class="folder-photos" :class="{ many: imgs.length > 1 }">
        <MediaView v-for="(src, i) in imgs.slice(0, 3)" :key="i" :src="src" klass="folder-photo" />
        <p v-if="!imgs.length" class="folder-empty">Nog geen foto in dit dossier</p>
      </div>
      <div class="folder-file">
            <h2>{{ p.title || 'Wat is deze woning waard?' }}</h2>
        <ul class="dossier-labels"><li v-for="item in labels(p)" :key="item.name"><small>{{ item.name }}</small>{{ item.value }}</li></ul>
        <div class="price-stamp" :class="{ sealed: !revealed }"><small>Vraagprijs</small><strong>{{ revealed ? euro(question.answer?.price) : '€ ???' }}</strong></div>
      </div>
    </div>
    <div v-if="options" class="price-cards">
      <div v-for="(o, i) in options" :key="i" class="price-card" :class="{ right: revealed && question.answer?.choice === i, off: revealed && question.answer?.choice !== i }">
        <b>{{ 'ABCD'[i] }}</b> {{ euro(o) }}
        <span v-if="revealed && picked(i)" class="vote-dots" role="img" :aria-label="picked(i) + ' stemmen'"><i v-for="n in Math.min(picked(i), 24)" :key="n" /></span>
      </div>
    </div>
    <ol v-else-if="revealed && ranking" class="bids">
      <li v-for="(r, i) in ranking.slice(0, 6)" :key="i"><span>{{ i + 1 }}.</span><strong>{{ euro(r.amount) }}</strong><small>{{ r.diff === 0 ? 'precies goed' : euro(r.diff) + ' ernaast' }}</small></li>
    </ol>
    <Tally v-if="!revealed && players?.length" class="corner" :answers="answers || 0" :total="players.length" />
  </div>
</template>
