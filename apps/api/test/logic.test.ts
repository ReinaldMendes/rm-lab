import assert from 'node:assert/strict';
import {
  isValidCpf, patientSchema, examSchema, orderCreateSchema, userCreateSchema, paymentSchema, resultsSchema,
} from '@rmlab/shared';
import { ageInYears, describeRange, evaluateFlag, pickRange } from '../src/lib/reference';
import { AppError } from '../src/errors';

let n = 0;
const ok = (name: string, fn: () => void) => { fn(); n++; console.log('ok -', name); };
const dec = (v: number) => ({ toString: () => String(v) }) as any;
const range = (r: any) => ({ sex: null, ageMinYears: null, ageMaxYears: null, min: null, max: null, text: null, ...r });

ok('CPF válido/ inválido', () => {
  assert.equal(isValidCpf('52998224725'), true);
  assert.equal(isValidCpf('529.982.247-25'), true);
  assert.equal(isValidCpf('11111111111'), false);
  assert.equal(isValidCpf('12345678900'), false);
});

ok('patientSchema normaliza CPF/telefone e trata vazio', () => {
  const p = patientSchema.parse({ name: 'Maria da Silva', cpf: '529.982.247-25', phone: '(42) 99999-0000', email: '', sex: '', birthDate: '1990-05-20', state: 'pr' });
  assert.equal(p.cpf, '52998224725');
  assert.equal(p.phone, '42999990000');
  assert.equal(p.email, undefined);
  assert.equal(p.sex, undefined);
  assert.equal(p.state, 'PR');
  assert.throws(() => patientSchema.parse({ name: 'Maria da Silva', cpf: '111.111.111-11' }));
  assert.throws(() => patientSchema.parse({ name: 'Maria da Silva', birthDate: '20/05/1990' }));
  assert.throws(() => patientSchema.parse({ name: 'Ma' }));
});

ok('examSchema com analitos e faixas (strings vazias do formulário)', () => {
  const e = examSchema.parse({
    code: 'gli', name: 'Glicose', materialId: '', basePrice: '12.5', deadlineDays: '1',
    analytes: [{ name: 'Glicose', unit: 'mg/dL', valueType: 'NUMERIC', ranges: [{ sex: '', ageMinYears: '', ageMaxYears: '', min: '70', max: '99', text: '' }] }],
  });
  assert.equal(e.code, 'GLI');
  assert.equal(e.materialId, undefined);
  assert.equal(e.analytes![0].ranges[0].min, 70);
  assert.equal(e.analytes![0].ranges[0].ageMinYears, undefined);
});

ok('orderCreateSchema / payment / results / user', () => {
  const uuid = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
  const o = orderCreateSchema.parse({ patientId: uuid, requesterId: '', healthInsuranceId: '', discount: '', examIds: [uuid] });
  assert.equal(o.requesterId, undefined);
  assert.equal(o.discount, 0);
  assert.throws(() => orderCreateSchema.parse({ patientId: uuid, examIds: [] }));
  assert.throws(() => paymentSchema.parse({ method: 'PIX', amount: '0' }));
  assert.throws(() => resultsSchema.parse({ results: [] }));
  assert.throws(() => userCreateSchema.parse({ name: 'Fulano', email: 'a@b.co', password: '123', role: 'ADMIN' }));
  assert.throws(() => userCreateSchema.parse({ name: 'Fulano', email: 'a@b.co', password: '12345678', role: 'SUPER_ADMIN' }));
});

ok('faixa de referência: específica por sexo vence a genérica', () => {
  const ranges = [range({ min: dec(0.5), max: dec(2) }), range({ sex: 'M', min: dec(0.7), max: dec(1.3) }), range({ sex: 'F', min: dec(0.6), max: dec(1.1) })];
  assert.equal(pickRange(ranges, 'M', 30)!.sex, 'M');
  assert.equal(pickRange(ranges, 'F', 30)!.sex, 'F');
  assert.equal(pickRange(ranges, 'I', 30)!.sex, null);
});

ok('faixa de referência por idade', () => {
  const ranges = [range({ ageMaxYears: 12, min: dec(10), max: dec(20) }), range({ ageMinYears: 13, min: dec(30), max: dec(40) })];
  assert.equal(Number(pickRange(ranges, 'M', 8)!.min!.toString()), 10);
  assert.equal(Number(pickRange(ranges, 'M', 40)!.min!.toString()), 30);
  assert.equal(pickRange([range({ ageMinYears: 13 })], 'M', null), null);
});

ok('evaluateFlag numérico (vírgula decimal, limites inclusivos)', () => {
  const r = range({ sex: 'M', min: dec(0.7), max: dec(1.3) });
  assert.equal(evaluateFlag('NUMERIC', '1,0', r, 'Creatinina').flag, 'NORMAL');
  assert.equal(evaluateFlag('NUMERIC', '1.3', r, 'Creatinina').flag, 'NORMAL');
  assert.equal(evaluateFlag('NUMERIC', '0.7', r, 'Creatinina').flag, 'NORMAL');
  assert.equal(evaluateFlag('NUMERIC', '1.5', r, 'Creatinina').flag, 'HIGH');
  assert.equal(evaluateFlag('NUMERIC', '0.5', r, 'Creatinina').flag, 'LOW');
  assert.equal(evaluateFlag('NUMERIC', '1.0', null, 'X').flag, 'NA');
  assert.equal(evaluateFlag('TEXT', 'Límpido', r, 'Aspecto').flag, 'NA');
  assert.equal(evaluateFlag('NUMERIC', '1,25', r, 'C').numeric, 1.25);
});

ok('evaluateFlag rejeita valor não numérico em analito numérico', () => {
  assert.throws(() => evaluateFlag('NUMERIC', 'abc', range({ min: dec(1), max: dec(2) }), 'Glicose'), (e: any) => e instanceof AppError && e.status === 422);
});

ok('describeRange', () => {
  assert.equal(describeRange(range({ min: dec(70), max: dec(99) }), 'mg/dL'), '70 a 99 mg/dL');
  assert.equal(describeRange(range({ max: dec(190) }), 'mg/dL'), 'até 190 mg/dL');
  assert.equal(describeRange(range({ min: dec(40) }), 'mg/dL'), 'acima de 40 mg/dL');
  assert.equal(describeRange(range({ text: 'Negativo' })), 'Negativo');
  assert.equal(describeRange(null), '');
});

ok('ageInYears (antes e depois do aniversário)', () => {
  const b = new Date('1990-05-20T00:00:00.000Z');
  assert.equal(ageInYears(b, new Date('2026-05-19T12:00:00.000Z')), 35);
  assert.equal(ageInYears(b, new Date('2026-05-20T12:00:00.000Z')), 36);
  assert.equal(ageInYears(null), null);
});

console.log(`\n${n} grupos de testes passaram`);
