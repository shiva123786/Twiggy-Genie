// Optional phone number, stored as +<country code><digits>. Checks format only, not ownership.
const RULES = { 91: /^[6-9]\d{9}$/, 1: /^[2-9]\d{9}$/, 44: /^\d{10}$/, 971: /^\d{9}$/, 65: /^[3689]\d{7}$/, 61: /^\d{9}$/ };
export function cleanPhone(value) {
  const v = String(value ?? '').replace(/[\s()-]/g, '');
  if (!v) return '';
  const code = Object.keys(RULES).find((c) => v.startsWith(`+${c}`));
  return code && RULES[code].test(v.slice(code.length + 1)) ? v : null;
}
