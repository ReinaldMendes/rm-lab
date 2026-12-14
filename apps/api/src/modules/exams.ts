import { activeSchema, examSchema, type ExamInput } from '@rmlab/shared';
import { Router } from 'express';
import { audit } from '../audit';
import { prisma } from '../db';
import { AppError, ah } from '../errors';
import { ALL_TENANT_ROLES, requireRole } from '../middleware';
import { paging } from '../lib/helpers';

export const examsRouter = Router();

const examInclude = {
  material: true,
  analytes: { orderBy: { position: 'asc' as const }, include: { ranges: true } },
};

const analytesCreate = (tenantId: string, analytes: NonNullable<ExamInput['analytes']>) =>
  analytes.map((a, i) => ({
    tenantId,
    name: a.name,
    unit: a.unit,
    valueType: a.valueType,
    position: i,
    ranges: {
      create: a.ranges.map((r) => ({
        tenantId,
        sex: r.sex,
        ageMinYears: r.ageMinYears,
        ageMaxYears: r.ageMaxYears,
        min: r.min,
        max: r.max,
        text: r.text,
      })),
    },
  }));

async function assertMaterial(req: any, materialId?: string) {
  if (!materialId) return;
  const m = await req.db.material.findUnique({ where: { id: materialId } });
  if (!m) throw new AppError(422, 'Material inválido');
}

examsRouter.get(
  '/',
  requireRole(...ALL_TENANT_ROLES),
  ah(async (req, res) => {
    const { page, pageSize, skip, take } = paging(req.query);
    const q = String(req.query.q ?? '').trim();
    const where: any = {};
    if (q) where.OR = [{ name: { contains: q, mode: 'insensitive' } }, { code: { contains: q, mode: 'insensitive' } }];
    if (req.query.active === 'true') where.active = true;
    const [data, total] = await Promise.all([
      req.db!.exam.findMany({ where, include: { material: true }, orderBy: { name: 'asc' }, skip, take }),
      req.db!.exam.count({ where }),
    ]);
    res.json({ data, total, page, pageSize });
  }),
);

examsRouter.get(
  '/:id',
  requireRole(...ALL_TENANT_ROLES),
  ah(async (req, res) => {
    const exam = await req.db!.exam.findUnique({ where: { id: req.params.id }, include: examInclude });
    if (!exam) throw new AppError(404, 'Exame não encontrado');
    res.json(exam);
  }),
);

examsRouter.post(
  '/',
  requireRole('ADMIN', 'ANALISTA'),
  ah(async (req, res) => {
    const d = examSchema.parse(req.body);
    const tenantId = req.auth!.tenantId!;
    await assertMaterial(req, d.materialId);
    const exam = await prisma.exam.create({
      data: {
        tenantId,
        code: d.code,
        name: d.name,
        materialId: d.materialId,
        preparation: d.preparation,
        deadlineDays: d.deadlineDays,
        basePrice: d.basePrice,
        analytes: { create: analytesCreate(tenantId, d.analytes ?? []) },
      },
      include: examInclude,
    });
    await audit(req, 'CREATE', 'Exam', exam.id);
    res.status(201).json(exam);
  }),
);

examsRouter.put(
  '/:id',
  requireRole('ADMIN', 'ANALISTA'),
  ah(async (req, res) => {
    const d = examSchema.parse(req.body);
    const tenantId = req.auth!.tenantId!;
    const current = await req.db!.exam.findUnique({ where: { id: req.params.id } });
    if (!current) throw new AppError(404, 'Exame não encontrado');
    await assertMaterial(req, d.materialId);

    if (d.analytes) {
      const used = await req.db!.orderItem.count({ where: { examId: current.id } });
      if (used > 0) {
        throw new AppError(
          409,
          'Exame já utilizado em pedidos: a estrutura de resultados não pode ser alterada. Desative-o e cadastre um novo exame.',
        );
      }
    }
    const exam = await prisma.$transaction(async (tx) => {
      if (d.analytes) await tx.examAnalyte.deleteMany({ where: { tenantId, examId: current.id } });
      return tx.exam.update({
        where: { id: current.id },
        data: {
          code: d.code,
          name: d.name,
          materialId: d.materialId ?? null,
          preparation: d.preparation ?? null,
          deadlineDays: d.deadlineDays,
          basePrice: d.basePrice,
          ...(d.analytes ? { analytes: { create: analytesCreate(tenantId, d.analytes) } } : {}),
        },
        include: examInclude,
      });
    });
    await audit(req, 'UPDATE', 'Exam', exam.id);
    res.json(exam);
  }),
);

examsRouter.patch(
  '/:id/active',
  requireRole('ADMIN'),
  ah(async (req, res) => {
    const { active } = activeSchema.parse(req.body);
    const exam = await req.db!.exam.update({ where: { id: req.params.id }, data: { active } });
    await audit(req, active ? 'ACTIVATE' : 'DEACTIVATE', 'Exam', exam.id);
    res.json(exam);
  }),
);
