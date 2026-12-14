import {
  budgetCreateSchema,
  orderCreateSchema,
  paymentSchema,
  pricingPreviewSchema,
  reasonSchema,
} from '@rmlab/shared';
import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { audit } from '../audit';
import { prisma } from '../db';
import { AppError, ah } from '../errors';
import { ALL_TENANT_ROLES, requireRole } from '../middleware';
import { applyDiscount, assertRefs, nextNumber, paging, previewItems } from '../lib/helpers';

/* ------------------------------------------------------------------ */
/* Pré-visualização de preços                                          */
/* ------------------------------------------------------------------ */
export const pricingRouter = Router();
pricingRouter.post(
  '/preview',
  requireRole('ADMIN', 'ATENDENTE', 'FINANCEIRO'),
  ah(async (req, res) => {
    const d = pricingPreviewSchema.parse(req.body);
    const { items, subtotal } = await previewItems(req.db!, d.examIds, d.healthInsuranceId);
    res.json({ items, subtotal });
  }),
);

/* ------------------------------------------------------------------ */
/* Orçamentos                                                          */
/* ------------------------------------------------------------------ */
export const budgetsRouter = Router();

budgetsRouter.get(
  '/',
  requireRole('ADMIN', 'ATENDENTE', 'FINANCEIRO'),
  ah(async (req, res) => {
    const { page, pageSize, skip, take } = paging(req.query);
    const where: any = {};
    if (req.query.status) where.status = String(req.query.status);
    const q = String(req.query.q ?? '').trim();
    if (q) where.patient = { name: { contains: q, mode: 'insensitive' } };
    const [data, total] = await Promise.all([
      req.db!.budget.findMany({
        where,
        include: { patient: { select: { id: true, name: true } }, _count: { select: { items: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      req.db!.budget.count({ where }),
    ]);
    res.json({ data, total, page, pageSize });
  }),
);

budgetsRouter.get(
  '/:id',
  requireRole('ADMIN', 'ATENDENTE', 'FINANCEIRO'),
  ah(async (req, res) => {
    const b = await req.db!.budget.findUnique({
      where: { id: req.params.id },
      include: { patient: true, requester: true, healthInsurance: true, items: { include: { exam: true } } },
    });
    if (!b) throw new AppError(404, 'Orçamento não encontrado');
    await audit(req, 'READ', 'Budget', b.id);
    res.json(b);
  }),
);

budgetsRouter.post(
  '/',
  requireRole('ADMIN', 'ATENDENTE'),
  ah(async (req, res) => {
    const d = budgetCreateSchema.parse(req.body);
    const tenantId = req.auth!.tenantId!;
    await assertRefs(req.db!, d);
    const { items, subtotal } = await previewItems(req.db!, d.examIds, d.healthInsuranceId);
    const total = applyDiscount(subtotal, d.discount);
    const budget = await prisma.$transaction(async (tx) => {
      const number = await nextNumber(tx, tenantId, 'budget');
      const created = await tx.budget.create({
        data: {
          tenantId,
          number,
          patientId: d.patientId,
          requesterId: d.requesterId,
          healthInsuranceId: d.healthInsuranceId,
          subtotal,
          discount: d.discount,
          total,
          notes: d.notes,
          validUntil: d.validUntil ? new Date(`${d.validUntil}T00:00:00.000Z`) : undefined,
          createdById: req.auth!.userId,
          items: { create: items.map((i) => ({ tenantId, examId: i.examId, price: i.price })) },
        },
        include: { items: true },
      });
      await audit(req, 'CREATE', 'Budget', created.id, undefined, tx);
      return created;
    });
    res.status(201).json(budget);
  }),
);

budgetsRouter.post(
  '/:id/approve',
  requireRole('ADMIN', 'ATENDENTE'),
  ah(async (req, res) => {
    const tenantId = req.auth!.tenantId!;
    const b = await req.db!.budget.findUnique({ where: { id: req.params.id }, include: { items: true } });
    if (!b) throw new AppError(404, 'Orçamento não encontrado');
    if (b.status !== 'OPEN') throw new AppError(409, 'Orçamento não está aberto');
    // revalida referências (cadastros podem ter sido desativados desde a criação)
    await assertRefs(req.db!, {
      patientId: b.patientId,
      requesterId: b.requesterId ?? undefined,
      healthInsuranceId: b.healthInsuranceId ?? undefined,
    });
    const order = await prisma.$transaction(async (tx) => {
      const number = await nextNumber(tx, tenantId, 'order');
      const created = await tx.order.create({
        data: {
          tenantId,
          number,
          patientId: b.patientId,
          requesterId: b.requesterId,
          healthInsuranceId: b.healthInsuranceId,
          subtotal: b.subtotal,
          discount: b.discount,
          total: b.total,
          notes: b.notes,
          budgetId: b.id,
          createdById: req.auth!.userId,
          items: { create: b.items.map((i) => ({ tenantId, examId: i.examId, price: i.price })) },
        },
      });
      await tx.budget.update({ where: { id: b.id }, data: { status: 'CONVERTED', orderId: created.id } });
      await audit(req, 'APPROVE', 'Budget', b.id, { orderId: created.id }, tx);
      return created;
    });
    res.status(201).json(order);
  }),
);

budgetsRouter.post(
  '/:id/cancel',
  requireRole('ADMIN', 'ATENDENTE'),
  ah(async (req, res) => {
    const { reason } = reasonSchema.parse(req.body);
    const b = await req.db!.budget.findUnique({ where: { id: req.params.id } });
    if (!b) throw new AppError(404, 'Orçamento não encontrado');
    if (b.status !== 'OPEN') throw new AppError(409, 'Orçamento não está aberto');
    const updated = await req.db!.budget.update({ where: { id: b.id }, data: { status: 'CANCELLED', cancelReason: reason } });
    await audit(req, 'CANCEL', 'Budget', b.id);
    res.json(updated);
  }),
);

/* ------------------------------------------------------------------ */
/* Pedidos                                                             */
/* ------------------------------------------------------------------ */
export const ordersRouter = Router();

ordersRouter.get(
  '/',
  requireRole(...ALL_TENANT_ROLES),
  ah(async (req, res) => {
    const { page, pageSize, skip, take } = paging(req.query);
    const where: any = {};
    if (req.query.status) where.status = String(req.query.status);
    const q = String(req.query.q ?? '').trim();
    if (q) {
      where.OR = [{ patient: { name: { contains: q, mode: 'insensitive' } } }];
      if (/^\d{1,9}$/.test(q)) where.OR.push({ number: Number(q) });
    }
    const [data, total] = await Promise.all([
      req.db!.order.findMany({
        where,
        include: { patient: { select: { id: true, name: true } }, _count: { select: { items: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      req.db!.order.count({ where }),
    ]);
    res.json({ data, total, page, pageSize });
  }),
);

ordersRouter.get(
  '/:id',
  requireRole(...ALL_TENANT_ROLES),
  ah(async (req, res) => {
    const order = await req.db!.order.findUnique({
      where: { id: req.params.id },
      include: {
        patient: true,
        requester: true,
        healthInsurance: true,
        items: { include: { exam: { include: { material: true } }, sample: true }, orderBy: { exam: { name: 'asc' } } },
        payments: { orderBy: { paidAt: 'asc' } },
        samples: { include: { material: true } },
      },
    });
    if (!order) throw new AppError(404, 'Pedido não encontrado');
    await audit(req, 'READ', 'Order', order.id);
    const paid = order.payments.reduce((s, p) => s.plus(p.amount), new Prisma.Decimal(0));
    res.json({ ...order, paidTotal: paid, balance: order.total.minus(paid) });
  }),
);

ordersRouter.post(
  '/',
  requireRole('ADMIN', 'ATENDENTE'),
  ah(async (req, res) => {
    const d = orderCreateSchema.parse(req.body);
    const tenantId = req.auth!.tenantId!;
    await assertRefs(req.db!, d);
    const { items, subtotal } = await previewItems(req.db!, d.examIds, d.healthInsuranceId);
    const total = applyDiscount(subtotal, d.discount);
    const order = await prisma.$transaction(async (tx) => {
      const number = await nextNumber(tx, tenantId, 'order');
      const created = await tx.order.create({
        data: {
          tenantId,
          number,
          patientId: d.patientId,
          requesterId: d.requesterId,
          healthInsuranceId: d.healthInsuranceId,
          subtotal,
          discount: d.discount,
          total,
          notes: d.notes,
          createdById: req.auth!.userId,
          items: { create: items.map((i) => ({ tenantId, examId: i.examId, price: i.price })) },
        },
        include: { items: true },
      });
      await audit(req, 'CREATE', 'Order', created.id, undefined, tx);
      return created;
    });
    res.status(201).json(order);
  }),
);

ordersRouter.post(
  '/:id/payments',
  requireRole('ADMIN', 'ATENDENTE', 'FINANCEIRO'),
  ah(async (req, res) => {
    const d = paymentSchema.parse(req.body);
    const tenantId = req.auth!.tenantId!;
    const order = await req.db!.order.findUnique({ where: { id: req.params.id }, include: { payments: true } });
    if (!order) throw new AppError(404, 'Pedido não encontrado');
    if (order.status === 'CANCELLED') throw new AppError(409, 'Pedido cancelado');
    const paid = order.payments.reduce((s, p) => s.plus(p.amount), new Prisma.Decimal(0));
    if (paid.plus(d.amount).gt(order.total)) throw new AppError(422, 'Pagamento excede o saldo do pedido');
    const payment = await prisma.$transaction(async (tx) => {
      const p = await tx.payment.create({
        data: { tenantId, orderId: order.id, method: d.method, amount: d.amount, receivedById: req.auth!.userId },
      });
      await audit(req, 'PAYMENT', 'Order', order.id, { paymentId: p.id }, tx);
      return p;
    });
    res.status(201).json(payment);
  }),
);

/** Coleta: gera uma amostra (com código de barras) por material e libera os itens para a bancada. */
ordersRouter.post(
  '/:id/collect',
  requireRole('ADMIN', 'ATENDENTE', 'ANALISTA'),
  ah(async (req, res) => {
    const tenantId = req.auth!.tenantId!;
    const order = await req.db!.order.findUnique({
      where: { id: req.params.id },
      include: { items: { include: { exam: { select: { materialId: true } } } } },
    });
    if (!order) throw new AppError(404, 'Pedido não encontrado');
    if (order.status !== 'AWAITING_COLLECTION') throw new AppError(409, 'Pedido não está aguardando coleta');

    const groups = new Map<string, { materialId: string | null; itemIds: string[] }>();
    for (const it of order.items.filter((i) => i.status === 'PENDING')) {
      const key = it.exam.materialId ?? 'none';
      const g = groups.get(key) ?? { materialId: it.exam.materialId, itemIds: [] };
      g.itemIds.push(it.id);
      groups.set(key, g);
    }

    const samples = await prisma.$transaction(async (tx) => {
      const created = [];
      for (const g of groups.values()) {
        const seq = await nextNumber(tx, tenantId, 'sample');
        const sample = await tx.sample.create({
          data: {
            tenantId,
            orderId: order.id,
            materialId: g.materialId,
            barcode: `A${String(seq).padStart(8, '0')}`,
            collectedById: req.auth!.userId,
          },
        });
        await tx.orderItem.updateMany({
          where: { tenantId, id: { in: g.itemIds } },
          data: { status: 'COLLECTED', sampleId: sample.id },
        });
        created.push(sample);
      }
      await tx.order.update({ where: { id: order.id }, data: { status: 'COLLECTED' } });
      await audit(req, 'COLLECT', 'Order', order.id, { samples: created.length }, tx);
      return created;
    });
    res.status(201).json({ samples });
  }),
);

ordersRouter.post(
  '/:id/cancel',
  requireRole('ADMIN'),
  ah(async (req, res) => {
    const { reason } = reasonSchema.parse(req.body);
    const tenantId = req.auth!.tenantId!;
    const order = await req.db!.order.findUnique({ where: { id: req.params.id }, include: { items: true } });
    if (!order) throw new AppError(404, 'Pedido não encontrado');
    if (order.status === 'CANCELLED') throw new AppError(409, 'Pedido já cancelado');
    if (order.items.some((i) => i.status === 'RELEASED')) {
      throw new AppError(409, 'Há laudos liberados neste pedido; não é possível cancelar');
    }
    await prisma.$transaction(async (tx) => {
      await tx.orderItem.updateMany({ where: { tenantId, orderId: order.id }, data: { status: 'CANCELLED' } });
      await tx.order.update({ where: { id: order.id }, data: { status: 'CANCELLED', cancelReason: reason } });
      await audit(req, 'CANCEL', 'Order', order.id, undefined, tx);
    });
    res.status(204).end();
  }),
);
