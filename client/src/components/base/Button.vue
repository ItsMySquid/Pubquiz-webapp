<script setup lang="ts">
withDefaults(defineProps<{ type?: 'button' | 'submit' | 'reset'; primary?: boolean; danger?: boolean }>(), { type: 'button' });
</script>
<template><button :type="type" :class="{ primary, danger }"><slot /></button></template>
