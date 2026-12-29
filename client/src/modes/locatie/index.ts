import form from './Form.vue';
import display from './Display.vue';
import phone from './Phone.vue';
import host from './Host.vue';
export default { id: 'locatie', form, display, phone, host, board: '/bg-locatie.svg', ownReview: true, hostLabels: { intro: 'Ronde starten', close: 'Inzendingen sluiten', reveal: 'Locatie en uitslag onthullen' }, colors: ['#1d130d', '#33241a'], noun: { one: 'locatie', many: 'locaties', this: 'deze locatie' } };
