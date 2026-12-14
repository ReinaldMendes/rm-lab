'use client';
import { SEXES, SEX_LABELS } from '@rmlab/shared';
import ResourcePage from '@/components/ResourcePage';
import { session } from '@/lib/api';
import { cpfMask, dateBR } from '@/lib/format';

export default function PatientsPage() {
  const role = session.user()?.role;
  return (
    <ResourcePage
      title="Pacientes"
      endpoint="/patients"
      newLabel="Novo paciente"
      canWrite={role === 'ADMIN' || role === 'ATENDENTE'}
      canToggle={role === 'ADMIN'}
      columns={[
        { label: 'Nome', render: (r) => r.name },
        { label: 'CPF', render: (r) => cpfMask(r.cpf) },
        { label: 'Nascimento', render: (r) => dateBR(r.birthDate) },
        { label: 'Telefone', render: (r) => r.phone ?? '—' },
      ]}
      fields={[
        { name: 'name', label: 'Nome completo', required: true, full: true },
        { name: 'cpf', label: 'CPF', placeholder: 'Somente números' },
        { name: 'sex', label: 'Sexo', type: 'select', options: SEXES.map((s) => ({ value: s, label: SEX_LABELS[s] })) },
        { name: 'birthDate', label: 'Nascimento', type: 'date' },
        { name: 'phone', label: 'Telefone' },
        { name: 'email', label: 'E-mail', type: 'email', full: true },
        { name: 'zipCode', label: 'CEP' },
        { name: 'street', label: 'Logradouro' },
        { name: 'number', label: 'Número' },
        { name: 'district', label: 'Bairro' },
        { name: 'city', label: 'Cidade' },
        { name: 'state', label: 'UF' },
        { name: 'lgpdConsent', label: 'Paciente ciente do tratamento de dados (LGPD)', type: 'checkbox', createOnly: true, full: true },
      ]}
    />
  );
}
