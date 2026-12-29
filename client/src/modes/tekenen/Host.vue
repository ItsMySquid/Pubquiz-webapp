<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Button from '../../components/base/Button.vue';
import Card from '../../components/base/Card.vue';
import { looksRight } from './match';
const props = defineProps<{ host: any; act: (action: string, body?: any) => unknown; busy: boolean }>();
const sketch = computed(() => props.host.state.sketch || { stage: 'pick' });
const active = computed(() => ['question', 'reveal'].includes(props.host.phase) && !!props.host.question);
const playing = computed(() => props.host.phase === 'question');
const open = computed(() => playing.value && !!props.host.state.question_open);
const drawer = ref<number | ''>(''), assignment = ref('');
// Bij elke nieuwe tekening staat de opdracht van de vraag klaar.
watch(() => props.host.question?.id, () => { assignment.value = props.host.question?.payload?.text || ''; drawer.value = ''; }, { immediate: true });
const accepted = computed(() => [sketch.value.assignment || assignment.value, props.host.question?.payload?.text === sketch.value.assignment ? props.host.question?.answer?.aliases || [] : []].flat());
const task = computed(() => sketch.value.stage === 'pick' ? '' : props.host.state.sketch?.assignment || assignment.value);
const todo = computed(() => props.host.answers.filter((a: any) => a.score === null).length);
const status = (score: number | null) => score === null ? 'Nog beoordelen' : score > 0 ? 'Goed' : 'Fout';
</script>

<template>
  <Card v-if="active" class="stack sketch-host" aria-label="Tekenronde">
    <h2>Tekenronde</h2>
    <template v-if="playing && sketch.stage !== 'guess'">
      <label>Tekenaar<select v-model="drawer"><option value="" disabled>{{ sketch.drawer ? 'Nu: ' + sketch.drawer.name : 'Kies een deelnemer' }}</option><option v-for="player in host.players" :key="player.id" :value="player.id">{{ player.name }}</option></select></label>
      <label>Kies een opdracht<select :value="assignment" @change="assignment = ($event.target as HTMLSelectElement).value"><option v-for="prompt in host.extra?.prompts || []" :key="prompt" :value="prompt">{{ prompt }}</option></select></label>
      <label>Of typ een eigen opdracht<input v-model="assignment" maxlength="100" /></label>
      <div class="row">
        <Button primary :disabled="busy || drawer === ''" @click="act('mode/start', { player_id: drawer, text: assignment })">{{ sketch.stage === 'draw' ? 'Andere tekenaar starten' : '1. Tekenen starten' }}</Button>
        <Button :disabled="busy" @click="act('mode/skip')">Tekening overslaan</Button>
      </div>
      <p v-if="sketch.stage === 'draw'" role="status">{{ sketch.drawer?.name }} tekent: <strong>{{ task }}</strong>{{ open ? '' : '. De tekentijd is voorbij; komt er niets binnen, start dan opnieuw.' }}</p>
    </template>
    <template v-else>
      <p v-if="sketch.drawer">{{ sketch.drawer.name }} tekende: <strong>{{ sketch.assignment || assignment }}</strong></p>
      <img v-if="sketch.image" class="sketch-small" :src="sketch.image" alt="De tekening" />
      <div v-if="playing" class="row">
        <Button :primary="open" :disabled="busy || !open" @click="act('close')">2. Raadfase sluiten</Button>
        <Button :primary="!open && !todo" :disabled="busy || open || todo > 0" @click="act('mode/publish')">3. Uitslag publiceren</Button>
        <Button :disabled="busy" @click="act('mode/skip')">Tekening overslaan</Button>
      </div>
      <p role="status">{{ !host.answers.length ? 'Nog geen gokken.' : todo ? `Nog ${todo} te beoordelen.` : 'Alles is beoordeeld.' }}</p>
      <ul class="plate-entries">
        <li v-for="answer in host.answers" :key="answer.id">
          <div><strong>{{ answer.payload.text }}</strong><small>{{ answer.player_name }}<template v-if="answer.score === null && looksRight(answer.payload.text, accepted)">, lijkt goed</template></small></div>
          <span class="plate-status" :class="answer.score === null ? '' : answer.score > 0 ? 'good' : 'bad'">{{ status(answer.score) }}</span>
          <Button :disabled="busy" :aria-pressed="answer.score > 0" :aria-label="'Goedkeuren: ' + answer.player_name" @click="act('mode/judge', { answer_id: answer.id, good: true })">Goedkeuren</Button>
          <Button :disabled="busy" :aria-pressed="answer.score === 0" :aria-label="'Afkeuren: ' + answer.player_name" @click="act('mode/judge', { answer_id: answer.id, good: false })">Afkeuren</Button>
        </li>
      </ul>
    </template>
  </Card>
</template>
