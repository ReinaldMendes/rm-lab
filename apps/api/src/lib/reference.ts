import type { Prisma, ResultFlag, Sex, ValueType } from '@prisma/client';
import { AppError } from '../errors';

export type RangeLike = {
  sex: Sex | null;
  ageMinYears: number | null;
  ageMaxYears: number | null;
  min: Prisma.Decimal | null;
  max: Prisma.Decimal | null;
  text: string | null;
};

export function ageInYears(birth: Date | null, at = new Date()): number | null {
  if (!birth) return null;
  let age = at.getUTCFullYear() - birth.getUTCFullYear();
  const m = at.getUTCMonth() - birth.getUTCMonth();
  if (m < 0 || (m === 0 && at.getUTCDate() < birth.getUTCDate())) age--;
  return age;
}

const specificity = (r: RangeLike) =>
  (r.sex ? 2 : 0) + (r.ageMinYears != null ? 1 : 0) + (r.ageMaxYears != null ? 1 : 0);

/** Escolhe a faixa de referência mais específica para sexo/idade do paciente. */
export function pickRange(ranges: RangeLike[], sex: Sex | null, age: number | null): RangeLike | null {
  const ok = ranges.filter(
    (r) =>
      (!r.sex || r.sex === sex) &&
      (r.ageMinYears == null || (age != null && age >= r.ageMinYears)) &&
      (r.ageMaxYears == null || (age != null && age <= r.ageMaxYears)),
  );
  ok.sort((a, b) => specificity(b) - specificity(a));
  return ok[0] ?? null;
}

const fmt = (d: Prisma.Decimal) => String(Number(d.toString()));

export function describeRange(r: RangeLike | null, unit?: string | null): string {
  if (!r) return '';
  const u = unit ? ` ${unit}` : '';
  if (r.text) return r.text;
  if (r.min != null && r.max != null) return `${fmt(r.min)} a ${fmt(r.max)}${u}`;
  if (r.max != null) return `até ${fmt(r.max)}${u}`;
  if (r.min != null) return `acima de ${fmt(r.min)}${u}`;
  return '';
}

export function evaluateFlag(
  valueType: ValueType,
  raw: string,
  range: RangeLike | null,
  analyteName: string,
): { flag: ResultFlag; numeric: number | null } {
  if (valueType === 'TEXT') return { flag: 'NA', numeric: null };
  const numeric = Number(raw.trim().replace(',', '.'));
  if (!Number.isFinite(numeric)) throw new AppError(422, `Valor numérico inválido para "${analyteName}"`);
  if (!range || (range.min == null && range.max == null)) return { flag: 'NA', numeric };
  if (range.min != null && numeric < Number(range.min.toString())) return { flag: 'LOW', numeric };
  if (range.max != null && numeric > Number(range.max.toString())) return { flag: 'HIGH', numeric };
  return { flag: 'NORMAL', numeric };
}
