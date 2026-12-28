<script setup lang="ts">
defineOptions({ inheritAttrs: false });
defineProps<{ label: string; type?: string }>();
const model = defineModel<string | number>();
</script>
<template><label><span>{{ label }}</span><input v-model="model" :type="type || 'text'" v-bind="$attrs" /></label></template>
