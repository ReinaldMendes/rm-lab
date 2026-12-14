import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient();

/** Modelos que pertencem a um laboratório (possuem tenantId). */
const TENANT_MODELS = new Set([
  'User', 'Patient', 'Requester', 'Material', 'Exam', 'ExamAnalyte', 'ReferenceRange',
  'HealthInsurance', 'InsurancePrice', 'Budget', 'BudgetItem', 'Order', 'OrderItem',
  'Payment', 'Sample', 'Result', 'Report', 'Counter',
]);

/**
 * Cliente "preso" a um laboratório: toda leitura/atualização/exclusão recebe
 * automaticamente `tenantId` no filtro, e criações o sobrescrevem. É uma rede
 * de segurança; os serviços também informam tenantId explicitamente.
 * Obs.: criações aninhadas (nested create) NÃO passam por aqui — informe tenantId nelas.
 */
export function tenantDb(tenantId: string) {
  return prisma.$extends({
    name: 'tenant-scope',
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!TENANT_MODELS.has(model)) return query(args);
          const a: any = args ?? {};
          switch (operation) {
            case 'findMany':
            case 'findFirst':
            case 'findFirstOrThrow':
            case 'count':
            case 'aggregate':
            case 'groupBy':
            case 'updateMany':
            case 'deleteMany':
              a.where = { ...(a.where ?? {}), tenantId };
              break;
            case 'findUnique':
            case 'findUniqueOrThrow':
            case 'update':
            case 'delete':
              a.where = { ...(a.where ?? {}), tenantId };
              break;
            case 'upsert':
              a.where = { ...(a.where ?? {}), tenantId };
              a.create = { ...(a.create ?? {}), tenantId };
              break;
            case 'create':
              a.data = { ...(a.data ?? {}), tenantId };
              break;
            case 'createMany':
              a.data = Array.isArray(a.data)
                ? a.data.map((d: any) => ({ ...d, tenantId }))
                : { ...(a.data ?? {}), tenantId };
              break;
          }
          return query(a);
        },
      },
    },
  });
}

export type TenantDb = ReturnType<typeof tenantDb>;
