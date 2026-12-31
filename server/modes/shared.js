export const norm = value => String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9à-ÿ ]/gi, '').replace(/\s+/g, ' ');
// Precies hetzelfde antwoord, op hoofdletters en leestekens na. Alleen emoji's tellen niet.
export const exact = (guess, accepted) => !!norm(guess) && accepted.some(option => norm(option) === norm(guess));
export const text = value => typeof value === 'string' && !!value.trim();
export const required = (condition, message) => condition ? [] : [message];
