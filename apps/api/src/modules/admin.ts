import { activeSchema, tenantCreateSchema, userCreateSchema, userUpdateSchema } from '@rmlab/shared';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { audit } from '../audit';
import { prisma } from '../db';
import { AppError, ah } from '../errors';
import { requireRole } from '../middleware';
import { paging } from '../lib/helpers';

const userSelect = {
  id: true, name: true, email: true, role: true, active: true,
  councilType: true, councilNumber: true, councilState: true, createdAt: true,
} as const;

/* ------------------------------------------------------------------ */
/* Usuários do laboratório (ADMIN)                                     */
/* ------------------------------------------------------------------ */
export const usersRouter = Router();
usersRouter.use(requireRole('ADMIN'));

usersRouter.get(
  '/',
  ah(async (req, res) => {
    const { page, pageSize, skip, take } = paging(req.query);
    const q = String(req.query.q ?? '').trim();
    const where: any = q
      ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }] }
      : {};
    const [data, total] = await Promise.all([
      req.db!.user.findMany({ where, select: userSelect, orderBy: { name: 'asc' }, skip, take }),
      req.db!.user.count({ where }),
    ]);
    res.json({ data, total, page, pageSize });
  }),
);

usersRouter.post(
  '/',
  ah(async (req, res) => {
    const d = userCreateSchema.parse(req.body);
    const user = await prisma.user.create({
      data: {
        tenantId: req.auth!.tenantId!,
        name: d.name,
        email: d.email,
        passwordHash: await bcrypt.hash(d.password, 12),
        role: d.role,
        councilType: d.councilType,
        councilNumber: d.councilNumber,
        councilState: d.councilState,
      },
      select: userSelect,
    });
    await audit(req, 'CREATE', 'User', user.id);
    res.status(201).json(user);
  }),
);

usersRouter.put(
  '/:id',
  ah(async (req, res) => {
    const d = userUpdateSchema.parse(req.body);
    const user = await req.db!.user.update({
      where: { id: req.params.id },
      data: {
        name: d.name,
        email: d.email,
        role: d.role,
        councilType: d.councilType ?? null,
        councilNumber: d.councilNumber ?? null,
        councilState: d.councilState ?? null,
        ...(d.password ? { passwordHash: await bcrypt.hash(d.password, 12) } : {}),
      },
      select: userSelect,
    });
    await audit(req, 'UPDATE', 'User', user.id, { passwordChanged: Boolean(d.password) });
    res.json(user);
  }),
);

usersRouter.patch(
  '/:id/active',
  ah(async (req, res) => {
    const { active } = activeSchema.parse(req.body);
    if (!active && req.params.id === req.auth!.userId) throw new AppError(422, 'Você não pode desativar o próprio usuário');
    const user = await req.db!.user.update({ where: { id: req.params.id }, data: { active }, select: userSelect });
    await audit(req, active ? 'ACTIVATE' : 'DEACTIVATE', 'User', user.id);
    res.json(user);
  }),
);

/* ------------------------------------------------------------------ */
/* Laboratórios / tenants (SUPER_ADMIN)                                */
/* ------------------------------------------------------------------ */
export const tenantsRouter = Router();
tenantsRouter.use(requireRole('SUPER_ADMIN'));

tenantsRouter.get(
  '/',
  ah(async (req, res) => {
    const { page, pageSize, skip, take } = paging(req.query);
    const [data, total] = await Promise.all([
      prisma.tenant.findMany({ orderBy: { name: 'asc' }, skip, take }),
      prisma.tenant.count(),
    ]);
    res.json({ data, total, page, pageSize });
  }),
);

tenantsRouter.post(
  '/',
  ah(async (req, res) => {
    const d = tenantCreateSchema.parse(req.body);
    const tenant = await prisma.$transaction(async (tx) => {
      const t = await tx.tenant.create({ data: { name: d.name, cnpj: d.cnpj, slug: d.slug } });
      await tx.user.create({
        data: {
          tenantId: t.id,
          name: d.adminName,
          email: d.adminEmail,
          passwordHash: await bcrypt.hash(d.adminPassword, 12),
          role: 'ADMIN',
        },
      });
      await audit(req, 'CREATE', 'Tenant', t.id, undefined, tx);
      return t;
    });
    res.status(201).json(tenant);
  }),
);

tenantsRouter.patch(
  '/:id/active',
  ah(async (req, res) => {
    const { active } = activeSchema.parse(req.body);
    const tenant = await prisma.tenant.update({ where: { id: req.params.id }, data: { active } });
    await audit(req, active ? 'ACTIVATE' : 'DEACTIVATE', 'Tenant', tenant.id);
    res.json(tenant);
  }),
);

/* ------------------------------------------------------------------ */
/* Auditoria e dashboard                                               */
/* ------------------------------------------------------------------ */
export const auditRouter = Router();
auditRouter.get(
  '/',
  requireRole('ADMIN'),
  ah(async (req, res) => {
    const { page, pageSize, skip, take } = paging(req.query);
    const where: any = { tenantId: req.auth!.tenantId };
    if (req.query.entity) where.entity = String(req.query.entity);
    if (req.query.action) where.action = String(req.query.action);
    const [rows, total] = await Promise.all([
      prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take }),
      prisma.auditLog.count({ where }),
    ]);
    const ids = [...new Set(rows.map((r) => r.userId).filter(Boolean))] as string[];
    const users = await req.db!.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
    const names = new Map(users.map((u) => [u.id, u.name]));
    res.json({ data: rows.map((r) => ({ ...r, userName: r.userId ? names.get(r.userId) ?? null : null })), total, page, pageSize });
  }),
);

export const dashboardRouter = Router();
dashboardRouter.get(
  '/',
  requireRole('ADMIN', 'ATENDENTE', 'ANALISTA', 'FINANCEIRO'),
  ah(async (req, res) => {
    const db = req.db!;
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const [ordersToday, awaitingCollection, awaitingResults, toRelease, releasedToday, revenue] = await Promise.all([
      db.order.count({ where: { createdAt: { gte: start }, status: { not: 'CANCELLED' } } }),
      db.order.count({ where: { status: 'AWAITING_COLLECTION' } }),
      db.orderItem.count({ where: { status: 'COLLECTED' } }),
      db.orderItem.count({ where: { status: 'RESULTED' } }),
      db.report.count({ where: { releasedAt: { gte: start } } }),
      db.payment.aggregate({ where: { paidAt: { gte: start } }, _sum: { amount: true } }),
    ]);
    res.json({
      ordersToday,
      awaitingCollection,
      awaitingResults,
      toRelease,
      releasedToday,
      revenueToday: revenue._sum.amount ?? 0,
    });
  }),
);
