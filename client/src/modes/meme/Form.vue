<script setup lang="ts">
import { computed } from 'vue';
import MediaInput from '../../components/MediaInput.vue';
const props = defineProps<{ modelValue: any }>();
const p = computed(() => props.modelValue.payload);
</script>

<template>
  <div class="stack">
    <label>Foto voor de meme</label>
    <MediaInput v-model="p.image" />
    <label>Punten per winnaar<input v-model.number="p.points" type="number" min="0" placeholder="10" /></label>
  </div>
</template>
