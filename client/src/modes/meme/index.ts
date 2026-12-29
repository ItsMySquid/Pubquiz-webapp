import form from './Form.vue';
import display from './Display.vue';
import phone from './Phone.vue';
import host from './Host.vue';
// Tijdens presenteren, bespreken en de uitslag krijgt de meme het hele scherm.
export default { id: 'meme', form, display, phone, host, board: '/bg-meme.svg', ownReview: true, immersive: (state: any) => ['present', 'overview', 'awarded'].includes(state?.meme?.stage), hostLabels: { close: 'Inzendingen sluiten', reveal: 'Presentatie verder' }, colors: ['#1d130d', '#33241a'], noun: { one: 'foto', many: 'foto’s', this: 'deze foto' } };
