<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import MemeImage from './MemeImage.vue';
const props = defineProps<{ state: any; question: any; locked: boolean; myAnswer?: any; meId?: number; onSubmit: (p: any) => void }>();
const p = computed(() => props.question?.payload || {});
const meme = computed(() => props.state.meme || { stage: 'make' });
const max = computed(() => meme.value.max || 70);
const mine = computed(() => props.myAnswer?.payload || null);
// Een half afgemaakte meme overleeft een herladen pagina of weggevallen verbinding.
const key = 'meme-' + props.state.code + '-' + props.question.id;
const draft = ref(JSON.parse(sessionStorage.getItem(key) || '{"top":"","bottom":""}'));
watch(draft, value => sessionStorage.setItem(key, JSON.stringify(value)), { deep: true });
const ready = computed(() => !!(draft.value.top.trim() || draft.value.bottom.trim()));
const current = computed(() => meme.value.entries?.[meme.value.idx]);
const send = () => { if (ready.value) props.onSubmit({ top: draft.value.top, bottom: draft.value.bottom }); };
</script>

<template>
  <div v-if="question" class="pub-phone meme-phone">
    <template v-if="meme.stage === 'make'">
      <MemeImage class="meme-preview" :src="p.image" :top="mine ? mine.top : draft.top" :bottom="mine ? mine.bottom : draft.bottom" alt="Jouw meme" />
      <p v-if="mine" class="pub-wait" role="status">Je meme is binnen.</p>
      <p v-else-if="locked" class="pub-wait" role="status">De inzendingen zijn gesloten.</p>
      <form v-else class="meme-form" @submit.prevent="send">
        <label class="pub-field">Bovenste tekst<small>{{ draft.top.length }}/{{ max }}</small><input v-model="draft.top" :maxlength="max" autocomplete="off" enterkeyhint="next" /></label>
        <label class="pub-field">Onderste tekst<small>{{ draft.bottom.length }}/{{ max }}</small><input v-model="draft.bottom" :maxlength="max" autocomplete="off" enterkeyhint="done" /></label>
        <button type="submit" class="pub-action" :disabled="!ready">Meme insturen</button>
      </form>
    </template>
    <template v-else-if="meme.stage === 'present' && current">
      <MemeImage class="meme-preview" :src="p.image" :top="current.top" :bottom="current.bottom" />
      <p class="meme-position" role="status">{{ meme.idx + 1 }} van {{ meme.entries.length }}</p>
    </template>
    <template v-else-if="meme.stage === 'overview'">
      <p class="pub-wait" role="status">Bespreek samen wie wint.</p>
      <ol class="meme-thumbs"><li v-for="(entry, i) in meme.entries" :key="entry.id"><MemeImage :src="p.image" :top="entry.top" :bottom="entry.bottom" /><small>{{ Number(i) + 1 }}</small></li></ol>
    </template>
    <template v-else-if="meme.stage === 'awarded'">
      <p v-if="!meme.winners?.length" class="pub-wait" role="status">Geen punten deze keer.</p>
      <figure v-for="winner in meme.winners" :key="winner.id" class="meme-winner">
        <MemeImage :src="p.image" :top="winner.top" :bottom="winner.bottom" />
        <figcaption><strong>{{ winner.name }}</strong><span>+{{ winner.points }} punten</span></figcaption>
      </figure>
    </template>
  </div>
</template>
