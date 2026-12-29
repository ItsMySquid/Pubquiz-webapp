export const norm = value => String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9à-ÿ ]/gi, '').replace(/\s+/g, ' ');
export const text = value => typeof value === 'string' && !!value.trim();
export const required = (condition, message) => condition ? [] : [message];
