<script setup lang="ts">
// Laat bestanden vanuit een map op het veld slepen.
import { onMounted, onUnmounted, ref } from 'vue';
const props = defineProps<{ accept: string; disabled?: boolean }>();
const emit = defineEmits<{ files: [File[]] }>();
const over = ref(false), error = ref('');
const hasFiles = (event: DragEvent) => !!event.dataTransfer?.types.includes('Files');
function enter(event: DragEvent) {
  if (!hasFiles(event)) return;
  event.preventDefault();
  over.value = !props.disabled;
}
function leave(event: DragEvent) {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) over.value = false;
}
function drop(event: DragEvent) {
  if (!hasFiles(event)) return;
  event.preventDefault();
  over.value = false;
  if (props.disabled) return;
  const types = props.accept.split(',');
  const files = Array.from(event.dataTransfer!.files).filter(file => types.includes(file.type));
  error.value = files.length ? '' : 'Dit bestand kan hier niet worden gebruikt.';
  if (files.length) emit('files', files);
}
// Naast een veld loslaten opent het bestand anders in de browser, en dan ben je de bouwer kwijt.
const guard = (event: DragEvent) => { if (hasFiles(event)) event.preventDefault(); };
onMounted(() => { window.addEventListener('dragover', guard); window.addEventListener('drop', guard); });
onUnmounted(() => { window.removeEventListener('dragover', guard); window.removeEventListener('drop', guard); });
</script>
<template>
  <div class="dropzone" :class="{ over }" @dragenter="enter" @dragover="enter" @dragleave="leave" @drop="drop">
    <slot />
    <p v-if="error" role="alert">{{ error }}</p>
  </div>
</template>
