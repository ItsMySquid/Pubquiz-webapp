<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Button from '../../components/base/Button.vue';
import Card from '../../components/base/Card.vue';
import MemeImage from './MemeImage.vue';
const props = defineProps<{ host: any; act: (action: string, body?: any) => unknown; busy: boolean }>();
const meme = computed(() => props.host.state.meme || { stage: 'make' });
const active = computed(() => ['question', 'reveal'].includes(props.host.phase) && !!props.host.question);
const image = computed(() => props.host.question?.payload?.image);
const open = computed(() => props.host.phase === 'question' && !!props.host.state.question_open);
const awarded = computed(() => props.host.phase === 'reveal');
const total = computed(() => meme.value.entries?.length || 0);
// Dezelfde volgorde als in de presentatie, met de naam van de maker erbij.
const list = computed<any[]>(() => (meme.value.entries || []).map((entry: any) => ({ ...entry, answer: props.host.answers.find((a: any) => a.id === entry.id) })));
const chosen = ref<number[]>([]);
const given = computed(() => props.host.answers.filter((a: any) => a.score > 0).map((a: any) => a.id));
// Als tekst, zodat een gewone verversing van het hostscherm de vinkjes niet wist.
watch(() => `${props.host.question?.id}:${given.value.join()}`, () => { chosen.value = [...given.value]; }, { immediate: true });
const changed = computed(() => [...chosen.value].sort().join() !== [...given.value].sort().join());
const points = computed(() => props.host.question?.payload?.points ?? 10);
</script>

<template>
  <Card v-if="active" class="stack meme-host" aria-label="Meme ronde">
    <h2>Meme ronde</h2>
    <template v-if="open">
      <p role="status">{{ host.answers.length }} van {{ host.players.length }} memes binnen.</p>
      <Button primary :disabled="busy" @click="act('close')">1. Inzendingen sluiten</Button>
    </template>
    <template v-else-if="!host.answers.length && !awarded">
      <p>Er zijn geen memes binnen.</p>
      <Button primary :disabled="busy" @click="act('mode/award', { answer_ids: [] })">Geen punten, doorgaan</Button>
    </template>
    <template v-else>
      <div v-if="!awarded" class="row">
        <Button v-if="meme.stage === 'make'" primary :disabled="busy" @click="act('mode/show', { idx: 0 })">2. Presentatie starten</Button>
        <template v-else-if="meme.stage === 'present'">
          <Button :disabled="busy || meme.idx === 0" @click="act('mode/show', { idx: meme.idx - 1 })">Vorige</Button>
          <strong>{{ meme.idx + 1 }} van {{ total }}</strong>
          <Button primary :disabled="busy || meme.idx >= total - 1" @click="act('mode/show', { idx: meme.idx + 1 })">Volgende</Button>
          <Button :primary="meme.idx >= total - 1" :disabled="busy" @click="act('mode/overview')">3. Naar het overzicht</Button>
        </template>
        <Button v-else :disabled="busy" @click="act('mode/show', { idx: 0 })">Presentatie opnieuw</Button>
      </div>
      <template v-if="meme.stage === 'overview' || awarded">
        <h3>{{ awarded ? 'Toekenning corrigeren' : '4. Wie krijgt de punten?' }}</h3>
        <ul class="meme-choose">
          <li v-for="(entry, i) in list" :key="entry.id">
            <MemeImage :src="image" :top="entry.top" :bottom="entry.bottom" />
            <label><input v-model="chosen" type="checkbox" :value="entry.id" /> {{ entry.answer?.player_name }}<template v-if="entry.answer?.score > 0"> (+{{ entry.answer.score }})</template></label>
            <Button v-if="!awarded" :disabled="busy" :aria-label="'Meme ' + (i + 1) + ' groot tonen'" @click="act('mode/show', { idx: i })">Groot tonen</Button>
          </li>
        </ul>
        <Button primary :disabled="busy || (awarded ? !changed : !chosen.length)" @click="act('mode/award', { answer_ids: chosen })">{{ awarded ? 'Toekenning aanpassen' : `Punten toekennen (${points} per winnaar)` }}</Button>
        <Button v-if="!awarded" :disabled="busy" @click="act('mode/award', { answer_ids: [] })">Geen punten, doorgaan</Button>
      </template>
    </template>
  </Card>
</template>
