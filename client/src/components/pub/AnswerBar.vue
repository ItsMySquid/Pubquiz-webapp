<script setup lang="ts">
// Eén hoofdactie; na het vastzetten een kleine wachtstatus, na de onthulling het eigen resultaat.
defineProps<{ label: string; ready: boolean; submitted: boolean; locked: boolean; revealed: boolean; score?: number | null }>();
defineEmits<{ confirm: [] }>();
</script>

<template>
  <div class="pub-bar">
    <template v-if="revealed">
      <p class="pub-result" :class="!submitted ? '' : score == null ? '' : score > 0 ? 'good' : 'bad'" role="status">
        {{ !submitted ? 'Geen antwoord gegeven' : score == null ? 'Nog te beoordelen' : score > 0 ? 'Raak! +' + score + ' punten' : 'Helaas, geen punten' }}
      </p>
      <slot />
    </template>
    <p v-else-if="submitted" class="pub-wait" role="status">Antwoord ontvangen. Wacht op de onthulling.</p>
    <p v-else-if="locked" class="pub-wait" role="status">De antwoorden zijn gesloten.</p>
    <button v-else type="button" class="pub-action" :disabled="!ready" @click="$emit('confirm')">{{ label }}</button>
  </div>
</template>
