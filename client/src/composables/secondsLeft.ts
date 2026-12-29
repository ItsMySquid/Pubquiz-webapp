import { computed, onUnmounted, ref, watch } from 'vue';
// Telt af vanaf de deadline van de server, los van de klok van het toestel. Opnieuw verbinden reset niets.
export function secondsLeft(state: () => any) {
  const elapsed = ref(0);
  let received = performance.now();
  watch(() => state()?.server_time, () => { received = performance.now(); elapsed.value = 0; }, { immediate: true });
  const timer = setInterval(() => { elapsed.value = performance.now() - received; }, 200);
  onUnmounted(() => clearInterval(timer));
  return computed(() => state()?.question_deadline ? Math.ceil(Math.max(0, state().question_deadline - state().server_time - elapsed.value) / 1000) : null);
}
