<script setup lang="ts">
defineProps<{ error?: boolean }>();
</script>
<template><div :role="error ? 'alert' : 'status'" class="message" :class="{ error }"><slot /></div></template>
