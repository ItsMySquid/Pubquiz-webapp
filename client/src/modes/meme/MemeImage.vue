<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import '@fontsource/anton/latin-400.css';
import '@fontsource/anton/latin-ext-400.css';
import { safeMedia } from '../../themes';
import { layout, type Size } from './layout';
// Foto en tekst in één tekening op de maten van de foto: op elk scherm precies hetzelfde, alleen groter of kleiner.
const props = defineProps<{ src: string; top?: string; bottom?: string; alt?: string }>();
const size = ref<Size | null>(null), font = ref(false);
watch(() => props.src, async src => {
  size.value = null;
  if (!safeMedia(src)) return;
  const image = new Image();
  image.src = src;
  await image.decode().catch(() => {});
  await document.fonts.load('100px Anton').catch(() => {});
  if (src !== props.src || !image.naturalWidth) return;
  font.value = true;
  size.value = { width: 1000, height: Math.round(1000 * image.naturalHeight / image.naturalWidth) };
}, { immediate: true });
const captions = computed(() => size.value && font.value ? [layout(props.top || '', size.value, 'top'), layout(props.bottom || '', size.value, 'bottom')] : []);
</script>

<template>
  <svg v-if="size" class="meme-image" :viewBox="`0 0 ${size.width} ${size.height}`" preserveAspectRatio="xMidYMid meet" role="img" :aria-label="[alt || 'Meme', top, bottom].filter(Boolean).join('. ')">
    <image :href="src" x="0" y="0" :width="size.width" :height="size.height" />
    <template v-for="(caption, i) in captions" :key="i">
      <text v-for="(line, n) in caption.lines" :key="n" :x="size.width / 2" :y="caption.first + n * caption.step" :font-size="caption.font" :stroke-width="caption.font * 0.16">{{ line }}</text>
    </template>
  </svg>
  <div v-else class="meme-image loading" role="status">Foto laden…</div>
</template>
