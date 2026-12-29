<script setup lang="ts">
// Alleen het aantal: wat anderen kozen blijft verborgen.
defineProps<{ answers: number; total: number }>();
</script>

<template>
  <div class="pub-tally">
    <span aria-hidden="true"><i v-for="n in Math.min(total, 30)" :key="n" :class="{ in: n <= answers }" /></span>
    <p>{{ answers }} van {{ total }} {{ answers === 1 ? 'antwoord' : 'antwoorden' }} binnen</p>
  </div>
</template>
