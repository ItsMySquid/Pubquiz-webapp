<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { api } from '../api';

const router = useRouter();
const route = useRoute();
const code = ref(''); const name = ref(''); const err = ref(''); const busy = ref(false);

onMounted(() => {
  if (route.query.code) code.value = String(route.query.code).toUpperCase();
});

async function join() {
  err.value = ''; busy.value = true;
  try {
    const r = await api.join(code.value.trim(), name.value.trim());
    localStorage.setItem('pq_session', JSON.stringify(r));
    sessionStorage.setItem('pq_joined', r.code);
    router.push(`/play/${r.code}`);
  } catch (e: any) { err.value = e.message; } finally { busy.value = false; }
}
</script>

<template>
  <div class="min-h-full flex items-center justify-center p-6 bg-[radial-gradient(ellipse_at_top,#1e2340,#0d0f1a)]">
    <div class="w-full max-w-sm text-center slideup">
      <h1 class="text-5xl font-black text-neon glow mb-1">PUBQUIZ</h1>
      <p class="text-white/60 mb-8">gameshow editie</p>
      <input v-model="code" placeholder="QUIZCODE" maxlength="6"
        class="w-full mb-3 px-4 py-3 rounded-xl bg-panel border border-white/10 text-center text-2xl tracking-[.4em] font-bold uppercase focus:border-neon outline-none" />
      <input v-model="name" placeholder="Je naam" maxlength="30"
        class="w-full mb-4 px-4 py-3 rounded-xl bg-panel border border-white/10 text-center text-lg focus:border-neon outline-none" />
      <button @click="join" :disabled="busy || !code || !name"
        class="w-full py-3 rounded-xl bg-neon text-ink font-black text-lg disabled:opacity-40 hover:brightness-110 transition">
        Doe mee!
      </button>
      <p v-if="err" class="mt-3 text-pink text-sm">{{ err }}</p>
      <router-link to="/admin" class="block mt-8 text-xs text-white/30 hover:text-white/60">quizmaster login →</router-link>
    </div>
  </div>
</template>
