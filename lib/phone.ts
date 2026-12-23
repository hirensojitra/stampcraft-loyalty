/** Normalises Indian mobile input ("+91 98765 43210", "09876543210") to 10 digits, or null. */
export function normalizeIndianPhone(input: string): string | null {
  let digits = input.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

export function formatPhone(phone: string): string {
  if (phone.length !== 10) return phone;
  return `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`;
}

export function waLink(phone: string, text?: string): string {
  const base = `https://wa.me/91${phone}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

/** "98•••••210": enough for a winner to recognise their number, not enough to call it. */
export function maskPhone(phone: string): string {
  const d = phone.replace(/\D/g, "").slice(-10);
  return d.length < 6 ? "••••" : `${d.slice(0, 2)}•••••${d.slice(-3)}`;
}
