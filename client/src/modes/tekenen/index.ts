import form from './Form.vue';
import display from './Display.vue';
import phone from './Phone.vue';
import host from './Host.vue';
export default { id: 'tekenen', form, display, phone, host, board: '/bg-tekenen.svg', ownReview: true, hostLabels: { close: 'Fase sluiten', reveal: 'Uitslag publiceren' }, colors: ['#1d130d', '#33241a'], noun: { one: 'tekening', many: 'tekeningen', this: 'deze tekening' } };
