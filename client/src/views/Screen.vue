<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useRoute } from 'vue-router';
import QRCode from 'qrcode';
import { connect, leave, state } from '../socket';
import { request } from '../api';
import SlideCanvas from '../components/SlideCanvas.vue';
const route = useRoute();
const qr = ref(''), joinUrl = ref(''), error = ref('');
const code = String(route.params.code).toUpperCase();
const current = computed(() => state.value as any);
onMounted(async () => {
  try {
    state.value = await request('GET', '/api/state/' + encodeURIComponent(code));
    connect(code);
    const config = await request('GET', '/api/config');
    let base = config.publicUrl || location.origin;
    if (!config.publicUrl && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) base = (await request('GET', '/api/host')).url;
    joinUrl.value = base.replace(/\/$/, '') + '/speel/' + encodeURIComponent(code);
    qr.value = await QRCode.toDataURL(joinUrl.value, { width: 400, margin: 2 });
  } catch (err: any) { error.value = err.message; }
});
onUnmounted(leave);
</script>
<template><main class="public-screen"><p v-if="error" role="alert">{{ error }}</p><SlideCanvas v-else :state="current" :qr="qr" :join-url="joinUrl" /></main></template>
