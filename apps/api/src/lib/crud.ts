import type { Role } from '@rmlab/shared';
import { activeSchema } from '@rmlab/shared';
import { Router, type Request } from 'express';
import type { ZodObject } from 'zod';
import { audit } from '../audit';
import { AppError, ah } from '../errors';
import { ALL_TENANT_ROLES, requireRole } from '../middleware';
import { paging } from './helpers';

type CrudOptions = {
  model: 'patient' | 'requester' | 'material' | 'healthInsurance';
  entity: string;
  schema: ZodObject<any>;
  search: string[];
  orderBy: Record<string, 'asc' | 'desc'>;
  writeRoles: Role[];
  /** colunas que podem ser limpas (voltar a null) quando omitidas na edição */
  clearable?: string[];
  /** transforma o payload validado em dados do Prisma */
  prepare?: (data: any, isCreate: boolean) => Record<string, unknown>;
  /** registra leitura individual na auditoria (dados pessoais) */
  auditReads?: boolean;
};

/** Fábrica de CRUD com paginação, busca, ativar/desativar e auditoria. Sem exclusão física. */
export function crudRouter(o: CrudOptions) {
  const r = Router();
  const delegate = (req: Request) => (req.db as any)[o.model];

  r.get(
    '/',
    requireRole(...ALL_TENANT_ROLES),
    ah(async (req, res) => {
      const { page, pageSize, skip, take } = paging(req.query);
      const q = String(req.query.q ?? '').trim();
      const where: Record<string, unknown> = {};
      if (q) where.OR = o.search.map((f) => ({ [f]: { contains: q, mode: 'insensitive' } }));
      if (req.query.active === 'true') where.active = true;
      const [data, total] = await Promise.all([
        delegate(req).findMany({ where, orderBy: o.orderBy, skip, take }),
        delegate(req).count({ where }),
      ]);
      res.json({ data, total, page, pageSize });
    }),
  );

  r.get(
    '/:id',
    requireRole(...ALL_TENANT_ROLES),
    ah(async (req, res) => {
      const row = await delegate(req).findUnique({ where: { id: req.params.id } });
      if (!row) throw new AppError(404, 'Registro não encontrado');
      if (o.auditReads) await audit(req, 'READ', o.entity, row.id);
      res.json(row);
    }),
  );

  r.post(
    '/',
    requireRole(...o.writeRoles),
    ah(async (req, res) => {
      const data = o.schema.parse(req.body);
      const payload = o.prepare ? o.prepare(data, true) : data;
      const row = await delegate(req).create({ data: { ...payload, tenantId: req.auth!.tenantId } });
      await audit(req, 'CREATE', o.entity, row.id);
      res.status(201).json(row);
    }),
  );

  r.put(
    '/:id',
    requireRole(...o.writeRoles),
    ah(async (req, res) => {
      const data: any = o.schema.parse(req.body);
      const payload: Record<string, unknown> = o.prepare ? o.prepare(data, false) : { ...data };
      for (const k of o.clearable ?? []) if (data[k] === undefined) payload[k] = null;
      const row = await delegate(req).update({ where: { id: req.params.id }, data: payload });
      await audit(req, 'UPDATE', o.entity, row.id, { fields: Object.keys(payload) });
      res.json(row);
    }),
  );

  r.patch(
    '/:id/active',
    requireRole('ADMIN'),
    ah(async (req, res) => {
      const { active } = activeSchema.parse(req.body);
      const row = await delegate(req).update({ where: { id: req.params.id }, data: { active } });
      await audit(req, active ? 'ACTIVATE' : 'DEACTIVATE', o.entity, row.id);
      res.json(row);
    }),
  );

  return r;
}
