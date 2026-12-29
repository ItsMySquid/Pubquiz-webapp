# Een spelmodus toevoegen

De server ontdekt mappen in `server/modes/` automatisch; de client ontdekt `client/src/modes/*/index.ts`. Een nieuwe modus vereist geen wijziging aan routes, navigatie of componentlijsten. Herstart de server na het toevoegen.

Elke servermodus exporteert `id`, `name`, `description`, `status`, `rules`, `timerAllowed`, `validate(question)` en `score(context)`. Status is één regel in de modus: `beschikbaar`, `test` (alleen makers) of `verborgen` (niemand kan hem toevoegen). De server controleert dit zowel bij toevoegen als bij het starten van een sessie. Onvolledige ontwerpen mogen opgeslagen worden; starten vereist geldige vragen.

## Klein volledig voorbeeld: een open vraag van één punt

Dit is een voorbeeld voor een toekomstige modus, niet een zevende meegeleverde modus.

`server/modes/voorbeeld/index.js`:

```js
export default {
  id: 'voorbeeld',
  name: 'Voorbeeld',
  description: 'Een open vraag met één punt.',
  status: 'test',
  rules: ['Typ het juiste antwoord.'],
  timerAllowed: true,
  validate({ payload, answer }) {
    return payload.text?.trim() && answer.text?.trim()
      ? [] : ['Vul de vraag en het juiste antwoord in.'];
  },
  score({ question, answers, db }) {
    const normalize = value => String(value ?? '').trim().toLowerCase();
    const update = db.prepare('UPDATE answers SET score=? WHERE id=?');
    for (const answer of answers) {
      const correct = normalize(answer.payload.text) === normalize(question.answer.text);
      update.run(answer.score ?? Number(correct), answer.id);
    }
  },
};
```

`client/src/modes/voorbeeld/index.ts`:

```ts
import form from './Form.vue';
import display from './Display.vue';
import phone from './Phone.vue';
export default { id: 'voorbeeld', form, display, phone };
```

`client/src/modes/voorbeeld/Form.vue`:

```vue
<script setup lang="ts">
defineProps<{ modelValue: any }>();
</script>
<template>
  <label>Vraag<input v-model="modelValue.payload.text" /></label>
  <label>Juiste antwoord<input v-model="modelValue.answer.text" /></label>
</template>
```

`client/src/modes/voorbeeld/Display.vue`:

```vue
<script setup lang="ts">
defineProps<{ question: any; revealed: boolean }>();
</script>
<template>
  <h2>{{ question.payload.text }}</h2>
  <p v-if="revealed">Antwoord: {{ question.answer?.text }}</p>
</template>
```

`client/src/modes/voorbeeld/Phone.vue`:

```vue
<script setup lang="ts">
import { ref } from 'vue';
defineProps<{ question: any; locked: boolean; onSubmit: (value: any) => void }>();
const text = ref('');
</script>
<template>
  <form @submit.prevent="onSubmit({ text })">
    <label>{{ question.payload.text }}<input v-model="text" :disabled="locked" /></label>
    <button :disabled="locked || !text.trim()">Versturen</button>
  </form>
</template>
```

Het formulier bewerkt alleen het lokale ontwerp; de bouwer slaat automatisch op. `Display.vue` wordt ongewijzigd gebruikt door voorbeeld, host en groot scherm. De server stuurt `question.answer` uitsluitend na onthulling. Stop nooit juiste antwoorden in `payload` of in openbare extra toestand.

## Eigen verloop en toestand

Optionele serverhooks: `initializeRound(context)`, `initializeQuestion(context)`, `nextQuestionIndex(questions, after)`, `onOpen(context)`, `onClose(context)`, `answer(context)`, `state(context)` en `actions: { naam(context) }`. Acties zijn bereikbaar via `POST /api/admin/session/:id/mode/:action`, met dezelfde eigendomscontrole als alle andere hostacties. Een actie of `answer` geeft een leesbare foutstring terug, of niets bij succes.

De context bevat de momentopname (`quiz`, `round`, `question`), `db`, `setQ`, en waar van toepassing `player`, `payload` of `body`. Bewaar speltoestand in de sessie, nooit in een globale modulevariabele. `state` mag alleen openbare informatie teruggeven. Zie de Hitster-tijdlijn en Top 10-beurten als voorbeelden. Houd `score` herhaalbaar: onthullen mag niet dubbel punten toekennen.

## Verifiëren

Voeg tests toe aan `server/modes.test.mjs` en een browser-scenario voor formulier, groot scherm en telefoon. Run vanuit de hoofdmap `npm test` en `npm --prefix client run build`. Gebruik voor databasetests uitsluitend een tijdelijke `DATA_DIR`.
