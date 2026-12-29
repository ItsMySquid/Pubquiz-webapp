<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { safeMedia } from '../../themes';

// hidden: nog te raden, dus geen cover en niets dat het nummer verraadt.
const props = defineProps<{ image?: string; hidden?: boolean; spinning?: boolean }>();
const broken = ref(false);
watch(() => props.image, () => { broken.value = false; });
const cover = computed(() => !props.hidden && !broken.value ? safeMedia(props.image) : '');
</script>

<template>
  <div class="vinyl" aria-hidden="true">
    <div :class="['vinyl-disc', { spinning }]">
      <div class="vinyl-label">
        <img v-if="cover" :src="cover" alt="" @error="broken = true" />
        <svg v-else viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="50" fill="#fc4a17" />
          <circle cx="50" cy="50" r="43" fill="none" stroke="#fff0d6" stroke-width="1.5" />
          <path id="vinyl-ring" d="M50 50m-34 0a34 34 0 1 1 68 0a34 34 0 1 1-68 0" fill="none" />
          <text font-size="9.5" font-weight="800" fill="#1b0d06" letter-spacing="1.5"><textPath href="#vinyl-ring">STRAFRONDJE • STRAFRONDJE •</textPath></text>
          <text x="50" y="66" text-anchor="middle" font-size="44" font-weight="800" fill="#fff0d6">{{ hidden ? '?' : '♪' }}</text>
        </svg>
      </div>
    </div>
    <span class="vinyl-shine"></span>
  </div>
</template>
