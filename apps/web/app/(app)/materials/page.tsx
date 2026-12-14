'use client';
import ResourcePage from '@/components/ResourcePage';
import { session } from '@/lib/api';

export default function MaterialsPage() {
  const role = session.user()?.role;
  return (
    <ResourcePage
      title="Materiais biológicos"
      endpoint="/materials"
      newLabel="Novo material"
      canWrite={role === 'ADMIN' || role === 'ANALISTA'}
      canToggle={role === 'ADMIN'}
      columns={[{ label: 'Nome', render: (r) => r.name }]}
      fields={[{ name: 'name', label: 'Nome (ex.: Sangue, Urina, Fezes)', required: true, full: true }]}
    />
  );
}
