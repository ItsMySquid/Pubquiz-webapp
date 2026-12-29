import { nextTick, onMounted, onUnmounted, ref, watch, type Ref } from 'vue';

const typing = () => !!document.activeElement?.matches('input, textarea, select');
// iOS schuift de pagina omhoog voor het toetsenbord en zet die niet altijd terug.
export function settle() {
  if (typing()) (document.activeElement as HTMLElement).blur();
  window.scrollTo(0, 0);
}

export function phoneScreen(look: () => unknown, moment: () => unknown[]): { root: Ref<HTMLElement | undefined> } {
  const root = ref<HTMLElement>();
  const page = () => [document.documentElement, document.body];
  // Alles achter het telefoonscherm krijgt dezelfde kleur, ook wat achter het toetsenbord vandaan komt.
  watch(look, async () => {
    await nextTick();
    if (!root.value) return;
    const color = getComputedStyle(root.value).backgroundColor;
    page().forEach(el => el.style.backgroundColor = color);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
  }, { immediate: true });
  // Verdwijnt het invulveld (tijd om, volgende vraag), dan ook terug naar boven.
  watch(moment, async () => { await nextTick(); if (!typing()) window.scrollTo(0, 0); });
  // Toetsenbord weggeklapt zonder naar een ander veld of knop te gaan.
  const left = (event: FocusEvent) => { if (!event.relatedTarget) setTimeout(() => { if (!typing()) window.scrollTo(0, 0); }, 120); };
  onMounted(() => document.addEventListener('focusout', left));
  onUnmounted(() => {
    document.removeEventListener('focusout', left);
    page().forEach(el => el.style.backgroundColor = '');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#161616');
  });
  return { root };
}
