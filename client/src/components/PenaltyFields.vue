<script setup lang="ts">
import { PENALTY_ICONS, DEFAULT_ICONS } from '../rounds/settings';
const props = defineProps<{ penalty?: any; inherited?: any; prefix?: string }>();
const emit = defineEmits<{ set: [key: string, value: string] }>();
const fields = [
  { key: 'allCorrect', icon: 'allCorrectIcon', label: 'als iedereen het goed heeft', example: 'bijv. host neemt een shotje', tone: 'good' },
  { key: 'wrong', icon: 'wrongIcon', label: 'bij een fout antwoord', example: 'bijv. 3 slokken', tone: 'bad' },
];
const text = (label: string) => props.prefix ? `${props.prefix} ${label}` : label[0].toUpperCase() + label.slice(1);
const chosen = (key: string) => props.penalty?.[key] || props.inherited?.[key] || (DEFAULT_ICONS as any)[key];
</script>
<template>
  <div v-for="field in fields" :key="field.key" :class="['penalty-field', field.tone]">
    <label>{{ text(field.label) }}<input :value="penalty?.[field.key] || ''" maxlength="200" :placeholder="inherited?.[field.key] || field.example" @input="emit('set', field.key, ($event.target as HTMLInputElement).value)" /></label>
    <div class="icons" role="group" :aria-label="'Emoji ' + field.label">
      <button v-for="icon in PENALTY_ICONS" :key="icon" type="button" :aria-pressed="chosen(field.icon) === icon" @click="emit('set', field.icon, icon)">{{ icon }}</button>
    </div>
  </div>
</template>
