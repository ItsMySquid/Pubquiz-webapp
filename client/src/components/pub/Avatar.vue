<script setup lang="ts">
// Herkenbaar rondje met de beginletters; dezelfde deelnemer houdt overal dezelfde kleur.
const props = defineProps<{ name: string; id?: number }>();
const colors = ['#fc4a17', '#ffc15a', '#57b4a0', '#7aa7ff', '#e77fb0', '#a7c957', '#c79bff', '#ff8a70'];
const color = () => colors[(props.id ?? [...props.name].reduce((n, c) => n + c.charCodeAt(0), 0)) % colors.length];
const initials = () => props.name.trim().split(/\s+/).slice(0, 2).map(word => [...word][0]).join('').toUpperCase();
</script>
<template><span class="avatar" :style="{ background: color() }" aria-hidden="true">{{ initials() }}</span></template>
<style>
.avatar { flex: none; display: inline-grid; place-items: center; width: 1.7em; height: 1.7em; border-radius: 50%; color: #22150e; font-family: var(--font-display); font-weight: 800; font-style: normal; line-height: 1; }
.avatar * { font-size: inherit; }
</style>
