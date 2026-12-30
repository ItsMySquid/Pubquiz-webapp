<script setup lang="ts">
import { computed, ref, onMounted } from 'vue';
import { api } from '../../api';
import DropZone from '../../components/DropZone.vue';
import { safeMedia } from '../../themes';
import { blurred } from './blur';
const props = defineProps<{ modelValue: any }>();
const p = computed(() => props.modelValue.payload);
const a = computed(() => props.modelValue.answer);
const busy = ref(''), error = ref(''), preview = ref('');
const level = ref<number>(p.value.blur || 5);
let turn = 0;
async function show() {
  if (!a.value.image) { preview.value = ''; return; }
  const mine = ++turn;
  const canvas = await blurred(a.value.image, level.value);
  if (mine === turn) preview.value = canvas.toDataURL('image/jpeg', 0.85);
}
// Bewaar de vage versie pas als de schuif stilstaat.
async function save() {
  if (!a.value.image) return;
  busy.value = 'Vage versie bewaren…'; error.value = '';
  const wanted = level.value, source = a.value.image;
  try {
    const canvas = await blurred(source, wanted);
    const blob = await new Promise<Blob>((done, fail) => canvas.toBlob(b => b ? done(b) : fail(new Error('Vervagen is niet gelukt')), 'image/jpeg', 0.85));
    const { url } = await api.admin.upload(new File([blob], 'vaag.jpg', { type: 'image/jpeg' }));
    if (wanted === level.value && source === a.value.image) Object.assign(p.value, { image: url, blur: wanted });
  } catch (err: any) { error.value = err.message || 'Vervagen is niet gelukt'; }
  finally { busy.value = ''; }
}
async function pick(event: Event) {
  const input = event.target as HTMLInputElement, file = input.files?.[0];
  if (file) await upload(file);
  input.value = '';
}
async function upload(file: File) {
  busy.value = 'Uploaden…'; error.value = '';
  try {
    const { url } = await api.admin.upload(file);
    p.value.image = '';
    a.value.image = url;
    await show();
    await save();
  } catch (err: any) { error.value = err.message; busy.value = ''; }
}
onMounted(() => show().catch(() => { error.value = 'De foto kan niet worden geladen.'; }));
</script>

<template>
  <div class="stack">
    <DropZone accept="image/jpeg,image/png,image/webp" :disabled="!!busy" @files="upload($event[0])">
      <label class="photo-drop">
        <img v-if="safeMedia(a.image)" :src="a.image" alt="Originele foto" />
        <span v-else>Foto uploaden, of sleep hem hierheen</span>
        <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Foto kiezen" :disabled="!!busy" @change="pick" />
      </label>
    </DropZone>
    <p v-if="busy" role="status">{{ busy }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <template v-if="a.image">
      <label>Vervaging: {{ level }} van 10<input v-model.number="level" type="range" min="1" max="10" @input="show" @change="save" /></label>
      <figure class="blur-preview"><img v-if="preview" :src="preview" alt="Zo zien deelnemers de foto" /><figcaption>Zo zien deelnemers de foto. Klik op de foto hierboven om een andere te kiezen.</figcaption></figure>
    </template>
    <label>Verwacht antwoord<input v-model="a.text" maxlength="100" placeholder="Bijvoorbeeld: een tractor" /></label>
    <label>Vraag (mag leeg)<input v-model="p.text" maxlength="100" placeholder="Wat zie je op deze foto?" /></label>
    <label>Punten<input v-model.number="p.points" type="number" min="0" placeholder="10" /></label>
  </div>
</template>
