import { createApp } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import App from './App.vue';
import { refreshAccount, account } from './api';
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import './style.css';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: () => import('./views/Home.vue') },
    { path: '/inloggen', component: () => import('./views/Account.vue') },
    { path: '/registreren', component: () => import('./views/Account.vue') },
    { path: '/quizzen', component: () => import('./views/AdminHome.vue'), meta: { private: true } },
    { path: '/spelmodi', component: () => import('./views/Modes.vue') },
    { path: '/beheer', component: () => import('./views/Beheer.vue'), meta: { private: true, maker: true } },
    { path: '/quiz/:id', component: () => import('./views/Builder.vue'), meta: { private: true } },
    { path: '/host/:sessie', component: () => import('./views/Host.vue'), meta: { private: true } },
    { path: '/host/:sessie/telefoon', component: () => import('./views/HostPhone.vue'), meta: { private: true, fullscreen: true } },
    { path: '/scherm/:code', component: () => import('./views/Screen.vue'), meta: { fullscreen: true } },
    { path: '/speel/:code', component: () => import('./views/Player.vue'), meta: { fullscreen: true } },
    { path: '/admin', redirect: '/quizzen' },
    { path: '/admin/quiz/:id', redirect: to => '/quiz/' + to.params.id },
    { path: '/display/:code', redirect: to => '/scherm/' + to.params.code },
    { path: '/play/:code', redirect: to => '/speel/' + to.params.code },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
});
router.beforeEach(async to => {
  try { await refreshAccount(); } catch { account.value = null; }
  if (to.meta.private && !account.value) return { path: '/inloggen', query: { verder: to.fullPath } };
  if (to.meta.maker && account.value.role !== 'maker') return '/quizzen';
});
createApp(App).use(router).mount('#app');
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/service-worker.js').catch(() => {});
