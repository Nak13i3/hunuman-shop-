export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const bad = (msg) => new ApiError(400, msg);

/** Trimmed string within [min, max] characters. */
export function str(value, name, { min = 1, max = 200, optional = false } = {}) {
  if (value === undefined || value === null || value === '') {
    if (optional) return '';
    throw bad(`${name} is required`);
  }
  if (typeof value !== 'string') throw bad(`${name} must be text`);
  const v = value.trim();
  if (v.length < min) throw bad(`${name} is required`);
  if (v.length > max) throw bad(`${name} is too long (max ${max})`);
  return v;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export function email(value) {
  const v = str(value, 'Email', { max: 120 }).toLowerCase();
  if (!EMAIL_RE.test(v)) throw bad('Email is not valid');
  return v;
}

/** Phone numbers: digits with optional + and separators, 8-15 digits. */
export function phone(value) {
  const v = str(value, 'Phone', { max: 30 });
  if (!/^[+\d][\d\s\-()]*$/.test(v)) throw bad('Phone is not valid');
  const digits = v.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 15) throw bad('Phone must have 8-15 digits');
  return v;
}

export const phoneDigits = (v) => String(v || '').replace(/\D/g, '');

export function password(value) {
  if (typeof value !== 'string' || value.length < 8) throw bad('Password must be at least 8 characters');
  if (value.length > 100) throw bad('Password is too long');
  return value;
}

export function int(value, name, { min = 0, max = 1_000_000_000 } = {}) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (!Number.isInteger(n) || n < min || n > max) throw bad(`${name} must be a whole number between ${min} and ${max}`);
  return n;
}

export function id(value, name = 'id') {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 2_147_483_647) throw new ApiError(404, `${name} not found`);
  return n;
}

export function color(value) {
  if (typeof value !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(value)) throw bad('Color must look like #1a2b3c');
  return value.toLowerCase();
}

export function oneOf(value, name, list) {
  if (!list.includes(value)) throw bad(`${name} must be one of: ${list.join(', ')}`);
  return value;
}
