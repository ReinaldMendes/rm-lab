import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const PASSWORD = process.env.SEED_PASSWORD ?? 'Trocar@123';

/**
 * Dados de demonstração. ATENÇÃO: os valores de referência abaixo são ilustrativos
 * e DEVEM ser validados pelo responsável técnico do laboratório antes de uso real.
 */
async function main() {
  const hash = await bcrypt.hash(PASSWORD, 12);

  await prisma.user.upsert({
    where: { email: 'super@rmlab.local' },
    update: {},
    create: { name: 'Super Admin', email: 'super@rmlab.local', passwordHash: hash, role: 'SUPER_ADMIN' },
  });

  const tenant = await prisma.tenant.upsert({
    where: { slug: 'demo' },
    update: {},
    create: { name: 'Laboratório Demo', slug: 'demo' },
  });
  const tenantId = tenant.id;

  const users = [
    { name: 'Admin Demo', email: 'admin@demo.local', role: 'ADMIN' as const },
    { name: 'Atendente Demo', email: 'atendente@demo.local', role: 'ATENDENTE' as const },
    { name: 'Financeiro Demo', email: 'financeiro@demo.local', role: 'FINANCEIRO' as const },
    {
      name: 'Analista Demo',
      email: 'analista@demo.local',
      role: 'ANALISTA' as const,
      councilType: 'CRBM' as const,
      councilNumber: '00000',
      councilState: 'PR',
    },
  ];
  for (const u of users) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: { ...u, tenantId, passwordHash: hash },
    });
  }

  if ((await prisma.exam.count({ where: { tenantId } })) > 0) {
    console.log('Seed: laboratório demo já possui dados; nada a fazer.');
    return;
  }

  const sangue = await prisma.material.create({ data: { tenantId, name: 'Sangue' } });
  const urina = await prisma.material.create({ data: { tenantId, name: 'Urina' } });

  const R = (r: object) => ({ tenantId, ...r });
  const exams = [
    {
      code: 'GLI', name: 'Glicose em jejum', materialId: sangue.id, basePrice: 12,
      analytes: [{ name: 'Glicose', unit: 'mg/dL', ranges: [R({ min: 70, max: 99 })] }],
    },
    {
      code: 'COL', name: 'Colesterol total', materialId: sangue.id, basePrice: 15,
      analytes: [{ name: 'Colesterol total', unit: 'mg/dL', ranges: [R({ max: 190 })] }],
    },
    {
      code: 'CRE', name: 'Creatinina', materialId: sangue.id, basePrice: 14,
      analytes: [
        { name: 'Creatinina', unit: 'mg/dL', ranges: [R({ sex: 'M', min: 0.7, max: 1.3 }), R({ sex: 'F', min: 0.6, max: 1.1 })] },
      ],
    },
    {
      code: 'TSH', name: 'TSH', materialId: sangue.id, basePrice: 35,
      analytes: [{ name: 'TSH', unit: 'µUI/mL', ranges: [R({ min: 0.4, max: 4.0 })] }],
    },
    {
      code: 'EAS', name: 'Urina tipo 1 (EAS)', materialId: urina.id, basePrice: 18,
      analytes: [
        { name: 'Aspecto', valueType: 'TEXT' as const, ranges: [] },
        { name: 'pH', valueType: 'NUMERIC' as const, ranges: [R({ min: 5, max: 8 })] },
        { name: 'Densidade', valueType: 'NUMERIC' as const, ranges: [R({ min: 1.005, max: 1.03 })] },
      ],
    },
  ];
  const created = [];
  for (const [idx, e] of exams.entries()) {
    const ex = await prisma.exam.create({
      data: {
        tenantId, code: e.code, name: e.name, materialId: e.materialId, basePrice: e.basePrice, deadlineDays: 1,
        analytes: {
          create: e.analytes.map((a, i) => ({
            tenantId, name: a.name, unit: (a as any).unit, valueType: (a as any).valueType ?? 'NUMERIC', position: i,
            ranges: { create: a.ranges as any },
          })),
        },
      },
    });
    created.push({ ...ex, idx });
  }

  const conv = await prisma.healthInsurance.create({ data: { tenantId, name: 'Convênio Exemplo' } });
  await prisma.insurancePrice.createMany({
    data: created.map((c) => ({
      tenantId, healthInsuranceId: conv.id, examId: c.id, price: Number(c.basePrice) * 0.8,
    })),
  });

  await prisma.requester.create({
    data: { tenantId, name: 'Dra. Maria Exemplo', councilType: 'CRM', councilNumber: '00000', councilState: 'PR', specialty: 'Clínica médica' },
  });
  await prisma.patient.create({
    data: {
      tenantId, name: 'Paciente de Teste', cpf: '52998224725', sex: 'F',
      birthDate: new Date('1990-05-20T00:00:00.000Z'), phone: '42999990000', lgpdConsentAt: new Date(),
    },
  });

  console.log('Seed concluído. Usuários (senha = SEED_PASSWORD):');
  console.log(' super@rmlab.local | admin@demo.local | atendente@demo.local | analista@demo.local | financeiro@demo.local');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
