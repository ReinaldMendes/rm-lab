'use client';
import Link from 'next/link';
import ResourcePage from '@/components/ResourcePage';
import { session } from '@/lib/api';

export default function InsurancesPage() {
  const role = session.user()?.role;
  return (
    <ResourcePage
      title="Convênios"
      endpoint="/health-insurances"
      newLabel="Novo convênio"
      canWrite={role === 'ADMIN' || role === 'FINANCEIRO'}
      canToggle={role === 'ADMIN'}
      columns={[
        { label: 'Nome', render: (r) => r.name },
        { label: 'Registro ANS', render: (r) => r.ansCode ?? '—' },
      ]}
      fields={[
        { name: 'name', label: 'Nome', required: true },
        { name: 'ansCode', label: 'Registro ANS' },
      ]}
      extraActions={(r) => <Link className="btn secondary sm" href={`/health-insurances/${r.id}`}>Tabela de preços</Link>}
    />
  );
}
