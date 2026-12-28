import { io } from 'socket.io-client';
import { ref } from 'vue';
import type { State } from './types';

export const state = ref<State | null>(null);
export const connected = ref(false);
let sock: ReturnType<typeof io> | null = null;
let lastJoin: { code: string; token?: string } | null = null;
let pollTimer: any = null;

export function connect(code: string, token?: string) {
  lastJoin = { code, token };
  if (!sock) {
    sock = io({ transports: ['websocket', 'polling'] });
    sock.on('connect', () => { connected.value = true; if (lastJoin) sock!.emit('join', lastJoin); });
    sock.on('disconnect', () => { connected.value = false; });
    sock.on('state', (s: State) => { state.value = s; });
    // polling fallback (e.g. ws geblokkeerd)
    pollTimer = setInterval(async () => {
      if (connected.value || !lastJoin) return;
      try {
        const r = await fetch(`/api/state/${lastJoin.code}${lastJoin.token ? '?token=' + lastJoin.token : ''}`);
        if (r.ok) state.value = await r.json();
      } catch { /* offline */ }
    }, 4000);
  }
  sock.emit('join', { code, token });
}

export function leave() {
  if (pollTimer) clearInterval(pollTimer);
  sock?.disconnect(); sock = null; state.value = null; connected.value = false;
}
