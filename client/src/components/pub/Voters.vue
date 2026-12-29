<script setup lang="ts">
// Alleen bolletjes: wie wat koos, is stof voor discussie aan tafel.
defineProps<{ voters: unknown[] }>();
</script>
<template>
  <span v-if="voters.length" class="voters" role="img" :aria-label="voters.length + (voters.length === 1 ? ' stem' : ' stemmen')">
    <i v-for="n in Math.min(voters.length, 30)" :key="n" />
  </span>
</template>
<style>
.voters { display: flex; flex-wrap: wrap; justify-content: flex-end; align-content: center; gap: 4px; margin-left: auto; max-width: 45%; }
.voters i { width: 16px; height: 16px; border-radius: 50%; background: var(--brand, #fc4a17); border: 2px solid #fbeeda; }
</style>
