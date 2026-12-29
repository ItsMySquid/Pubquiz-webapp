import type { Component } from 'vue';
export type ClientMode = { id: string; form: Component; display: Component; phone: Component; host?: Component; board?: string };
const modules = import.meta.glob<{ default: ClientMode }>('./*/index.ts', { eager: true });
export const modes: Record<string, ClientMode> = Object.fromEntries(Object.values(modules).map(module => [module.default.id, module.default]));
export const displayComponents = Object.fromEntries(Object.entries(modes).map(([id, mode]) => [id, mode.display]));
export const phoneComponents = Object.fromEntries(Object.entries(modes).map(([id, mode]) => [id, mode.phone]));
