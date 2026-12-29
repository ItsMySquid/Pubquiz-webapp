<script setup lang="ts">
import { safeMedia } from '../../themes';
import { names, type Moment } from './wall';
defineProps<{ moment: Moment }>();
</script>

<template>
  <span class="snap">
    <span class="snap-photo">
      <img v-if="safeMedia(moment.image)" :src="moment.image" alt="" />
      <span v-else class="snap-blank" aria-hidden="true"><b>{{ (moment.title || '?').trim().charAt(0).toUpperCase() }}</b></span>
    </span>
    <strong class="snap-title">{{ moment.title }}</strong>
    <span v-if="moment.description" class="snap-text">{{ moment.description }}</span>
    <span v-if="names(moment.persons).length" class="snap-tags"><i v-for="name in names(moment.persons)" :key="name">{{ name }}</i></span>
    <slot />
  </span>
</template>
