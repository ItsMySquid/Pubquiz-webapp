<script setup lang="ts">
// Volgt het ontwerpvoorbeeld "Strafrondje-welkomstscherm": vaste maten en plekken, twee rijen, binnenlopen vanaf de deur.
import { computed, onUnmounted, ref, watch } from 'vue';
import { safeMedia } from '../themes';
const props = withDefaults(defineProps<{ state: any; qr?: string; joinUrl?: string }>(), { qr: '', joinUrl: '' });

// Breedte/hoogte en aantal mensen van de tekeningen in public/pub.
const TEAMS = [{ ratio: 316 / 370, count: 2 }, { ratio: 316 / 370, count: 2 }, { ratio: 462 / 370, count: 3 }, { ratio: 462 / 370, count: 3 }, { ratio: 608 / 370, count: 4 }, { ratio: 608 / 370, count: 4 }];
const ROW_SPACE = 8;
const players = computed<any[]>(() => props.state.players || []);
const solo = computed(() => props.state.team_mode === 'individueel');
const unitsOf = (count: number) => count * .78 + .22;
const seat = (player: any) => Math.max(1, Number(player.id) || 1) - 1;
// Passen niet alle teams in de twee rijen met hun eigen groepje, dan komen ze als duo binnen (tot acht teams zichtbaar).
const crowded = computed(() => players.value.reduce((sum, player) => sum + unitsOf(TEAMS[seat(player) % TEAMS.length].count), 0) > ROW_SPACE * 1.6);
// Vast figuur per speler-id, zodat niemand van uiterlijk wisselt als er iemand bij komt.
const figure = (player: any) => {
  const index = seat(player) % (solo.value ? 8 : crowded.value ? 2 : TEAMS.length);
  const nr = String(index + 1).padStart(2, '0');
  return solo.value ? { src: `/pub/persoon-${nr}.svg`, ratio: 200 / 360, weight: 1 } : { src: `/pub/team-${nr}.svg`, ratio: TEAMS[index].ratio, weight: unitsOf(TEAMS[index].count) };
};

// De nieuwste gasten staan vooraan; is die rij vol, dan schuiven oudere naar achteren en daarna naar de bar.
const guests = computed(() => {
  const rows: any[][] = [[], []];
  let row = 1, used = 0;
  for (let i = players.value.length - 1; i >= 0; i--) {
    const player = players.value[i], art = figure(player);
    if (used + art.weight > ROW_SPACE) { row--; used = 0; }
    if (row < 0) break;
    rows[row].unshift({ player, ...art });
    used += art.weight;
  }
  return rows.flatMap((list, index) => {
    let offset = 0;
    return list.map(guest => {
      const height = (index ? .295 : .235) * 720;
      const style = { left: (9 + (offset + guest.weight / 2) * 7.5) + '%', top: (index ? 91 : 78) + '%', width: height * guest.ratio + 'px', zIndex: 10 + index * 20 + Math.floor(offset) };
      offset += guest.weight;
      return { ...guest, style, back: index === 0 };
    });
  });
});

const amount = computed(() => `${players.value.length} ${solo.value ? (players.value.length === 1 ? 'speler' : 'spelers') : (players.value.length === 1 ? 'team' : 'teams')}`);
const note = computed(() => {
  const waiting = players.value.length - guests.value.length;
  if (waiting > 0) return `En nog ${waiting} aan de bar.`;
  if (!players.value.length) return 'De beste tafel is nog vrij.';
  return players.value.length < 8 ? 'Er kan nog een rondje bij.' : 'Dit wordt een mooie avond.';
});

const toast = ref('');
let timer: ReturnType<typeof setTimeout>;
watch(() => players.value.map(p => p.id), (now, before) => {
  const added = players.value.filter(p => !before.includes(p.id));
  if (!added.length) return;
  clearTimeout(timer);
  toast.value = `${added[added.length - 1].name} ${solo.value ? 'schuift aan.' : 'is binnen.'}`;
  timer = setTimeout(() => { toast.value = ''; }, 2100);
});
onUnmounted(() => clearTimeout(timer));
</script>

<template>
  <div class="pub">
    <header class="pub-brand">
      <img v-if="safeMedia(state.theme?.logo)" :src="state.theme.logo" alt="Quizlogo" /><img v-else src="/mark.png" alt="" />
      <div><h1>{{ state.title }}</h1><p>VRIENDEN. VRAGEN. VERKEERDE ANTWOORDEN.</p></div>
    </header>
    <p class="pub-open"><i aria-hidden="true"></i>DE DEUR STAAT OPEN</p>
    <ul class="player-grid" aria-label="Binnengekomen">
      <li v-for="guest in guests" :key="guest.player.id" class="guest" :class="{ back: guest.back }" :style="guest.style">
        <img :src="guest.src" alt="" />
        <span>{{ guest.player.name }}</span>
      </li>
    </ul>
    <aside class="pub-join">
      <p class="pub-eyebrow">JOUW RONDE BEGINT HIER</p>
      <h2>Pak je telefoon.<br />Schuif aan.</h2>
      <img v-if="qr" :src="qr" alt="Scan om mee te doen" class="lobby-qr" />
      <p class="pub-hint">Scan de code en kies je naam.<br />Of ga naar {{ joinUrl.replace(/^https?:\/\//, '') }}</p>
      <div class="pub-pin"><span>SPEELCODE</span><p class="lobby-code">{{ state.code }}</p></div>
      <p class="pub-tagline">Wie het weet, blijft gespaard.</p>
    </aside>
    <p v-if="toast" class="pub-toast" role="status">{{ toast }}</p>
    <footer class="pub-floor"><strong>{{ amount }}</strong><i aria-hidden="true"></i><span>{{ note }}</span></footer>
  </div>
</template>

<style scoped>
.pub { position: absolute; inset: 0; overflow: hidden; color: #fff0d6; font-family: 'Segoe UI', Arial, sans-serif; background: url('/pub/achtergrond.webp') center / 100% 100% #1a1b13; }
.pub::before { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, #100e0cd9 0%, #100e0c3a 18%, transparent 35%, transparent 73%, #140d08a6 100%); }
.pub > * { position: absolute; margin: 0; }
.pub-brand { top: 34px; left: 55px; max-width: 800px; display: flex; align-items: center; gap: 14px; text-shadow: 0 3px 20px #0008; }
.pub-brand img { height: 56px; max-width: 140px; object-fit: contain; }
.pub-brand h1 { margin: 0; font-family: var(--font-display); font-style: italic; font-size: 46px; line-height: 1.05; color: #fff0d6; overflow-wrap: anywhere; }
.pub-brand p { margin: 6px 0 0; font-size: 11px; font-weight: 700; letter-spacing: .18em; color: #eadac0; }
.pub-open { top: 42px; right: 49px; display: flex; align-items: center; gap: 7px; font-size: 11px; font-weight: 800; letter-spacing: .12em; color: #dbcbb0; }
.pub-open i { width: 7px; height: 7px; border-radius: 50%; background: #d9bd73; box-shadow: 0 0 12px #ffc76888; }
.player-grid { inset: 0; list-style: none; padding: 0; pointer-events: none; }
.guest { position: absolute; transform: translate(-50%, -100%); }
.guest img { display: block; width: 100%; filter: drop-shadow(0 8px 6px #29180b44); transform-origin: 50% 96%; }
.guest span { position: absolute; top: 95%; left: 50%; transform: translateX(-50%); max-width: 125%; padding: 3px 9px; border: 1px solid #dcc18f55; border-radius: 5px; background: #2c271ff2; font-size: 14px; line-height: 1.3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; box-shadow: 0 4px 12px #0003; }
/* De voorste rij zou de naambordjes achterin bedekken; daar staan ze boven de hoofden. */
.guest.back span { top: auto; bottom: 97%; }
.pub-join { right: 46px; top: 137px; width: 275px; z-index: 60; padding: 20px 21px 17px; border: 1px solid #c7a77344; border-radius: 13px; background: linear-gradient(145deg, #27251dea, #1c1e18f2); box-shadow: 0 18px 55px #0005; }
.pub-join > * { margin: 0; }
.pub-eyebrow { font-size: 10px; font-weight: 800; letter-spacing: .16em; color: #dfb977; }
.pub-join h2 { margin: 8px 0 14px; font-size: 25px; line-height: 1.08; letter-spacing: -.02em; color: #fff0d6; }
.lobby-qr { display: block; width: 100%; aspect-ratio: 1; border-radius: 8px; background: #fff9ed; }
.pub-hint { margin: 11px 0 !important; font-size: 12px; line-height: 1.5; color: #e3d3b6; overflow-wrap: anywhere; }
.pub-pin { padding-top: 10px; border-top: 1px solid #bca47a33; }
.pub-pin span { font-size: 10px; font-weight: 700; letter-spacing: .18em; color: #c5bca9; }
.lobby-code { margin: 2px 0 0; font-size: 34px; line-height: 1.1; font-weight: 800; letter-spacing: .13em; color: #ff8755; white-space: nowrap; }
.pub-tagline { margin-top: 10px !important; font-size: 10px; font-style: italic; color: #a89c83; }
.pub-toast { left: 37%; top: 23%; transform: translateX(-50%); z-index: 90; padding: 9px 14px; border: 1px solid #e0b36e88; border-radius: 8px; background: #292016ec; box-shadow: 0 8px 35px #0004; font-size: 16px; white-space: nowrap; color: #ffe5ba; }
.pub-floor { left: 58px; bottom: 16px; z-index: 50; display: flex; align-items: center; gap: 13px; padding: 7px 11px; border: 1px solid #e8c38b24; border-radius: 7px; background: #1e1b14e0; font-size: 13px; }
.pub-floor strong { font-size: 14px; color: #ffe9bf; }
.pub-floor i { width: 1px; height: 13px; background: #a9987655; }
.pub-floor span { color: #d5c6a9; }
@media (prefers-reduced-motion: no-preference) {
  .pub .guest { transition: left .5s ease, top .5s ease, width .5s ease !important; }
  .pub .guest img { animation: walk-in 1.15s cubic-bezier(.15, .7, .25, 1) both !important; }
  .pub .guest span { animation: label-in .3s ease .9s both !important; }
}
@keyframes walk-in {
  0% { opacity: 0; transform: translate(-430%, -40%) scale(.7); }
  25% { opacity: 1; }
  55% { transform: translate(-40%, -3%) scale(.95); }
  75% { transform: translate(-12%, -2%) rotate(-2deg); }
  90% { transform: translate(1%, -1%) rotate(1deg); }
  100% { opacity: 1; transform: none; }
}
@keyframes label-in { from { opacity: 0; translate: 0 5px; } to { opacity: 1; translate: 0 0; } }
</style>
