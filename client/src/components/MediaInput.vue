<script setup lang="ts">
import { ref } from 'vue';
import { api } from '../api';

const props = defineProps<{ modelValue?: string; multiple?: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [string]; add: [string] }>();
const busy = ref(false); const err = ref('');

async function pick(e: Event) {
  const files = (e.target as HTMLInputElement).files;
  if (!files?.length) return;
  busy.value = true; err.value = '';
  try {
    for (const f of files) {
      const r = await api.admin.upload(f);
      if (props.multiple) emit('add', r.url); else emit('update:modelValue', r.url);
    }
  } catch (x: any) { err.value = x.message; } finally { busy.value = false; }
}
const isVideo = (u?: string) => /\.(mp4|webm|mov|m4v|ogg)(\?|$)/i.test(u || '');
</script>

<template>
  <div>
    <label class="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-panel2 border border-dashed border-white/20 cursor-pointer text-sm hover:border-cyan/50">
      {{ busy ? '⏳ Uploaden…' : '📎 ' + (multiple ? 'Media toevoegen' : 'Media kiezen') }}
      <input type="file" accept="image/*,video/*" :multiple="multiple" class="hidden" @change="pick" :disabled="busy" />
    </label>
    <input :value="modelValue" @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
      placeholder="of URL plakken" class="ml-2 px-3 py-2 rounded-lg bg-panel border border-white/10 text-sm w-48" />
    <p v-if="err" class="text-pink text-xs mt-1">{{ err }}</p>
    <div v-if="modelValue" class="mt-2 relative inline-block">
      <video v-if="isVideo(modelValue)" :src="modelValue" class="h-24 rounded-lg" controls />
      <img v-else :src="modelValue" class="h-24 rounded-lg object-cover" />
      <button @click="emit('update:modelValue', '')" class="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-pink text-ink text-xs font-bold">×</button>
    </div>
  </div>
</template>
