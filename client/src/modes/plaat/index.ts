import form from './Form.vue';
import display from './Display.vue';
import phone from './Phone.vue';
import host from './Host.vue';
export default { id: 'plaat', form, display, phone, host, board: '/bg-plaat.svg', ownReview: true, hostLabels: { close: 'Inzendingen sluiten', reveal: 'Foto onthullen' }, colors: ['#17110e', '#2e211a'], noun: { one: 'foto', many: 'foto’s', this: 'deze foto' } };
