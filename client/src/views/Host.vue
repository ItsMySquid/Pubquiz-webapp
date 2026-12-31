<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useRoute } from 'vue-router';
import { request, account } from '../api';
import { modes, nounOf } from '../modes';
import SlideCanvas from '../components/SlideCanvas.vue';
import Button from '../components/base/Button.vue';
import Card from '../components/base/Card.vue';
import Message from '../components/base/Message.vue';
import Dialog from '../components/base/Dialog.vue';
import QRCode from 'qrcode';
import SpotifyPanel from '../components/SpotifyPanel.vue';
const route = useRoute();
const id = String(route.params.sessie);
const host = ref<any>(null), busy = ref(false), error = ref(''), confirming = ref<any>(null);
const fix = ref<{ player: number | ''; points: number | '' }>({ player: '', points: '' });
let timer: ReturnType<typeof setInterval>, loading = false;
const phoneQr = ref(''), phoneUrl = ref('');
async function showPhone() {
  if (phoneQr.value) { phoneQr.value = ''; return; }
  try {
    const config = await request('GET', '/api/config');
    let base = config.publicUrl || location.origin;
    if (!config.publicUrl && ['localhost', '127.0.0.1'].includes(location.hostname)) base = (await request('GET', '/api/host')).url;
    phoneUrl.value = base.replace(/\/$/, '') + '/host/' + id + '/telefoon';
    phoneQr.value = await QRCode.toDataURL(phoneUrl.value, { width: 400, margin: 2 });
  } catch (err: any) { error.value = err.message; }
}
const waiting = computed(() => host.value?.players.filter((p: any) => p.id !== host.value.state.sketch?.drawer?.id && !host.value.answers.some((a: any) => a.player_id === p.id)) || []);
const label = computed(() => {
  const s = host.value?.state;
  if (!s) return 'Laden…';
  if (s.status === 'lobby') return 'Quiz starten';
  const words = modes[host.value.round?.type]?.hostLabels;
  if (s.phase === 'question') return s.question_open ? words?.close || 'Antwoorden sluiten' : words?.reveal || 'Antwoord onthullen';
  if (s.phase === 'reveal' && s.plaat && !s.plaat.published) return 'Uitslag publiceren';
  if (s.phase === 'finished') return 'Quiz afgelopen';
  if (s.phase === 'round_intro') return words?.intro || 'Eerste dia tonen';
  return 'Volgende stap';
});
const own = computed(() => !!modes[host.value?.round?.type]?.ownReview);
const euro = (value: unknown) => '€ ' + Number(value).toLocaleString('nl-NL');
// Een antwoord in gewone woorden, per spelmodus.
function describe(payload: any): string {
  const type = host.value.round?.type, q = host.value.question?.payload || {}, i = payload?.choice;
  if (type === 'general') return Number.isInteger(i) ? `${'ABCDEF'[i]}. ${q.options?.[i] ?? ''}` : payload?.text || '';
  if (type === 'funda') return Number.isInteger(i) ? euro(q.options?.[i]) : euro(payload?.amount);
  if (type === 'quotes') return payload?.sender || '';
  if (type === 'hitster') return Number.isInteger(payload?.position) ? `Plek ${payload.position + 1} op de tijdlijn` : '';
  return payload?.text || (payload?.guesses || []).join(', ');
}
const correct = computed(() => {
  const q = host.value?.question, type = host.value?.round?.type;
  if (!q || q.payload.kind === 'slide') return 'Geen antwoord nodig.';
  const a = q.answer;
  if (type === 'funda') return euro(q.payload.options ? q.payload.options[a.choice] : a.price);
  if (type === 'quotes') return a.sender;
  if (type === 'hitster') return `${a.year}: ${a.title}, ${a.artist}`;
  if (['mc', 'boolean'].includes(q.payload.kind)) return `${'ABCDEF'[a.choice]}. ${q.payload.options?.[a.choice]}`;
  return a.text || '';
});
// Vóór de onthulling rekent de server alles nog uit; een beoordeling zou dan overschreven worden.
const judging = computed(() => !!host.value && host.value.phase !== 'question');
const points = computed(() => host.value?.question?.payload?.points ?? (host.value?.round?.type === 'hitster' ? 1 : 10));
const ranking = computed(() => (host.value?.players || []).map((p: any) => ({ ...p, score: host.value.scores.find((s: any) => s.player_id === p.id)?.score || 0 })).sort((a: any, b: any) => b.score - a.score));
async function correction() {
  if (fix.value.player === '' || !Number.isFinite(fix.value.points)) return;
  await act('adjust', { player_id: fix.value.player, points: fix.value.points, reason: 'Handmatige correctie' });
  fix.value.points = '';
}
async function load() {
  if (loading) return;
  loading = true;
  try { host.value = await request('GET', '/api/admin/session/' + id); } catch (err: any) { error.value = err.message; }
  finally { loading = false; }
}
async function act(action: string, body: any = {}) {
  if (busy.value) return;
  busy.value = true; error.value = '';
  try { await request('POST', `/api/admin/session/${id}/${action}`, body); await load(); }
  catch (err: any) { error.value = err.message; }
  finally { busy.value = false; }
}
async function grade(answer: any, value: number) {
  try { await request('PUT', `/api/admin/answer/${answer.id}`, { score: value }); await load(); }
  catch (err: any) { error.value = err.message; }
}
async function confirm() {
  const item = confirming.value;
  confirming.value = null;
  if (item.kind === 'finish') await act('finish');
  else {
    try { await request('DELETE', `/api/admin/session/${id}/player/${item.id}`); await load(); }
    catch (err: any) { error.value = err.message; }
  }
}
function keydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement;
  if (event.code !== 'Space' || event.repeat || confirming.value || target.isContentEditable || target.closest('input,textarea,select,button,a')) return;
  event.preventDefault();
  if (host.value?.status !== 'finished') act(host.value?.status === 'lobby' ? 'start' : 'next');
}
onMounted(() => { load(); timer = setInterval(load, 1000); window.addEventListener('keydown', keydown); });
onUnmounted(() => { clearInterval(timer); window.removeEventListener('keydown', keydown); });
</script>
<template>
  <main class="page stack"><h1>Hostbediening</h1><Message v-if="error" error>{{ error }}</Message>
    <template v-if="host"><div class="row spread"><h2>{{ host.title }} · {{ host.code }}</h2><div class="row"><Button @click="showPhone">Bedien vanaf je telefoon</Button><RouterLink class="button" :to="'/scherm/' + host.code" target="_blank">Groot scherm openen</RouterLink><RouterLink class="button" :to="'/quiz/' + host.design_id">Quizontwerp</RouterLink></div></div>
      <Card v-if="phoneQr" class="host-qr"><img :src="phoneQr" alt="QR-code voor de hostbediening op je telefoon" /><div><p>Scan met je eigen telefoon en log in met je account. Laat deelnemers deze code niet zien: inloggen blijft nodig.</p><p><RouterLink :to="'/host/' + id + '/telefoon'">{{ phoneUrl }}</RouterLink></p></div></Card>
      <div class="row host-actions"><Button primary :disabled="busy || host.status === 'finished'" @click="act(host.status === 'lobby' ? 'start' : 'next')">{{ label }}</Button><template v-if="!own"><Button :disabled="busy || !host.question_open" @click="act('close')">Sluiten</Button><Button :disabled="busy || host.phase !== 'question'" @click="act('reveal')">Onthullen</Button></template><Button :disabled="busy || !host.question_open || !host.question_deadline" @click="act('extend')">+15 seconden</Button><Button :disabled="busy || host.status === 'finished'" @click="act('scoreboard')">Stand tonen</Button><Button danger class="host-end" :disabled="busy || host.status === 'finished'" @click="confirming = { kind: 'finish' }">Quiz beëindigen</Button><small>Spatiebalk: volgende stap</small></div>
      <SpotifyPanel v-if="account?.role === 'maker' && host.round?.type === 'hitster'" :session-id="id" :refresh="host.question?.id" />
      <div class="host-grid">
        <div class="stack">
          <div class="preview"><SlideCanvas :state="host.state" /></div>
          <component :is="modes[host.round?.type]?.host" v-if="modes[host.round?.type]?.host" :host="host" :act="act" :busy="busy" />
          <Card class="stack"><template v-if="!own && correct"><h2>Juiste antwoord <small>(alleen jij ziet dit)</small></h2><p class="host-solution">{{ correct }}</p></template><p><strong>Hierna:</strong> {{ host.next?.payload?.title || host.next?.payload?.text || host.next?.answer?.title || host.next?.title || 'Volgende ronde of eindstand' }}</p><p><strong>Wacht nog op:</strong> {{ waiting.map((p: any) => p.name).join(', ') || 'niemand, iedereen heeft geantwoord.' }}</p></Card>
        </div>
        <div class="stack">
          <Card v-if="!own && host.round?.type !== 'top10'" class="stack">
            <h2>{{ modes[host.round?.type]?.anonymous ? 'Stemmen' : 'Antwoorden' }} <small>{{ host.answers.length }} van {{ host.players.length }}</small></h2>
            <p v-if="modes[host.round?.type]?.anonymous">De stemming is anoniem.</p>
            <template v-else>
              <p v-if="!host.answers.length">Nog geen antwoorden bij {{ nounOf(host.round?.type).this }}.</p>
              <p v-else-if="!judging">Nakijken en aanpassen kan na het onthullen.</p>
              <ul class="host-answers">
                <li v-for="answer in host.answers" :key="answer.id">
                  <div><strong>{{ answer.player_name }}</strong><img v-if="answer.payload?.image" :src="answer.payload.image" alt="Tekening" /><span v-else>{{ describe(answer.payload) }}</span></div>
                  <template v-if="judging">
                    <span class="plate-status" :class="answer.score > 0 ? 'good' : 'bad'">{{ answer.score > 0 ? 'Goed +' + answer.score : 'Fout' }}</span>
                    <button type="button" class="judge good" :aria-pressed="answer.score > 0" :aria-label="'Goedkeuren: ' + answer.player_name" title="Goedkeuren" @click="grade(answer, points)">✓</button>
                    <button type="button" class="judge bad" :aria-pressed="!(answer.score > 0)" :aria-label="'Afkeuren: ' + answer.player_name" title="Afkeuren" @click="grade(answer, 0)">✗</button>
                  </template>
                </li>
              </ul>
            </template>
          </Card>
          <Card class="stack">
            <h2>Deelnemers <small>{{ host.players.length }}</small></h2>
            <ul class="host-players">
              <li v-for="player in ranking" :key="player.id"><span>{{ player.name }}</span><strong>{{ player.score }}</strong><button type="button" class="judge bad" :aria-label="'Verwijderen: ' + player.name" title="Verwijderen" @click="confirming = { kind: 'player', id: player.id, name: player.name }">×</button></li>
            </ul>
            <details><summary>Punten aanpassen</summary>
              <form class="stack" @submit.prevent="correction">
                <label>Deelnemer<select v-model="fix.player"><option value="" disabled>Kies een deelnemer</option><option v-for="player in host.players" :key="player.id" :value="player.id">{{ player.name }}</option></select></label>
                <label>Punten erbij of eraf<input v-model.number="fix.points" type="number" step="any" placeholder="bijv. 5 of -5" /></label>
                <Button type="submit" :disabled="busy || fix.player === '' || !Number.isFinite(fix.points)">Toepassen</Button>
              </form>
            </details>
          </Card>
        </div>
      </div>
      <SpotifyPanel v-if="account?.role === 'maker' && host.round?.type !== 'hitster'" />
    </template>
    <Dialog :open="!!confirming" :title="confirming?.kind === 'finish' ? 'Quiz beëindigen?' : 'Deelnemer verwijderen?'" @cancel="confirming = null" @confirm="confirm"><p>{{ confirming?.kind === 'finish' ? 'Antwoorden worden gesloten en de eindstand wordt voor iedereen zichtbaar.' : `Je verwijdert ${confirming?.name} en alle bijbehorende antwoorden en punten uit deze sessie.` }}</p></Dialog>
  </main>
</template>
