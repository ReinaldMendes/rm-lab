import { reasonSchema, resultsSchema } from '@rmlab/shared';
import { Router } from 'express';
import { audit } from '../audit';
import { prisma, type TenantDb } from '../db';
import { AppError, ah } from '../errors';
import { requireRole } from '../middleware';
import { maskCpf } from '../lib/helpers';
import { ageInYears, describeRange, evaluateFlag, pickRange } from '../lib/reference';

export const labRouter = Router();

const itemInclude = {
  order: { include: { patient: true, requester: true } },
  exam: { include: { material: true, analytes: { orderBy: { position: 'asc' as const }, include: { ranges: true } } } },
  results: true,
  sample: true,
};

async function loadItem(db: TenantDb, id: string) {
  const item = await db.orderItem.findUnique({ where: { id }, include: itemInclude });
  if (!item) throw new AppError(404, 'Item não encontrado');
  return item;
}

/** Fila de bancada: itens coletados/aguardando liberação. */
labRouter.get(
  '/worklist',
  requireRole('ADMIN', 'ANALISTA'),
  ah(async (req, res) => {
    const status = req.query.status === 'RESULTED' ? 'RESULTED' : req.query.status === 'COLLECTED' ? 'COLLECTED' : undefined;
    const items = await req.db!.orderItem.findMany({
      where: { status: status ?? { in: ['COLLECTED', 'RESULTED'] }, order: { status: { not: 'CANCELLED' } } },
      include: {
        order: { select: { number: true, createdAt: true, patient: { select: { name: true } } } },
        exam: { select: { code: true, name: true } },
        sample: { select: { barcode: true } },
      },
      orderBy: { order: { createdAt: 'asc' } },
      take: 200,
    });
    res.json({ data: items });
  }),
);

/** Tela de digitação: analitos, referências conforme sexo/idade e resultados atuais. */
labRouter.get(
  '/items/:id',
  requireRole('ADMIN', 'ANALISTA', 'ATENDENTE'),
  ah(async (req, res) => {
    const item = await loadItem(req.db!, req.params.id);
    const patient = item.order.patient;
    const age = ageInYears(patient.birthDate);
    const byAnalyte = new Map(item.results.map((r) => [r.analyteId, r]));
    const analytes = item.exam.analytes.map((a) => {
      const range = pickRange(a.ranges, patient.sex, age);
      const r = byAnalyte.get(a.id);
      return {
        id: a.id,
        name: a.name,
        unit: a.unit,
        valueType: a.valueType,
        reference: describeRange(range, a.unit),
        value: r?.value ?? '',
        flag: r?.flag ?? null,
      };
    });
    await audit(req, 'READ', 'OrderItem', item.id);
    res.json({
      id: item.id,
      status: item.status,
      exam: { code: item.exam.code, name: item.exam.name, material: item.exam.material?.name ?? null },
      order: { id: item.orderId, number: item.order.number },
      patient: { name: patient.name, sex: patient.sex, birthDate: patient.birthDate, age },
      sample: item.sample?.barcode ?? null,
      analytes,
    });
  }),
);

labRouter.put(
  '/items/:id/results',
  requireRole('ADMIN', 'ANALISTA'),
  ah(async (req, res) => {
    const d = resultsSchema.parse(req.body);
    const tenantId = req.auth!.tenantId!;
    const item = await loadItem(req.db!, req.params.id);
    if (item.status !== 'COLLECTED' && item.status !== 'RESULTED') {
      throw new AppError(409, 'Este item não está em fase de digitação de resultados');
    }
    const analytes = new Map(item.exam.analytes.map((a) => [a.id, a]));
    const age = ageInYears(item.order.patient.birthDate);
    const rows = d.results.map((r) => {
      const a = analytes.get(r.analyteId);
      if (!a) throw new AppError(422, 'Analito não pertence a este exame');
      const range = pickRange(a.ranges, item.order.patient.sex, age);
      const { flag, numeric } = evaluateFlag(a.valueType, r.value, range, a.name);
      return { analyteId: a.id, value: r.value, numericValue: numeric, flag };
    });

    await prisma.$transaction(async (tx) => {
      for (const r of rows) {
        await tx.result.upsert({
          where: { orderItemId_analyteId: { orderItemId: item.id, analyteId: r.analyteId } },
          create: { tenantId, orderItemId: item.id, ...r, enteredById: req.auth!.userId },
          update: { value: r.value, numericValue: r.numericValue, flag: r.flag, enteredById: req.auth!.userId, enteredAt: new Date() },
        });
      }
      await tx.orderItem.update({ where: { id: item.id }, data: { status: 'RESULTED' } });
      await tx.order.updateMany({ where: { id: item.orderId, tenantId, status: 'COLLECTED' }, data: { status: 'IN_PROGRESS' } });
      await audit(req, 'RESULT_ENTRY', 'OrderItem', item.id, { analytes: rows.length }, tx);
    });
    res.status(204).end();
  }),
);

/** Liberação do laudo: exige registro profissional e gera versão imutável. */
labRouter.post(
  '/items/:id/release',
  requireRole('ADMIN', 'ANALISTA'),
  ah(async (req, res) => {
    const tenantId = req.auth!.tenantId!;
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.auth!.userId } });
    if (!user.councilType || !user.councilNumber) {
      throw new AppError(403, 'Para liberar laudos, o usuário precisa ter o registro profissional (conselho e número) cadastrado');
    }
    const item = await loadItem(req.db!, req.params.id);
    if (item.status !== 'RESULTED') throw new AppError(409, 'O item precisa estar com resultados digitados e ainda não liberado');
    if (item.results.length < item.exam.analytes.length) {
      throw new AppError(422, 'Faltam resultados de alguns analitos');
    }

    const patient = item.order.patient;
    const age = ageInYears(patient.birthDate);
    const byAnalyte = new Map(item.results.map((r) => [r.analyteId, r]));
    const content = {
      patient: { name: patient.name, cpf: maskCpf(patient.cpf), birthDate: patient.birthDate, sex: patient.sex, age },
      requester: item.order.requester
        ? {
            name: item.order.requester.name,
            council: `${item.order.requester.councilType} ${item.order.requester.councilNumber}/${item.order.requester.councilState}`,
          }
        : null,
      order: { number: item.order.number },
      exam: { code: item.exam.code, name: item.exam.name, material: item.exam.material?.name ?? null },
      sample: item.sample ? { barcode: item.sample.barcode, collectedAt: item.sample.collectedAt } : null,
      results: item.exam.analytes.map((a) => {
        const r = byAnalyte.get(a.id)!;
        return {
          analyte: a.name,
          unit: a.unit,
          value: r.value,
          flag: r.flag,
          reference: describeRange(pickRange(a.ranges, patient.sex, age), a.unit),
        };
      }),
      releasedBy: {
        name: user.name,
        council: `${user.councilType} ${user.councilNumber}${user.councilState ? '/' + user.councilState : ''}`,
      },
    };

    const report = await prisma.$transaction(async (tx) => {
      const last = await tx.report.findFirst({ where: { tenantId, orderItemId: item.id }, orderBy: { version: 'desc' } });
      const created = await tx.report.create({
        // JSON.parse/stringify: o snapshot vira JSON puro (datas em ISO) e é aceito como Json do Prisma
        data: { tenantId, orderItemId: item.id, version: (last?.version ?? 0) + 1, content: JSON.parse(JSON.stringify(content)), releasedById: user.id },
      });
      await tx.orderItem.update({ where: { id: item.id }, data: { status: 'RELEASED', releasedAt: new Date(), releasedById: user.id } });
      const open = await tx.orderItem.count({
        where: { tenantId, orderId: item.orderId, status: { notIn: ['RELEASED', 'CANCELLED'] } },
      });
      if (open === 0) await tx.order.update({ where: { id: item.orderId }, data: { status: 'COMPLETED' } });
      await audit(req, 'RELEASE', 'OrderItem', item.id, { version: created.version }, tx);
      return created;
    });
    res.status(201).json({ reportId: report.id, version: report.version });
  }),
);

/** Reabre um item liberado para retificação (o laudo anterior é preservado). */
labRouter.post(
  '/items/:id/reopen',
  requireRole('ADMIN', 'ANALISTA'),
  ah(async (req, res) => {
    const { reason } = reasonSchema.parse(req.body);
    const tenantId = req.auth!.tenantId!;
    const item = await loadItem(req.db!, req.params.id);
    if (item.status !== 'RELEASED') throw new AppError(409, 'Apenas itens liberados podem ser reabertos');
    await prisma.$transaction(async (tx) => {
      await tx.orderItem.update({ where: { id: item.id }, data: { status: 'RESULTED', releasedAt: null, releasedById: null } });
      await tx.order.updateMany({ where: { id: item.orderId, tenantId, status: 'COMPLETED' }, data: { status: 'IN_PROGRESS' } });
      await audit(req, 'REOPEN', 'OrderItem', item.id, { reason }, tx);
    });
    res.status(204).end();
  }),
);

/** Último laudo liberado do item. */
labRouter.get(
  '/items/:id/report',
  requireRole('ADMIN', 'ANALISTA', 'ATENDENTE'),
  ah(async (req, res) => {
    const item = await req.db!.orderItem.findUnique({ where: { id: req.params.id } });
    if (!item) throw new AppError(404, 'Item não encontrado');
    const report = await req.db!.report.findFirst({ where: { orderItemId: item.id }, orderBy: { version: 'desc' } });
    if (!report) throw new AppError(404, 'Laudo ainda não liberado');
    const versions = await req.db!.report.count({ where: { orderItemId: item.id } });
    await audit(req, 'READ_REPORT', 'Report', report.id, { version: report.version });
    res.json({ id: report.id, version: report.version, versions, releasedAt: report.releasedAt, content: report.content, status: item.status });
  }),
);
