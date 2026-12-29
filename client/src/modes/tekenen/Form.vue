<script setup lang="ts">
import { computed } from 'vue';
const props = defineProps<{ modelValue: any }>();
const p = computed(() => props.modelValue.payload);
const a = computed(() => props.modelValue.answer);
function number(key: string, event: Event) {
  const value = (event.target as HTMLInputElement).value;
  if (value === '') delete p.value[key]; else p.value[key] = Number(value);
}
</script>

<template>
  <div class="stack">
    <label>Geheime tekenopdracht<input v-model="p.text" maxlength="100" placeholder="Bijvoorbeeld: een tractor" /></label>
    <label>Ook goed (komma's)<input :value="(a.aliases || []).join(', ')" @change="a.aliases = ($event.target as HTMLInputElement).value.split(',').map(s => s.trim()).filter(Boolean)" placeholder="trekker, landbouwvoertuig" /></label>
    <div class="row">
      <label class="grow">Tekentijd (seconden, 0 is geen)<input type="number" min="0" max="3600" :value="p.drawSeconds" placeholder="90" @input="number('drawSeconds', $event)" /></label>
      <label class="grow">Raadtijd (seconden, 0 is geen)<input type="number" min="0" max="3600" :value="p.guessSeconds" placeholder="45" @input="number('guessSeconds', $event)" /></label>
    </div>
    <label>Punten voor wie goed raadt<input type="number" min="0" :value="p.points" placeholder="10" @input="number('points', $event)" /></label>
  </div>
</template>
