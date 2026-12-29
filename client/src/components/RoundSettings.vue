<script setup lang="ts">
import { themes, colorValue } from '../themes';
import MediaInput from './MediaInput.vue';
import Button from './base/Button.vue';
import PenaltyFields from './PenaltyFields.vue';
const props = defineProps<{ round: any; defaults: any; rules: string[]; timerAllowed: boolean; baseTheme: any }>();

const colors = [['backgroundColor', 'Achtergrondkleur'], ['panelColor', 'Vlakkleur'], ['textColor', 'Tekstkleur'], ['accentColor', 'Accentkleur 1'], ['accentColor2', 'Accentkleur 2']];
const preset = (value: any) => ({ backgroundColor: value.backgroundColor, panelColor: value.panelColor, textColor: value.textColor, accentColor: value.accentColor, accentColor2: value.accentColor2 });
const presets: Record<string, any> = {
  Licht: preset(themes.licht),
  Donker: preset(themes.donker),
  Oranje: { backgroundColor: 'var(--brand)', panelColor: 'var(--light-panel)', textColor: 'var(--ink)', accentColor: 'var(--ink)', accentColor2: 'var(--ink)' },
};
const isPreset = (name: string) => colors.every(([key]) => props.round.config.theme?.[key] === presets[name][key]);
const colorOf = (key: string) => colorValue(props.round.config.theme?.[key] || props.baseTheme?.[key] || (themes.licht as any)[key]);
function usePreset(name?: string) {
  const image = props.round.config.theme?.backgroundImage;
  const next = { ...(name ? presets[name] : {}), ...(image ? { backgroundImage: image } : {}) };
  if (Object.keys(next).length) props.round.config.theme = next; else delete props.round.config.theme;
}
function set(key: string, value: string) {
  const theme = { ...props.round.config.theme };
  if (value) theme[key] = value; else delete theme[key];
  if (Object.keys(theme).length) props.round.config.theme = theme; else delete props.round.config.theme;
}
// Een leeg veld betekent: volg de standaard van de quiz. Daarom verwijderen we de sleutel.
function setNumber(key: string, event: Event) {
  const value = (event.target as HTMLInputElement).value;
  if (value === '') delete props.round.config[key]; else props.round.config[key] = Number(value);
}
function setShuffle(event: Event) {
  if ((event.target as HTMLInputElement).checked) props.round.config.shuffle = true; else delete props.round.config.shuffle;
}
function setLoss(event: Event) {
  const value = (event.target as HTMLInputElement).value;
  if (value) props.round.config.lossPenalty = value; else delete props.round.config.lossPenalty;
}
function setPenalty(key: string, value: string) {
  const penalty = { ...props.round.config.penalty };
  if (value) penalty[key] = value; else delete penalty[key];
  if (Object.keys(penalty).length) props.round.config.penalty = penalty; else delete props.round.config.penalty;
}
</script>
<template>
  <div class="stack">
    <h2>Deze ronde</h2>
    <label>Rondenaam<input v-model="round.title" /></label>
    <label>Spelregels (één per regel)<textarea :value="(round.config.rules || rules).join('\n')" rows="3" @input="round.config.rules = ($event.target as HTMLTextAreaElement).value.split('\n').filter(Boolean)" /></label>
    <fieldset class="stack">
      <legend>Straf, zichtbaar op elke dia</legend>
      <PenaltyFields :penalty="round.config.penalty" :inherited="defaults.penalty" @set="setPenalty" />
    </fieldset>
    <label v-if="round.type === 'hitster'" class="row"><input type="checkbox" :checked="!!round.config.shuffle" @change="setShuffle" /> Nummers in willekeurige volgorde afspelen (shuffle)</label>
    <label v-if="round.type === 'hitster'">Aantal platen om te winnen (startkaarten tellen mee)<input type="number" :value="round.config.target" min="1" max="100" placeholder="Standaard 10" @input="setNumber('target', $event)" /></label>
    <label v-if="round.type === 'hitster'">Straf als de groep verliest<input :value="round.config.lossPenalty || ''" maxlength="120" placeholder="Leeg: de straf bij een fout antwoord" @input="setLoss" /></label>
    <div class="row">
      <label v-if="timerAllowed" class="grow">Timer voor deze ronde<input type="number" :value="round.config.timerSeconds" min="0" max="3600" :placeholder="'Standaard ' + (defaults.timerSeconds ?? 30)" @input="setNumber('timerSeconds', $event)" /></label>
      <label class="grow">Punten in deze ronde<input type="number" :value="round.config.points" min="0" :placeholder="'Standaard ' + (defaults.points ?? 10)" @input="setNumber('points', $event)" /></label>
    </div>
    <fieldset class="stack">
      <legend>Kleuren en achtergrond</legend>
      <div class="row">
        <Button :aria-pressed="!colors.some(([key]) => round.config.theme?.[key])" @click="usePreset()">Standaard</Button>
        <Button v-for="(_, name) in presets" :key="name" :aria-pressed="isPreset(String(name))" @click="usePreset(String(name))">{{ name }}</Button>
      </div>
      <details>
        <summary>Zelf kleuren kiezen</summary>
        <div class="swatches"><label v-for="[key, label] in colors" :key="key">{{ label }}<input type="color" :value="colorOf(key)" @input="set(key, ($event.target as HTMLInputElement).value)" /></label></div>
      </details>
      <details>
        <summary>Achtergrondafbeelding{{ round.config.theme?.backgroundImage ? ' (ingesteld)' : '' }}</summary>
        <MediaInput :model-value="round.config.theme?.backgroundImage || ''" @update:model-value="set('backgroundImage', $event)" />
      </details>
    </fieldset>
  </div>
</template>
