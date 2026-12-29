<script setup lang="ts">
import { computed, ref, watch, onUnmounted } from 'vue';
const props = defineProps<{ state: any }>();
const elapsed = ref(0);
let receivedAt = performance.now();
watch(() => props.state?.server_time, () => { receivedAt = performance.now(); elapsed.value = 0; }, { immediate: true });
const timer = setInterval(() => { elapsed.value = performance.now() - receivedAt; }, 100);
onUnmounted(() => clearInterval(timer));
const remaining = computed(() => Math.max(0, Math.ceil(((props.state?.question_deadline || 0) - (props.state?.server_time || 0) - elapsed.value) / 1000)));
</script>
<template><span v-if="state?.phase === 'question' && state.question_deadline" role="timer" :aria-label="remaining + ' seconden resterend'">{{ remaining }} s</span></template>
