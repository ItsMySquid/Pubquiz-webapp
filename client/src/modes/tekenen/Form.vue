<script setup lang="ts">
import { computed } from 'vue';
import MediaInput from '../../components/MediaInput.vue';
const props = defineProps<{ modelValue: any }>();
const p = computed(() => props.modelValue.payload);
</script>

<template>
  <div class="stack">
    <label>Tekenopdracht<textarea v-model="p.text" rows="2" placeholder="Bijv. Teken een tractor" /></label>
    <label>Punten<input v-model.number="p.points" type="number" min="0" /></label>
    <MediaInput v-model="p.image" />
  </div>
</template>
