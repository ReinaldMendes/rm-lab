import type { Prisma } from '@prisma/client';
import type { Request } from 'express';
import { prisma } from './db';

/**
 * Registra um evento na trilha de auditoria (somente inserção).
 * Passe `client` (tx) para gravar na mesma transação da operação auditada.
 * Não grave dados clínicos em `meta`: apenas identificadores e nomes de campos.
 */
export async function audit(
  req: Request,
  action: string,
  entity: string,
  entityId?: string | null,
  meta?: Prisma.InputJsonValue,
  client: Prisma.TransactionClient | typeof prisma = prisma,
) {
  await client.auditLog.create({
    data: {
      tenantId: req.auth?.tenantId ?? null,
      userId: req.auth?.userId ?? null,
      action,
      entity,
      entityId: entityId ?? null,
      meta,
      ip: req.ip,
    },
  });
}
