<script setup lang="ts">
defineProps<{ card: any; size?: 'sm' | 'md' }>();
</script>

<template>
  <div :class="['shrink-0 rounded-lg overflow-hidden bg-panel2 border border-white/15 shadow-lg flex flex-col',
    size === 'sm' ? 'w-20' : 'w-28']">
    <div :class="['bg-gradient-to-br from-pink/40 to-cyan/30 flex items-center justify-center', size === 'sm' ? 'h-20' : 'h-28']">
      <img v-if="card.image" :src="card.image" class="w-full h-full object-cover" />
      <span v-else class="text-2xl">🎵</span>
    </div>
    <div class="p-1.5 text-center">
      <p :class="['font-black text-neon leading-none', size === 'sm' ? 'text-lg' : 'text-2xl']">{{ card.year }}</p>
      <p :class="['truncate', size === 'sm' ? 'text-[9px]' : 'text-[11px]']">{{ card.title }}</p>
      <p :class="['truncate text-white/50', size === 'sm' ? 'text-[8px]' : 'text-[10px]']">{{ card.artist }}</p>
    </div>
  </div>
</template>
