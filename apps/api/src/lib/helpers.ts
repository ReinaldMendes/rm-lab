import { Prisma } from '@prisma/client';
import { AppError } from '../errors';
import type { TenantDb } from '../db';

export function paging(query: Record<string, unknown>) {
  const page = Math.max(1, Number(query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 20));
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

/** Número sequencial por laboratório (pedido, orçamento, amostra). Use dentro de transação. */
export async function nextNumber(tx: Prisma.TransactionClient, tenantId: string, key: string) {
  const c = await tx.counter.upsert({
    where: { tenantId_key: { tenantId, key } },
    create: { tenantId, key, value: 1 },
    update: { value: { increment: 1 } },
  });
  return c.value;
}

/** Garante que paciente/solicitante/convênio pertencem ao laboratório do usuário. */
export async function assertRefs(
  db: TenantDb,
  refs: { patientId: string; requesterId?: string; healthInsuranceId?: string },
) {
  const patient = await db.patient.findUnique({ where: { id: refs.patientId } });
  if (!patient || !patient.active) throw new AppError(422, 'Paciente inválido ou inativo');
  if (refs.requesterId) {
    const r = await db.requester.findUnique({ where: { id: refs.requesterId } });
    if (!r || !r.active) throw new AppError(422, 'Solicitante inválido ou inativo');
  }
  if (refs.healthInsuranceId) {
    const h = await db.healthInsurance.findUnique({ where: { id: refs.healthInsuranceId } });
    if (!h || !h.active) throw new AppError(422, 'Convênio inválido ou inativo');
  }
}

/** Resolve preços (particular = preço base; convênio = tabela do convênio). */
export async function previewItems(db: TenantDb, examIds: string[], healthInsuranceId?: string) {
  const unique = [...new Set(examIds)];
  if (unique.length === 0) return { items: [], subtotal: new Prisma.Decimal(0) };
  const exams = await db.exam.findMany({
    where: { id: { in: unique }, active: true },
    select: { id: true, code: true, name: true, basePrice: true },
    orderBy: { name: 'asc' },
  });
  if (exams.length !== unique.length) throw new AppError(422, 'Exame inválido ou inativo na seleção');

  const prices = new Map<string, Prisma.Decimal>();
  if (healthInsuranceId) {
    const ins = await db.healthInsurance.findUnique({ where: { id: healthInsuranceId } });
    if (!ins || !ins.active) throw new AppError(422, 'Convênio inválido ou inativo');
    const rows = await db.insurancePrice.findMany({ where: { healthInsuranceId, examId: { in: unique } } });
    rows.forEach((r) => prices.set(r.examId, r.price));
    const missing = exams.filter((e) => !prices.has(e.id));
    if (missing.length) throw new AppError(422, `Sem preço no convênio: ${missing.map((m) => m.name).join(', ')}`);
  }
  const items = exams.map((e) => ({
    examId: e.id,
    code: e.code,
    name: e.name,
    price: healthInsuranceId ? (prices.get(e.id) as Prisma.Decimal) : e.basePrice,
  }));
  const subtotal = items.reduce((s, i) => s.plus(i.price), new Prisma.Decimal(0));
  return { items, subtotal };
}

export function applyDiscount(subtotal: Prisma.Decimal, discount: number) {
  const d = new Prisma.Decimal(discount);
  if (d.gt(subtotal)) throw new AppError(422, 'Desconto maior que o subtotal');
  return subtotal.minus(d);
}

export const maskCpf = (cpf?: string | null) =>
  cpf && cpf.length === 11 ? `***.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-**` : null;
