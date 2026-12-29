<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import PickList from '../../components/pub/PickList.vue';
import AnswerBar from '../../components/pub/AnswerBar.vue';
import { euro, labels, priceChoices } from './dossier';
const props = defineProps<{ question: any; locked: boolean; myAnswer?: any; state?: any; onSubmit: (p: any) => void }>();
const p = computed(() => props.question?.payload || {});
const options = computed(() => priceChoices(p.value));
const revealed = computed(() => props.state?.phase === 'reveal');
const submitted = computed(() => !!props.myAnswer);
const amount = ref(0), choice = ref<number | null>(null);
watch(() => [props.question?.id, props.myAnswer], () => {
  if (!props.myAnswer) return;
  amount.value = +props.myAnswer.payload?.amount || 0;
  choice.value = props.myAnswer.payload?.choice ?? null;
}, { immediate: true });
const formatted = computed(() => amount.value ? amount.value.toLocaleString('nl-NL') : '');
function type(event: Event) {
  const input = event.target as HTMLInputElement;
  amount.value = Number(input.value.replace(/\D/g, '').slice(0, 9));
  input.value = formatted.value;
}
const step = (delta: number) => amount.value = Math.max(0, amount.value + delta);
const ready = computed(() => options.value ? choice.value !== null : amount.value > 0);
function confirm() { if (ready.value) props.onSubmit(options.value ? { choice: choice.value } : { amount: amount.value }); }
const own = computed(() => options.value ? options.value[props.myAnswer?.payload?.choice] : props.myAnswer?.payload?.amount);
const difference = computed(() => Math.abs(Number(own.value) - Number(props.question?.answer?.price)));
</script>

<template>
  <div v-if="question" class="pub-phone">
    <div class="pub-card house">
      <h2>{{ p.title || 'Wat is deze woning waard?' }}</h2>
      <ul class="dossier-labels"><li v-for="item in labels(p)" :key="item.name"><small>{{ item.name }}</small>{{ item.value }}</li></ul>
    </div>

    <div v-if="revealed" class="pub-card verdict">
      <p>Vraagprijs <strong>{{ euro(question.answer?.price) }}</strong></p>
      <template v-if="submitted"><p>Jouw taxatie <strong>{{ euro(own) }}</strong></p><p>{{ difference ? euro(difference) + ' verschil' : 'Precies goed' }}</p></template>
      <a v-if="p.fundaUrl" :href="p.fundaUrl" target="_blank" rel="noopener">Bekijk op Funda</a>
    </div>
    <PickList v-else-if="options" :items="options.map((o, key) => ({ key, label: euro(o), badge: 'ABCD'[key] + '.' }))" :picked="choice" :disabled="locked || submitted" :revealed="false" @pick="choice = $event" />
    <div v-else class="money">
      <label class="pub-field">Jouw taxatie<span><i aria-hidden="true">€</i><input :value="formatted" :disabled="locked || submitted" inputmode="numeric" autocomplete="off" placeholder="0" @input="type" @keyup.enter="confirm" /></span></label>
      <div v-if="!locked && !submitted" class="steps-row">
        <button v-for="delta in [-25000, -5000, 5000, 25000]" :key="delta" type="button" @click="step(delta)">{{ delta > 0 ? '+' : '−' }} {{ Math.abs(delta) / 1000 }}k</button>
      </div>
    </div>
    <AnswerBar label="Zet mijn taxatie vast" :ready="ready" :submitted="submitted" :locked="locked" :revealed="revealed" :score="myAnswer?.score" @confirm="confirm" />
  </div>
</template>
