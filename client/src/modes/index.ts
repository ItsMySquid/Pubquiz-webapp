import type { Component } from 'vue';
export type ClientMode = { id: string; form: Component; display: Component; phone: Component; host?: Component; noun?: Noun;
  // board: eigen speelveld met deze achtergrond. fit: inhoud krimpt mee. roundEnd: het speelveld blijft staan na de ronde.
  board?: string; fit?: boolean; roundEnd?: boolean; colors?: [string, string];
  // anonymous: de host ziet geen losse antwoorden. foldGuide: de uitleg in de bouwer staat dicht.
  anonymous?: boolean; foldGuide?: boolean;
  // ownReview: het eigen hostpaneel vervangt de standaard beoordeling en knoppen.
  ownReview?: boolean; immersive?: (state: any) => boolean; hostLabels?: { intro?: string; close?: string; reveal?: string } };
// Toont deze modus in deze fase zijn eigen speelveld?
export const onBoard = (state: any) => {
  const mode = modes[state?.round?.type];
  return !!mode?.board && !!state.question && (['question', 'reveal'].includes(state.phase) || !!mode.roundEnd && state.phase === 'round_end' && !!(state.hitster_won || state.hitster_lost));
};
// Hoe de app de onderdelen van een ronde noemt; standaard zijn het vragen.
export type Noun = { one: string; many: string; this: string };
const modules = import.meta.glob<{ default: ClientMode }>('./*/index.ts', { eager: true });
export const modes: Record<string, ClientMode> = Object.fromEntries(Object.values(modules).map(module => [module.default.id, module.default]));
export const nounOf = (type?: string): Noun => modes[type || '']?.noun || { one: 'vraag', many: 'vragen', this: 'deze vraag' };
export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const displayComponents = Object.fromEntries(Object.entries(modes).map(([id, mode]) => [id, mode.display]));
export const phoneComponents = Object.fromEntries(Object.entries(modes).map(([id, mode]) => [id, mode.phone]));
