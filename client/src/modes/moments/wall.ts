export type Moment = { title?: string; description?: string; persons?: string; image?: string; index: number };
// Lege kaarten overslaan; het nummer blijft het nummer waarop gestemd wordt.
export const moments = (payload: any): Moment[] => (payload?.nominees || []).map((n: any, index: number) => ({ ...n, index })).filter((n: Moment) => n.title?.trim() || n.image);
export const names = (persons?: string) => String(persons || '').split(/\s*(?:,|&|\ben\b)\s*/).map(n => n.trim()).filter(Boolean);
export const voteLabel = (n: number) => `${n} ${n === 1 ? 'stem' : 'stemmen'}`;
// Zo lang blijft de spanning staan, op het grote scherm en op de telefoon.
export const SUSPENSE = 2600;
export const SPOTLIGHT = 6000;
