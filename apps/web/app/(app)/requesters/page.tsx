'use client';
import { COUNCIL_TYPES } from '@rmlab/shared';
import ResourcePage from '@/components/ResourcePage';
import { session } from '@/lib/api';

export default function RequestersPage() {
  const role = session.user()?.role;
  return (
    <ResourcePage
      title="Médicos solicitantes"
      endpoint="/requesters"
      newLabel="Novo solicitante"
      canWrite={role === 'ADMIN' || role === 'ATENDENTE'}
      canToggle={role === 'ADMIN'}
      columns={[
        { label: 'Nome', render: (r) => r.name },
        { label: 'Conselho', render: (r) => `${r.councilType} ${r.councilNumber}/${r.councilState}` },
        { label: 'Especialidade', render: (r) => r.specialty ?? '—' },
        { label: 'Telefone', render: (r) => r.phone ?? '—' },
      ]}
      fields={[
        { name: 'name', label: 'Nome', required: true, full: true },
        { name: 'councilType', label: 'Conselho', type: 'select', required: true, options: COUNCIL_TYPES.map((c) => ({ value: c, label: c })) },
        { name: 'councilNumber', label: 'Número', required: true },
        { name: 'councilState', label: 'UF do conselho', required: true },
        { name: 'specialty', label: 'Especialidade' },
        { name: 'phone', label: 'Telefone' },
        { name: 'email', label: 'E-mail', type: 'email' },
      ]}
    />
  );
}
