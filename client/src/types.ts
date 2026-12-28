export interface Player { id: number; name: string }
export interface Score { player_id: number; name: string; score: number; rank: number }
export interface Question { id: number; idx: number; payload: any; answer?: any }
export interface RoundInfo { id: number; type: string; title: string; config: any }
export interface State {
  code: string; title: string; status: string; phase: string;
  round_idx: number; question_idx: number; question_open: boolean;
  round: RoundInfo | null; question: Question | null;
  question_count: number; round_count: number;
  players: Player[]; scores: Score[]; answer_count: number;
  me?: { id: number; name: string; timeline: any[] } | null;
  my_answer?: { payload: any; score: number | null } | null;
}
export interface AdminQuestion extends Question { answer: any }
export interface AdminRound extends RoundInfo { questions: AdminQuestion[] }
export interface AdminQuiz {
  id: number; code: string; title: string; status: string; phase: string;
  round_idx: number; question_idx: number; question_open: number;
  settings: any; rounds: AdminRound[]; players: Player[]; scores: Score[];
}
export const ROUND_TYPES = [
  { value: 'general', label: 'Algemene kennis' },
  { value: 'funda', label: 'Funda Taxatie' },
  { value: 'hitster', label: 'Hitster' },
  { value: 'quotes', label: 'Van wie is deze quote?' },
  { value: 'moments', label: 'Beste momenten' },
  { value: 'top10', label: 'Top 10' },
];
