<script setup lang="ts">
defineProps<{ penalty?: { wrong: string; allCorrect: string; wrongIcon: string; allCorrectIcon: string } | null }>();
</script>
<template>
  <div v-if="penalty" class="penalty" role="group" aria-label="Straf">
    <p v-if="penalty.allCorrect" class="penalty-note good"><span class="penalty-icon" aria-hidden="true">{{ penalty.allCorrectIcon }}</span><span><strong>Alles goed</strong>{{ penalty.allCorrect }}</span></p>
    <p v-if="penalty.wrong" class="penalty-note bad"><span class="penalty-icon" aria-hidden="true">{{ penalty.wrongIcon }}</span><span><strong>Fout</strong>{{ penalty.wrong }}</span></p>
  </div>
</template>
