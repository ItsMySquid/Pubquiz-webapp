<script setup lang="ts">
defineProps<{ name: 'up' | 'down' }>();
</script>
<template><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path :d="name === 'up' ? 'M12 20V4M5 11l7-7 7 7' : 'M12 4v16M5 13l7 7 7-7'" /></svg></template>
