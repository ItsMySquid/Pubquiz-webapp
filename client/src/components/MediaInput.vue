<script setup lang="ts">
import { ref } from 'vue';
import { api } from '../api';
import Button from './base/Button.vue';
const props = defineProps<{ modelValue?: string; multiple?: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [string]; add: [string] }>();
const input = ref<HTMLInputElement>();
const busy = ref(false), error = ref('');
async function pick(event: Event) {
  const files = (event.target as HTMLInputElement).files;
  if (!files?.length) return;
  busy.value = true; error.value = '';
  try {
    for (const file of files) {
      const result = await api.admin.upload(file);
      if (props.multiple) emit('add', result.url); else emit('update:modelValue', result.url);
    }
  } catch (err: any) { error.value = err.message; }
  finally { busy.value = false; if (input.value) input.value.value = ''; }
}
const isVideo = (url?: string) => /\.(mp4|webm|mov)(\?|$)/i.test(url || '');
</script>
<template>
  <div class="stack">
    <Button :disabled="busy" @click="input?.click()">{{ busy ? 'Uploaden…' : multiple ? 'Media toevoegen' : 'Media kiezen' }}</Button>
    <input ref="input" type="file" accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm,video/quicktime" :multiple="multiple" hidden @change="pick" />
    <label>Media-URL<input :value="modelValue" type="url" placeholder="of URL plakken" @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)" /></label>
    <small>Afbeelding: maximaal 10 MB. Video: maximaal 100 MB. Geen SVG of HTML.</small>
    <p v-if="error" role="alert">{{ error }}</p>
    <div v-if="modelValue" class="stack"><video v-if="isVideo(modelValue)" :src="modelValue" class="question-media" controls playsinline /><img v-else :src="modelValue" alt="Mediavoorbeeld" class="question-media" /><Button danger @click="emit('update:modelValue', '')">Media verwijderen</Button></div>
  </div>
</template>
