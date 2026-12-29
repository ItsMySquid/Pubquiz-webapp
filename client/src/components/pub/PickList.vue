<script setup lang="ts">
// Antwoordkaarten: tikken selecteert, vastzetten gebeurt met de knop eronder.
defineProps<{ items: { key: any; label: string; badge: string }[]; picked: any; disabled: boolean; revealed: boolean; correct?: any; kind?: 'list' | 'name' }>();
defineEmits<{ pick: [key: any] }>();
</script>

<template>
  <div :class="['pub-picks', kind || 'list']">
    <button v-for="item in items" :key="item.key" type="button" class="pub-pick" :class="{ right: revealed && item.key === correct, wrong: revealed && item.key === picked && item.key !== correct }"
      :disabled="disabled" :aria-pressed="picked === item.key" @click="$emit('pick', item.key)">
      <b :aria-hidden="kind === 'name' || undefined">{{ item.badge }}</b> <span>{{ item.label }}</span>
    </button>
  </div>
</template>
