<script setup lang="ts">
import { computed } from 'vue';
const props = defineProps<{ src?: string; klass?: string }>();
const isVideo = computed(() => /\.(mp4|webm|mov|m4v|ogg)(\?|$)/i.test(props.src || ''));
</script>

<template>
  <video v-if="src && isVideo" :src="src" :class="klass" controls playsinline />
  <img v-else-if="src" :src="src" :class="klass" />
</template>
