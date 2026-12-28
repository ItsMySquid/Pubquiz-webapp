<script setup lang="ts">
import QuestionForm from '../../components/QuestionForm.vue';
const props = defineProps<{ modelValue: any }>();
const emit = defineEmits<{ delete: [] }>();
const apply = (value: any) => Object.assign(props.modelValue, JSON.parse(JSON.stringify(value)));
</script>
<template><QuestionForm type="moments" :model-value="modelValue" @save="apply" @change="apply" @delete="emit('delete')" /></template>
