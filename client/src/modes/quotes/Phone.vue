<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import PickList from '../../components/pub/PickList.vue';
import AnswerBar from '../../components/pub/AnswerBar.vue';
const props = defineProps<{ question: any; people?: string[]; locked: boolean; myAnswer?: any; state?: any; onSubmit: (p: any) => void }>();
const q = computed(() => props.question?.payload || {});
const names = computed<string[]>(() => {
  if (q.value.free) return [];
  const own = (q.value.options || []).filter(Boolean);
  return own.length ? own : props.people || [];
});
const revealed = computed(() => props.state?.phase === 'reveal');
const submitted = computed(() => !!props.myAnswer);
const sender = computed(() => props.question?.answer?.sender || '');
const pick = ref('');
watch(() => [props.question?.id, props.myAnswer], () => { if (props.myAnswer) pick.value = props.myAnswer.payload?.sender || ''; }, { immediate: true });
function confirm() { if (pick.value.trim()) props.onSubmit({ sender: pick.value.trim() }); }
</script>

<template>
  <div v-if="question" class="pub-phone">
    <figure class="quote-card"><blockquote>{{ q.quote }}</blockquote><figcaption v-if="q.date">{{ q.date }}</figcaption></figure>
    <div v-if="revealed" class="speaker"><b aria-hidden="true">{{ sender.charAt(0).toUpperCase() }}</b><p><small>Gezegd door</small><strong>{{ sender }}</strong></p></div>
    <PickList v-if="names.length" kind="name" :items="names.map(n => ({ key: n, label: n, badge: n.charAt(0).toUpperCase() }))" :picked="pick" :disabled="locked || submitted" :revealed="revealed" :correct="sender" @pick="pick = $event" />
    <form v-else @submit.prevent="confirm"><label class="pub-field">Van wie is deze quote?<input v-model="pick" :disabled="locked || submitted" maxlength="200" autocomplete="off" placeholder="Naam" /></label></form>
    <AnswerBar label="Zet mijn antwoord vast" :ready="!!pick.trim()" :submitted="submitted" :locked="locked" :revealed="revealed" :score="myAnswer?.score" @confirm="confirm" />
  </div>
</template>
