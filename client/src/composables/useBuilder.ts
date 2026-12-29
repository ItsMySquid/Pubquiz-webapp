import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { onBeforeRouteLeave, useRouter } from 'vue-router';
import { request } from '../api';

export function useBuilder(id: string) {
  const router = useRouter();
  const quiz = ref<any>(null), catalog = ref<any[]>([]), issues = ref<any[]>([]), error = ref(''), status = ref('Laden…'), busy = ref(false);
  const roundId = ref<number | null>(null), questionId = ref<number | null>(null);
  const round = computed(() => quiz.value?.rounds.find((r: any) => r.id === roundId.value) || quiz.value?.rounds[0]);
  const question = computed(() => round.value?.questions.find((q: any) => q.id === questionId.value));
  const saved = new Map<string, string>();
  let timeout: ReturnType<typeof setTimeout>, saving: Promise<void> | null = null;
  function records() {
    if (!quiz.value) return [];
    const q = quiz.value;
    return [
      { url: `/api/admin/quiz/${q.id}`, body: { title: q.title, settings: q.settings, theme: q.theme } },
      ...q.rounds.flatMap((r: any) => [
        { url: `/api/admin/round/${r.id}`, body: { title: r.title, config: r.config } },
        ...r.questions.map((x: any) => ({ url: `/api/admin/question/${x.id}`, body: { payload: x.payload, answer: x.answer } })),
      ]),
    ];
  }
  const dirty = () => records().some(record => saved.get(record.url) !== JSON.stringify(record.body));
  async function load() {
    const data = await request('GET', '/api/admin/quiz/' + id);
    // Geïmporteerde quizzen missen soms standaardwaarden; toon wat er feitelijk geldt, zonder iets op te slaan.
    data.settings = { timerSeconds: 30, teamMode: 'teams', showScoreboard: true, scoreboardEvery: 2, ...data.settings };
    for (const question of data.rounds.flatMap((r: any) => r.questions)) question.payload.layout ||= 'text';
    quiz.value = data;
    saved.clear();
    for (const record of records()) saved.set(record.url, JSON.stringify(record.body));
    if (!data.rounds.some((r: any) => r.id === roundId.value)) roundId.value = data.rounds[0]?.id ?? null;
    if (!round.value?.questions.some((q: any) => q.id === questionId.value)) questionId.value = round.value?.questions[0]?.id ?? null;
    issues.value = await request('GET', `/api/admin/quiz/${id}/validation`);
    status.value = 'Opgeslagen';
  }
  async function flush() {
    if (!quiz.value) return;
    clearTimeout(timeout);
    if (saving) return saving;
    saving = (async () => {
      try {
        status.value = 'Opslaan…';
        while (dirty()) {
          for (const record of records()) {
            const value = JSON.stringify(record.body);
            if (saved.get(record.url) === value) continue;
            await request('PUT', record.url, JSON.parse(value));
            saved.set(record.url, value);
          }
        }
        issues.value = await request('GET', `/api/admin/quiz/${id}/validation`);
        status.value = 'Opgeslagen';
        error.value = '';
      } catch (err: any) { status.value = 'Opslaan mislukt'; error.value = err.message; throw err; }
      finally { saving = null; }
    })();
    return saving;
  }
  watch(quiz, () => {
    if (!dirty()) return;
    status.value = 'Niet opgeslagen';
    clearTimeout(timeout);
    timeout = setTimeout(() => { flush().catch(() => {}); }, 500);
  }, { deep: true });
  async function run(fn: () => Promise<void>) {
    if (busy.value) return;
    busy.value = true; error.value = '';
    try { await flush(); await fn(); } catch (err: any) { error.value = err.message; } finally { busy.value = false; }
  }
  const select = (r: any, q?: any) => { if (!r) return; roundId.value = r.id; questionId.value = q?.id ?? r.questions[0]?.id ?? null; };
  const addRound = (type: string) => run(async () => {
    const mode = catalog.value.find(m => m.id === type);
    const added = await request('POST', `/api/admin/quiz/${id}/rounds`, { type, title: mode?.name || type, config: {} });
    roundId.value = added.id; questionId.value = null; await load();
  });
  const addQuestion = (slide = false) => run(async () => {
    if (!round.value) return;
    const payload = slide ? { kind: 'slide', title: '', text: '', layout: 'text' } : round.value.type === 'general' ? { kind: 'mc', text: '', options: ['', ''], layout: 'text' } : { layout: 'text' };
    const added = await request('POST', `/api/admin/round/${round.value.id}/questions`, { payload, answer: {} });
    questionId.value = added.id; await load();
  });
  const duplicate = (kind: 'round' | 'question', itemId: number) => run(async () => {
    const added = await request('POST', `/api/admin/${kind}/${itemId}/duplicate`, {});
    if (kind === 'round') { roundId.value = added.id; questionId.value = null; } else questionId.value = added.id;
    await load();
  });
  const remove = (kind: 'round' | 'question', itemId: number) => run(async () => { await request('DELETE', `/api/admin/${kind}/${itemId}`); await load(); });
  const reorder = (kind: 'rounds' | 'questions', ids: number[]) => run(async () => { await request('PUT', `/api/admin/${kind}/reorder`, { ids }); await load(); });
  const start = () => run(async () => {
    issues.value = await request('GET', `/api/admin/quiz/${id}/validation`);
    if (issues.value.length) { error.value = 'Vul eerst de onvolledige vragen aan.'; return; }
    const session = await request('POST', `/api/admin/quiz/${id}/sessions`, {});
    await router.push('/host/' + session.id);
  });
  const beforeUnload = (event: BeforeUnloadEvent) => { if (dirty()) { event.preventDefault(); event.returnValue = ''; } };
  onBeforeRouteLeave(async () => { try { await flush(); return true; } catch { return false; } });
  onMounted(async () => {
    window.addEventListener('beforeunload', beforeUnload);
    try { catalog.value = await request('GET', '/api/modes'); await load(); } catch (err: any) { error.value = err.message; }
  });
  onUnmounted(() => { clearTimeout(timeout); window.removeEventListener('beforeunload', beforeUnload); });
  return { quiz, catalog, issues, error, status, busy, round, question, roundId, questionId, select, flush, addRound, addQuestion, duplicate, remove, reorder, start };
}
