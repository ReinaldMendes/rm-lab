import {
  healthInsuranceSchema,
  insurancePricesSchema,
  materialSchema,
  patientSchema,
  requesterSchema,
} from '@rmlab/shared';
import { Router } from 'express';
import { prisma } from '../db';
import { audit } from '../audit';
import { AppError, ah } from '../errors';
import { ALL_TENANT_ROLES, requireRole } from '../middleware';
import { crudRouter } from '../lib/crud';

export const patientsRouter = crudRouter({
  model: 'patient',
  entity: 'Patient',
  schema: patientSchema,
  search: ['name', 'cpf', 'phone'],
  orderBy: { name: 'asc' },
  writeRoles: ['ADMIN', 'ATENDENTE'],
  auditReads: true,
  clearable: ['cpf', 'sex', 'birthDate', 'phone', 'email', 'zipCode', 'street', 'number', 'district', 'city', 'state'],
  prepare: (d, isCreate) => {
    const { lgpdConsent, birthDate, ...rest } = d;
    return {
      ...rest,
      birthDate: birthDate ? new Date(`${birthDate}T00:00:00.000Z`) : undefined,
      ...(isCreate && lgpdConsent ? { lgpdConsentAt: new Date() } : {}),
    };
  },
});

export const requestersRouter = crudRouter({
  model: 'requester',
  entity: 'Requester',
  schema: requesterSchema,
  search: ['name', 'councilNumber', 'specialty'],
  orderBy: { name: 'asc' },
  writeRoles: ['ADMIN', 'ATENDENTE'],
  clearable: ['specialty', 'phone', 'email'],
});

export const materialsRouter = crudRouter({
  model: 'material',
  entity: 'Material',
  schema: materialSchema,
  search: ['name'],
  orderBy: { name: 'asc' },
  writeRoles: ['ADMIN', 'ANALISTA'],
});

export const insurancesRouter = crudRouter({
  model: 'healthInsurance',
  entity: 'HealthInsurance',
  schema: healthInsuranceSchema,
  search: ['name', 'ansCode'],
  orderBy: { name: 'asc' },
  writeRoles: ['ADMIN', 'FINANCEIRO'],
  clearable: ['ansCode'],
});

/** Tabela de preços de um convênio (exame x preço). */
insurancesRouter.get(
  '/:id/prices',
  requireRole(...ALL_TENANT_ROLES),
  ah(async (req, res) => {
    const ins = await req.db!.healthInsurance.findUnique({ where: { id: req.params.id } });
    if (!ins) throw new AppError(404, 'Convênio não encontrado');
    const prices = await req.db!.insurancePrice.findMany({
      where: { healthInsuranceId: ins.id },
      select: { examId: true, price: true },
    });
    res.json({ insurance: ins, prices });
  }),
);

insurancesRouter.put(
  '/:id/prices',
  requireRole('ADMIN', 'FINANCEIRO'),
  ah(async (req, res) => {
    const { prices } = insurancePricesSchema.parse(req.body);
    const tenantId = req.auth!.tenantId!;
    const ins = await req.db!.healthInsurance.findUnique({ where: { id: req.params.id } });
    if (!ins) throw new AppError(404, 'Convênio não encontrado');
    const examIds = [...new Set(prices.map((p) => p.examId))];
    const found = await req.db!.exam.count({ where: { id: { in: examIds } } });
    if (found !== examIds.length) throw new AppError(422, 'Há exames inválidos na tabela');

    await prisma.$transaction(async (tx) => {
      await tx.insurancePrice.deleteMany({ where: { tenantId, healthInsuranceId: ins.id } });
      await tx.insurancePrice.createMany({
        data: prices.map((p) => ({ tenantId, healthInsuranceId: ins.id, examId: p.examId, price: p.price })),
      });
      await audit(req, 'UPDATE_PRICES', 'HealthInsurance', ins.id, { count: prices.length }, tx);
    });
    res.status(204).end();
  }),
);
