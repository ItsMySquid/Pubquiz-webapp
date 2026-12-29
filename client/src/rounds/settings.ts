export const PENALTY_ICONS = ['✅', '🎉', '🍺', '🍻', '🥃', '🍹', '❌', '💀', '😅', '🤢'];
export const DEFAULT_ICONS = { allCorrectIcon: '✅', wrongIcon: '🍻' };

// Zelfde regel als op de server (publicState): per veld wint de ronde van de standaard van de quiz.
export function roundPenalty(settings: any = {}, config: any = {}) {
  const pick = (key: string) => config.penalty?.[key] || settings.penalty?.[key] || (DEFAULT_ICONS as any)[key] || '';
  const wrong = pick('wrong'), allCorrect = pick('allCorrect');
  return wrong || allCorrect ? { wrong, allCorrect, wrongIcon: pick('wrongIcon'), allCorrectIcon: pick('allCorrectIcon') } : null;
}
