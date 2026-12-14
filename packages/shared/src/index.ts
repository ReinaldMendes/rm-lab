import { z } from 'zod';

/* ------------------------------------------------------------------ */
/* Enums e rótulos                                                     */
/* ------------------------------------------------------------------ */
export const ROLES = ['SUPER_ADMIN', 'ADMIN', 'ATENDENTE', 'ANALISTA', 'FINANCEIRO'] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: 'Super administrador',
  ADMIN: 'Administrador',
  ATENDENTE: 'Atendimento',
  ANALISTA: 'Analista / Bancada',
  FINANCEIRO: 'Financeiro',
};
export const TENANT_ROLES = ['ADMIN', 'ATENDENTE', 'ANALISTA', 'FINANCEIRO'] as const;

export const SEXES = ['M', 'F', 'I'] as const;
export type Sex = (typeof SEXES)[number];
export const SEX_LABELS: Record<Sex, string> = { M: 'Masculino', F: 'Feminino', I: 'Indefinido' };

export const COUNCIL_TYPES = ['CRM', 'CRO', 'CRN', 'CRF', 'CRBM', 'CRBIO', 'COREN', 'OUTRO'] as const;

export const PAYMENT_METHODS = ['CASH', 'PIX', 'DEBIT_CARD', 'CREDIT_CARD', 'BANK_SLIP', 'OTHER'] as const;
export const PAYMENT_LABELS: Record<(typeof PAYMENT_METHODS)[number], string> = {
  CASH: 'Dinheiro',
  PIX: 'Pix',
  DEBIT_CARD: 'Cartão de débito',
  CREDIT_CARD: 'Cartão de crédito',
  BANK_SLIP: 'Boleto',
  OTHER: 'Outro',
};

export const ORDER_STATUS_LABELS: Record<string, string> = {
  AWAITING_COLLECTION: 'Aguardando coleta',
  COLLECTED: 'Coletado',
  IN_PROGRESS: 'Em análise',
  COMPLETED: 'Concluído',
  CANCELLED: 'Cancelado',
};
export const ITEM_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendente',
  COLLECTED: 'Aguardando resultado',
  RESULTED: 'Aguardando liberação',
  RELEASED: 'Liberado',
  CANCELLED: 'Cancelado',
};
export const BUDGET_STATUS_LABELS: Record<string, string> = {
  OPEN: 'Aberto',
  CONVERTED: 'Convertido em pedido',
  CANCELLED: 'Cancelado',
};
export const FLAG_LABELS: Record<string, string> = { NORMAL: 'Normal', LOW: 'Baixo', HIGH: 'Alto', NA: '—' };

/* ------------------------------------------------------------------ */
/* Utilitários                                                         */
/* ------------------------------------------------------------------ */
export const onlyDigits = (v: string) => v.replace(/\D/g, '');

export function isValidCpf(raw: string): boolean {
  const c = onlyDigits(raw);
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  const digit = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(c[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return digit(9) === Number(c[9]) && digit(10) === Number(c[10]);
}

const emptyToUndef = (v: unknown) => (v === '' || v === null ? undefined : v);
const opt = <T extends z.ZodTypeAny>(schema: T) => z.preprocess(emptyToUndef, schema.optional());
const optStr = opt(z.string().trim());
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida (use AAAA-MM-DD)');
const uuid = z.string().uuid('Identificador inválido');

/* ------------------------------------------------------------------ */
/* Auth                                                                */
/* ------------------------------------------------------------------ */
export const loginSchema = z.object({
  email: z.string().email('E-mail inválido'),
  password: z.string().min(1, 'Informe a senha'),
});
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, 'A nova senha precisa ter ao menos 8 caracteres'),
});

/* ------------------------------------------------------------------ */
/* Cadastros                                                           */
/* ------------------------------------------------------------------ */
export const patientSchema = z.object({
  name: z.string().trim().min(3, 'Informe o nome completo'),
  cpf: opt(
    z
      .string()
      .refine((v) => isValidCpf(v), 'CPF inválido')
      .transform(onlyDigits),
  ),
  sex: opt(z.enum(SEXES)),
  birthDate: opt(dateStr),
  phone: opt(z.string().transform(onlyDigits)),
  email: opt(z.string().email('E-mail inválido')),
  zipCode: opt(z.string().transform(onlyDigits)),
  street: optStr,
  number: optStr,
  district: optStr,
  city: optStr,
  state: opt(z.string().length(2, 'Use a sigla da UF').transform((s) => s.toUpperCase())),
  lgpdConsent: z.boolean().optional(),
});

export const requesterSchema = z.object({
  name: z.string().trim().min(3),
  councilType: z.enum(COUNCIL_TYPES),
  councilNumber: z.string().trim().min(1, 'Informe o número do conselho'),
  councilState: z.string().trim().length(2, 'Use a sigla da UF').transform((s) => s.toUpperCase()),
  specialty: optStr,
  phone: opt(z.string().transform(onlyDigits)),
  email: opt(z.string().email('E-mail inválido')),
});

export const materialSchema = z.object({ name: z.string().trim().min(2) });

export const healthInsuranceSchema = z.object({
  name: z.string().trim().min(2),
  ansCode: optStr,
});

export const insurancePricesSchema = z.object({
  prices: z.array(z.object({ examId: uuid, price: z.coerce.number().min(0) })).max(2000),
});

/* ------------------------------------------------------------------ */
/* Exames                                                              */
/* ------------------------------------------------------------------ */
export const rangeSchema = z.object({
  sex: opt(z.enum(SEXES)),
  ageMinYears: opt(z.coerce.number().int().min(0)),
  ageMaxYears: opt(z.coerce.number().int().min(0)),
  min: opt(z.coerce.number()),
  max: opt(z.coerce.number()),
  text: optStr,
});

export const analyteSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome do analito'),
  unit: optStr,
  valueType: z.enum(['NUMERIC', 'TEXT']).default('NUMERIC'),
  ranges: z.array(rangeSchema).default([]),
});

export const examSchema = z.object({
  code: z.string().trim().min(1).max(20).transform((s) => s.toUpperCase()),
  name: z.string().trim().min(2),
  materialId: opt(uuid),
  preparation: optStr,
  deadlineDays: z.coerce.number().int().min(0).default(1),
  basePrice: z.coerce.number().min(0),
  analytes: z.array(analyteSchema).optional(),
});

/* ------------------------------------------------------------------ */
/* Orçamento / Pedido                                                  */
/* ------------------------------------------------------------------ */
const orderBase = {
  patientId: uuid,
  requesterId: opt(uuid),
  healthInsuranceId: opt(uuid),
  discount: z.coerce.number().min(0).default(0),
  notes: optStr,
  examIds: z.array(uuid).min(1, 'Selecione ao menos um exame').max(100),
};
export const orderCreateSchema = z.object(orderBase);
export const budgetCreateSchema = z.object({ ...orderBase, validUntil: opt(dateStr) });
export const pricingPreviewSchema = z.object({
  examIds: z.array(uuid).max(100),
  healthInsuranceId: opt(uuid),
});
export const paymentSchema = z.object({
  method: z.enum(PAYMENT_METHODS),
  amount: z.coerce.number().positive('Valor deve ser maior que zero'),
});
export const reasonSchema = z.object({ reason: z.string().trim().min(5, 'Informe o motivo (mín. 5 caracteres)') });
export const activeSchema = z.object({ active: z.boolean() });

/* ------------------------------------------------------------------ */
/* Laboratório                                                         */
/* ------------------------------------------------------------------ */
export const resultsSchema = z.object({
  results: z
    .array(z.object({ analyteId: uuid, value: z.string().trim().min(1).max(200) }))
    .min(1, 'Informe ao menos um resultado'),
});

/* ------------------------------------------------------------------ */
/* Usuários e laboratórios (tenants)                                   */
/* ------------------------------------------------------------------ */
export const userCreateSchema = z.object({
  name: z.string().trim().min(3),
  email: z.string().email('E-mail inválido').transform((s) => s.toLowerCase()),
  password: z.string().min(8, 'Senha com no mínimo 8 caracteres'),
  role: z.enum(TENANT_ROLES),
  councilType: opt(z.enum(COUNCIL_TYPES)),
  councilNumber: optStr,
  councilState: opt(z.string().length(2).transform((s) => s.toUpperCase())),
});
export const userUpdateSchema = z.object({
  name: z.string().trim().min(3),
  email: z.string().email('E-mail inválido').transform((s) => s.toLowerCase()),
  password: opt(z.string().min(8, 'Senha com no mínimo 8 caracteres')),
  role: z.enum(TENANT_ROLES),
  councilType: opt(z.enum(COUNCIL_TYPES)),
  councilNumber: optStr,
  councilState: opt(z.string().length(2).transform((s) => s.toUpperCase())),
});

export const tenantCreateSchema = z.object({
  name: z.string().trim().min(3),
  cnpj: opt(z.string().transform(onlyDigits)),
  slug: z.string().regex(/^[a-z0-9-]{3,40}$/, 'Use letras minúsculas, números e hífen (3-40)'),
  adminName: z.string().trim().min(3),
  adminEmail: z.string().email().transform((s) => s.toLowerCase()),
  adminPassword: z.string().min(8),
});

export type PatientInput = z.infer<typeof patientSchema>;
export type ExamInput = z.infer<typeof examSchema>;
export type OrderCreateInput = z.infer<typeof orderCreateSchema>;
