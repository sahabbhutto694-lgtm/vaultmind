// 2-way local PII anonymizer: masks sensitive values into stable tokens
// before a prompt leaves the device, restores them in the streamed reply.

export interface PiiResult {
  masked: string;
  mapping: Map<string, string>; // token -> original
  count: number;
}

const PATTERNS: { label: string; regex: RegExp; validate?: (v: string) => boolean }[] = [
  { label: 'EMAIL', regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g },
  // IBAN: 2 letters + 2 digits + up to 30 alphanumerics, spaces allowed
  { label: 'IBAN', regex: /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,3})?\b/g },
  // Credit cards (13-19 digits, spaces/dashes allowed), Luhn-checked
  {
    label: 'CARD',
    regex: /\b(?:\d[ -]?){13,19}\b/g,
    validate: (v) => {
      const digits = v.replace(/\D/g, '');
      if (digits.length < 13 || digits.length > 19) return false;
      let sum = 0;
      let alt = false;
      for (let i = digits.length - 1; i >= 0; i--) {
        let d = digits.charCodeAt(i) - 48;
        if (alt) {
          d *= 2;
          if (d > 9) d -= 9;
        }
        sum += d;
        alt = !alt;
      }
      return sum % 10 === 0;
    },
  },
  // International / European phone numbers
  { label: 'PHONE', regex: /(?:\+\d{1,3}[ .-]?)?(?:\(?\d{2,5}\)?[ .-]?){2,4}\d{2,4}\b/g },
];

export function maskPii(input: string, customTerms: string[] = []): PiiResult {
  const mapping = new Map<string, string>();
  const byValue = new Map<string, string>();
  const counters = new Map<string, number>();
  let count = 0;

  const tokenFor = (label: string, value: string): string => {
    const existing = byValue.get(label + '|' + value);
    if (existing) return existing;
    const n = (counters.get(label) ?? 0) + 1;
    counters.set(label, n);
    const token = `[${label}_${n}]`;
    byValue.set(label + '|' + value, token);
    mapping.set(token, value);
    count++;
    return token;
  };

  let out = input;

  // Custom terms first (client names etc.), longest first
  const terms = [...customTerms].map((t) => t.trim()).filter((t) => t.length >= 2)
    .sort((a, b) => b.length - a.length);
  for (const term of terms) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(escaped, 'gi'), (m) => tokenFor('CLIENT', m));
  }

  for (const { label, regex, validate } of PATTERNS) {
    out = out.replace(regex, (m) => {
      if (label === 'PHONE' && m.replace(/\D/g, '').length < 7) return m;
      if (validate && !validate(m)) return m;
      return tokenFor(label, m);
    });
  }

  return { masked: out, mapping, count };
}

export function restorePii(text: string, mapping: Map<string, string>): string {
  let out = text;
  for (const [token, original] of mapping) {
    out = out.split(token).join(original);
  }
  return out;
}
