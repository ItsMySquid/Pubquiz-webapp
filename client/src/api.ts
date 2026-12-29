import { ref } from 'vue';
export const account = ref<any>(null);
export const brand = ref('');
export async function refreshAccount() { account.value = (await req('GET', '/api/account')).user; }
export { req as request };

const key = () => localStorage.getItem('pq_admin_key') || '';

async function req(method: string, url: string, body?: any, isForm = false) {
  const r = await fetch(url, {
    method,
    headers: { ...(isForm ? {} : { 'Content-Type': 'application/json' }), 'x-admin-key': key() },
    body: isForm ? body : body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || r.statusText);
  return data;
}

export const api = {
  join: (code: string, name: string) => req('POST', '/api/join', { code, name }),
  state: (code: string, token?: string) => fetch(`/api/state/${code}${token ? '?token=' + token : ''}`).then(r => r.json()),
  answer: (token: string, payload: any) => req('POST', '/api/answer', { token, payload }),
  admin: {
    quizzes: () => req('GET', '/api/admin/quizzes'),
    createQuiz: (title: string, settings?: any) => req('POST', '/api/admin/quizzes', { title, settings }),
    quiz: (id: number | string) => req('GET', `/api/admin/quiz/${id}`),
    updateQuiz: (id: number, data: any) => req('PUT', `/api/admin/quiz/${id}`, data),
    addRound: (quizId: number, type: string, title: string, config?: any) => req('POST', `/api/admin/quiz/${quizId}/rounds`, { type, title, config }),
    updateRound: (id: number, data: any) => req('PUT', `/api/admin/round/${id}`, data),
    deleteRound: (id: number) => req('DELETE', `/api/admin/round/${id}`),
    reorderRounds: (ids: number[]) => req('PUT', '/api/admin/rounds/reorder', { ids }),
    addQuestion: (roundId: number, payload: any, answer: any) => req('POST', `/api/admin/round/${roundId}/questions`, { payload, answer }),
    updateQuestion: (id: number, data: any) => req('PUT', `/api/admin/question/${id}`, data),
    deleteQuestion: (id: number) => req('DELETE', `/api/admin/question/${id}`),
    answers: (questionId: number) => req('GET', `/api/admin/question/${questionId}/answers`),
    setAnswerScore: (id: number, score: number) => req('PUT', `/api/admin/answer/${id}`, { score }),
    adjust: (quizId: number, player_id: number, points: number, reason: string) => req('POST', `/api/admin/quiz/${quizId}/adjust`, { player_id, points, reason }),
    removePlayer: (quizId: number, pid: number) => req('DELETE', `/api/admin/quiz/${quizId}/player/${pid}`),
    act: (id: number, action: string, data?: any) => req('POST', `/api/admin/quiz/${id}/${action}`, data),
    judge: (id: number, action: 'approve' | 'reject', rank?: number) => req('POST', `/api/admin/quiz/${id}/top10-judge`, { action, rank }),
    upload: async (file: File) => { const f = new FormData(); f.append('file', file); return req('POST', '/api/upload', f, true); },
    spotify: {
      get: () => req('GET', '/api/admin/spotify'),
      setClientId: (client_id: string) => req('POST', '/api/admin/spotify/config', { client_id }),
      setDevice: (device_id: string, name: string) => req('POST', '/api/admin/spotify/device', { device_id, name }),
      pause: () => req('POST', '/api/admin/spotify/pause'),
      disconnect: () => req('DELETE', '/api/admin/spotify'),
    },
  },
};
