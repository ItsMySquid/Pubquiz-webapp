<script setup lang="ts">
import { computed } from 'vue';
import MediaInput from '../../components/MediaInput.vue';
const props = defineProps<{ modelValue: any }>();
const p = computed(() => props.modelValue.payload);
const a = computed(() => props.modelValue.answer);
function kindChanged() {
  if (p.value.kind === 'boolean') p.value.options = ['Waar', 'Niet waar'];
  if (p.value.kind === 'mc' && !p.value.options?.length) p.value.options = ['', ''];
  a.value.choice = undefined;
}
</script>

<template>
  <div class="stack">
    <label>Vraagsoort<select v-model="p.kind" @change="kindChanged"><option value="mc">Meerkeuze</option><option value="boolean">Waar of niet waar</option><option value="open">Open vraag</option></select></label>
    <label>Vraagtekst<textarea v-model="p.text" rows="3" /></label>
    <label>Punten<input v-model.number="p.points" type="number" min="0" /></label>
    <MediaInput v-model="p.image" />
    <fieldset v-if="p.kind === 'mc' || p.kind === 'boolean'">
      <legend>Antwoordopties; markeer het juiste antwoord</legend>
      <label v-for="(_, index) in p.options" :key="index" class="option-editor">
        <input v-model="a.choice" type="radio" :value="index" :name="'correct-' + modelValue.id" :aria-label="'Optie ' + (index + 1) + ' is juist'" />
        <input v-model="p.options[index]" :aria-label="'Antwoordoptie ' + (index + 1)" :readonly="p.kind === 'boolean'" />
      </label>
      <div v-if="p.kind === 'mc'" class="row">
        <button type="button" :disabled="p.options.length >= 6" @click="p.options.push('')">Optie toevoegen</button>
        <button type="button" :disabled="p.options.length <= 2" @click="p.options.pop(); a.choice = undefined">Laatste optie verwijderen</button>
      </div>
    </fieldset>
    <template v-else>
      <label>Juiste antwoord<input v-model="a.text" /></label>
      <label>Alternatieve schrijfwijzen (komma's)<input :value="(a.aliases || []).join(', ')" @input="a.aliases = ($event.target as HTMLInputElement).value.split(',').map(s => s.trim()).filter(Boolean)" /></label>
    </template>
  </div>
</template>
