<script setup lang="ts">
import { computed } from 'vue';
import MediaView from '../../components/MediaView.vue';
import Tally from '../../components/pub/Tally.vue';
const props = defineProps<{ question: any; revealed: boolean; state?: any; players?: any[]; answers?: number }>();
const q = computed(() => props.question?.payload || {});
const sender = computed(() => props.question?.answer?.sender);
const names = computed(() => q.value.free ? [] : (q.value.options || []).filter(Boolean));
</script>

<template>
  <div v-if="question" class="pub-screen quote-screen">
    <div class="quote-row">
      <figure class="quote-card" :class="{ long: (q.quote || '').length > 160 }"><blockquote>{{ q.quote }}</blockquote><figcaption v-if="q.date">{{ q.date }}</figcaption></figure>
      <MediaView v-if="q.image" :src="q.image" klass="quote-photo" />
    </div>
    <div v-if="revealed && sender" class="speaker"><b aria-hidden="true">{{ sender.charAt(0).toUpperCase() }}</b><p><small>Gezegd door</small><strong>{{ sender }}</strong></p></div>
    <template v-else>
      <div v-if="names.length" class="name-tags"><span v-for="n in names" :key="n">{{ n }}</span></div>
      <p v-else class="quote-ask">Van wie is deze quote?</p>
      <Tally v-if="players?.length" :answers="answers || 0" :total="players.length" />
    </template>
  </div>
</template>
