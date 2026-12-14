import type { Role } from '@rmlab/shared';
import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { prisma, tenantDb } from './db';
import { env } from './env';
import { AppError, ah } from './errors';

/** Valida o JWT e recarrega usuário/tenant do banco (desativação vale na hora). */
export const authenticate: RequestHandler = ah(async (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw new AppError(401, 'Não autenticado');
  let userId: string;
  try {
    const payload = jwt.verify(header.slice(7), env.JWT_SECRET, { algorithms: ['HS256'] }) as jwt.JwtPayload;
    userId = String(payload.sub);
  } catch {
    throw new AppError(401, 'Sessão inválida ou expirada');
  }
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { tenant: true } });
  if (!user || !user.active || (user.tenant && !user.tenant.active)) {
    throw new AppError(401, 'Usuário ou laboratório inativo');
  }
  req.auth = { userId: user.id, tenantId: user.tenantId, role: user.role };
  req.db = user.tenantId ? tenantDb(user.tenantId) : undefined;
  next();
});

export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.auth || !roles.includes(req.auth.role)) throw new AppError(403, 'Sem permissão para esta operação');
    next();
  };

export const requireTenant: RequestHandler = (req, _res, next) => {
  if (!req.db || !req.auth?.tenantId) throw new AppError(403, 'Operação exige um usuário vinculado a um laboratório');
  next();
};

export const ALL_TENANT_ROLES: Role[] = ['ADMIN', 'ATENDENTE', 'ANALISTA', 'FINANCEIRO'];
