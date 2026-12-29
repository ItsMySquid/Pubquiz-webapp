<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { request, account } from '../api';
import Button from '../components/base/Button.vue';
import Field from '../components/base/Field.vue';
import Message from '../components/base/Message.vue';
const route = useRoute(), router = useRouter();
const code = ref(String(route.query.code || '').toUpperCase()), name = ref(''), error = ref(''), busy = ref(false), individual = ref(false);
watch(code, async value => {
  if (value.trim().length < 5) return;
  try { individual.value = (await request('GET', '/api/state/' + encodeURIComponent(value.trim()))).team_mode === 'individueel'; } catch { individual.value = false; }
}, { immediate: true });
async function join() {
  busy.value = true; error.value = '';
  try {
    const player = await request('POST', '/api/join', { code: code.value.trim(), name: name.value.trim() });
    localStorage.setItem('pq_player_' + player.code, JSON.stringify(player));
    localStorage.setItem('pq_session', JSON.stringify(player));
    await router.push('/speel/' + player.code);
  } catch (err: any) { error.value = err.message; }
  finally { busy.value = false; }
}

const questions = [
  { text: 'Welke planeet draait het snelst om zijn as?', options: ['Mars', 'Jupiter', 'Venus', 'Aarde'], answer: 1, fact: 'Een dag op Jupiter duurt ongeveer 10 uur.' },
  { text: 'Hoeveel harten heeft een octopus?', options: ['Eén', 'Twee', 'Drie', 'Vier'], answer: 2, fact: 'Twee pompen door de kieuwen, één door de rest van het lijf.' },
  { text: 'Welk land heeft de meeste tijdzones, overzeese gebieden meegeteld?', options: ['Rusland', 'Verenigde Staten', 'Frankrijk', 'China'], answer: 2, fact: 'Frankrijk telt er twaalf.' },
];
const current = ref(0), picked = ref<number | null>(null);
const question = computed(() => questions[current.value]);
function nextQuestion() { current.value = (current.value + 1) % questions.length; picked.value = null; }

const modes = ref<any[]>([]);
onMounted(async () => { try { modes.value = (await request('GET', '/api/modes')).filter((m: any) => m.status !== 'uit'); } catch { modes.value = []; } });
const makeLink = computed(() => account.value ? '/quizzen' : '/registreren');
</script>
<template>
  <main>
    <section class="hero">
      <div class="stack">
        <h1>Een quiz waar ze het nog weken over hebben</h1>
        <p class="lead">Stel je eigen rondes samen, zet de vragen op het grote scherm en laat ieder team antwoorden op één telefoon.</p>
        <div class="row"><RouterLink class="button primary big" :to="makeLink">{{ account ? 'Naar mijn quizzen' : 'Maak je quiz' }}</RouterLink></div>
        <div class="join-box">
          <h2>Meedoen</h2>
          <form class="join" @submit.prevent="join"><Field v-model="code" label="Speelcode" required maxlength="6" autocomplete="off" autocapitalize="characters" /><Field v-model="name" :label="individual ? 'Je naam' : 'Teamnaam'" required maxlength="80" autocomplete="off" /><Button primary type="submit" :disabled="busy || !code.trim() || !name.trim()">Meedoen</Button></form>
          <small>Geen account nodig. De code staat op het grote scherm.</small>
          <Message v-if="error" error>{{ error }}</Message>
        </div>
      </div>
      <div class="stacked">
        <div class="demo" aria-label="Probeer een vraag">
          <h2>{{ question.text }}</h2>
          <Button v-for="(option, index) in question.options" :key="current + option" :class="{ right: picked !== null && index === question.answer, wrong: picked === index && index !== question.answer }" :disabled="picked !== null" @click="picked = index">{{ 'ABCD'[index] }}. {{ option }}</Button>
          <p class="verdict" aria-live="polite">{{ picked === null ? 'Kies een antwoord.' : (picked === question.answer ? 'Goed! ' : 'Net niet. ') + question.fact }}</p>
          <Button v-if="picked !== null" class="next" @click="nextQuestion">Volgende vraag</Button>
        </div>
      </div>
    </section>

    <section class="band">
      <div class="band-inner">
        <h2>Zo loopt een avond</h2>
        <ol class="steps">
          <li><h3>Bouw je quiz</h3><p>Voeg rondes en vragen toe en zie meteen hoe ze er op het grote scherm uitzien.</p></li>
          <li><h3>Deel de code</h3><p>Teams scannen de QR-code of typen de speelcode. Niemand hoeft iets te installeren.</p></li>
          <li><h3>Speel en onthul</h3><p>Jij bepaalt het tempo. Antwoorden, punten en tussenstanden rollen vanzelf binnen.</p></li>
        </ol>
      </div>
    </section>

    <section v-if="modes.length" class="section">
      <h2>Rondes die je kunt maken</h2>
      <ul class="rounds"><li v-for="mode in modes" :key="mode.id"><div><h3>{{ mode.name }}</h3><p class="muted">{{ mode.description }}</p></div><span class="badge" :class="{ on: mode.canAdd }">{{ mode.canAdd ? 'Beschikbaar' : 'Volgt' }}</span></li></ul>
      <RouterLink to="/spelmodi">Bekijk de spelregels</RouterLink>
    </section>

    <section class="band">
      <div class="band-inner closing"><img src="/mark.png" alt="" /><h2>Wie trakteert er op het strafrondje?</h2><RouterLink class="button primary big" :to="makeLink">{{ account ? 'Naar mijn quizzen' : 'Begin je eerste quiz' }}</RouterLink></div>
    </section>
  </main>
</template>
