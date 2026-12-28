<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '../api';

const router = useRouter();
const keyOk = ref(!!localStorage.getItem('pq_admin_key'));
const key = ref(''); const quizzes = ref<any[]>([]); const title = ref(''); const err = ref('');

onMounted(() => { if (keyOk.value) load(); });
function saveKey() { localStorage.setItem('pq_admin_key', key.value); keyOk.value = true; load(); }
function logout() { localStorage.removeItem('pq_admin_key'); keyOk.value = false; quizzes.value = []; }
async function load() { try { quizzes.value = await api.admin.quizzes(); } catch (e: any) { err.value = e.message; keyOk.value = false; } }
async function del(q: any) {
  if (!window.confirm(`Quiz "${q.title}" definitief verwijderen?`)) return;
  await fetch(`/api/admin/quiz/${q.id}`, { method: 'DELETE', headers: { 'x-admin-key': localStorage.getItem('pq_admin_key') || '' } });
  load();
}
async function create() {
  if (!title.value.trim()) return;
  const q = await api.admin.createQuiz(title.value.trim());
  router.push(`/admin/quiz/${q.id}`);
}
</script>

<template>
  <div class="min-h-full p-6 bg-[radial-gradient(ellipse_at_top,#1e2340,#0d0f1a)]">
    <div class="max-w-2xl mx-auto">
      <h1 class="text-4xl font-black text-neon mb-6">Quizmaster</h1>

      <div v-if="!keyOk" class="p-6 rounded-2xl bg-panel border border-white/10">
        <p class="mb-3 text-white/70">Voer de beheerderssleutel in (server `ADMIN_KEY`, standaard <code class="text-cyan">pubquiz-admin</code>):</p>
        <div class="flex gap-2">
          <input v-model="key" type="password" placeholder="admin key" @keyup.enter="saveKey"
            class="flex-1 px-4 py-2 rounded-xl bg-panel2 border border-white/10 outline-none focus:border-neon" />
          <button @click="saveKey" class="px-5 rounded-xl bg-neon text-ink font-bold">Login</button>
        </div>
        <p v-if="err" class="text-pink text-sm mt-2">{{ err }}</p>
      </div>

      <template v-else>
        <div class="flex gap-2 mb-6">
          <input v-model="title" placeholder="Nieuwe quiz naam…" @keyup.enter="create"
            class="flex-1 px-4 py-3 rounded-xl bg-panel border border-white/10 outline-none focus:border-neon" />
          <button @click="create" class="px-6 rounded-xl bg-neon text-ink font-black">+ Quiz</button>
        </div>
        <div class="space-y-2">
          <div v-for="q in quizzes" :key="q.id" @click="router.push(`/admin/quiz/${q.id}`)"
            class="p-4 rounded-xl bg-panel border border-white/10 flex justify-between items-center cursor-pointer hover:border-neon/50 transition">
            <div><p class="font-bold text-lg">{{ q.title }}</p><p class="text-white/40 text-sm">{{ q.created_at }}</p></div>
            <div class="flex items-center gap-2">
              <span class="px-3 py-1 rounded-full text-sm" :class="q.status === 'finished' ? 'bg-white/10 text-white/50' : 'bg-cyan/20 text-cyan'">{{ q.code }}</span>
              <button @click.stop="del(q)" class="w-8 h-8 rounded-lg bg-pink/15 text-pink font-bold" title="Quiz verwijderen">🗑</button>
            </div>
          </div>
          <p v-if="!quizzes.length" class="text-white/40 text-center py-8">Nog geen quizzen</p>
        </div>
        <button @click="logout" class="mt-8 text-xs text-white/30">uitloggen</button>
      </template>
    </div>
  </div>
</template>
