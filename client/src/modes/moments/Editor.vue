<script setup lang="ts">
import { ref } from 'vue';
import { api } from '../../api';
import { safeMedia } from '../../themes';
import DropZone from '../../components/DropZone.vue';
import Button from '../../components/base/Button.vue';
// Bewerkt de meegegeven (reactieve) payload van de vraag.
const props = defineProps<{ payload: any }>();
const busy = ref<number | null>(null), error = ref('');
async function pick(index: number, event: Event) {
  const input = event.target as HTMLInputElement, file = input.files?.[0];
  if (file) await upload(index, file);
  input.value = '';
}
async function upload(index: number, file: File) {
  busy.value = index; error.value = '';
  try { props.payload.nominees[index].image = (await api.admin.upload(file)).url; }
  catch (err: any) { error.value = err.message; }
  finally { busy.value = null; }
}
const add = () => props.payload.nominees.push({ title: '', description: '', persons: '', image: '' });
</script>

<template>
  <div class="moment-editor">
    <details>
      <summary>Zo werkt deze ronde</summary>
      <p>Vul een categorie en minstens twee momenten in. Foto’s en verhalen staan op het grote scherm; op de telefoon kiezen deelnemers uit de titels en zetten ze anoniem één stem vast. Het moment met de meeste stemmen wint; bij gelijkspel delen die momenten de winst. Deze ronde geeft geen punten en kent geen straf.</p>
    </details>
    <label>Categorie<input v-model="payload.category" maxlength="80" placeholder="Bijvoorbeeld: beste verjaardag" /></label>
    <p v-if="error" role="alert">{{ error }}</p>
    <article v-for="(c, i) in payload.nominees" :key="i" class="moment-edit">
      <DropZone accept="image/jpeg,image/png,image/gif,image/webp" :disabled="busy !== null" @files="upload(Number(i), $event[0])">
        <label class="moment-upload">
          <img v-if="safeMedia(c.image)" :src="c.image" :alt="'Foto van moment ' + (Number(i) + 1)" />
          <span v-else>{{ busy === i ? 'Uploaden…' : 'Foto toevoegen of slepen' }}</span>
          <input type="file" accept="image/jpeg,image/png,image/gif,image/webp" :aria-label="'Foto van moment ' + (Number(i) + 1) + ' kiezen'" :disabled="busy !== null" @change="pick(Number(i), $event)" />
        </label>
      </DropZone>
      <div class="moment-fields">
        <label>Titel<input v-model="c.title" maxlength="80" :placeholder="'Moment ' + (Number(i) + 1)" /></label>
        <label>Omschrijving<textarea v-model="c.description" rows="2" maxlength="400" /></label>
        <label>Wie waren erbij?<input v-model="c.persons" maxlength="120" placeholder="Sanne, Joris" /></label>
        <div class="row">
          <Button v-if="c.image" @click="c.image = ''">Foto weghalen</Button>
          <Button v-if="payload.nominees.length > 2" danger @click="payload.nominees.splice(i, 1)">Moment verwijderen</Button>
        </div>
      </div>
    </article>
    <Button :disabled="payload.nominees.length >= 12" @click="add">Moment toevoegen</Button>
  </div>
</template>
