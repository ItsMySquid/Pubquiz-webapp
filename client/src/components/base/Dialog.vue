<script setup lang="ts">
import { ref, watch, useId, onMounted } from 'vue';
import Button from './Button.vue';
const props = withDefaults(defineProps<{ open: boolean; title: string; confirmText?: string }>(), { confirmText: 'Bevestigen' });
const emit = defineEmits<{ cancel: []; confirm: [] }>();
const dialog = ref<HTMLDialogElement>();
const titleId = useId();
function sync() { if (props.open && !dialog.value?.open) dialog.value?.showModal(); else if (!props.open) dialog.value?.close(); }
onMounted(sync);
watch(() => props.open, sync);
</script>
<template>
  <dialog ref="dialog" :aria-labelledby="titleId" @cancel.prevent="emit('cancel')">
    <div class="stack"><h2 :id="titleId">{{ title }}</h2><div><slot /></div>
      <div class="row"><Button autofocus @click="emit('cancel')">Annuleren</Button><Button danger @click="emit('confirm')">{{ confirmText }}</Button></div>
    </div>
  </dialog>
</template>
