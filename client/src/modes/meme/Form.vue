<script setup lang="ts">
import { computed } from 'vue';
import MediaInput from '../../components/MediaInput.vue';
const props = defineProps<{ modelValue: any }>();
const p = computed(() => props.modelValue.payload);
</script>

<template>
  <div class="stack">
    <MediaInput v-model="p.image" />
    <label>Tekst bij de vraag (optioneel)<input v-model="p.text" placeholder="Bijv. Bedenk de beste caption" /></label>
    <label>Punten voor de winnaar<input v-model.number="p.points" type="number" min="0" /></label>
  </div>
</template>
