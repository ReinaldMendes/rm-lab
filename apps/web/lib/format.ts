export const brl = (v: unknown) =>
  Number(v ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const dateBR = (v?: string | Date | null) => (v ? new Date(v).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '—');
export const dateTimeBR = (v?: string | Date | null) => (v ? new Date(v).toLocaleString('pt-BR') : '—');

export const cpfMask = (v?: string | null) =>
  v && v.length === 11 ? `${v.slice(0, 3)}.${v.slice(3, 6)}.${v.slice(6, 9)}-${v.slice(9)}` : v ?? '—';

export function statusTone(s: string): string {
  if (['COMPLETED', 'RELEASED', 'CONVERTED'].includes(s)) return 'ok';
  if (['CANCELLED'].includes(s)) return 'danger';
  if (['AWAITING_COLLECTION', 'PENDING', 'OPEN', 'RESULTED'].includes(s)) return 'warn';
  return '';
}
