'use client';
import ResourcePage from '@/components/ResourcePage';
import { session } from '@/lib/api';

export default function TenantsPage() {
  const role = session.user()?.role;
  const isSuper = role === 'SUPER_ADMIN';
  return (
    <ResourcePage
      title="Laboratórios"
      endpoint="/tenants"
      newLabel="Novo laboratório"
      canWrite={isSuper}
      canToggle={isSuper}
      canEdit={false}
      columns={[
        { label: 'Nome', render: (r) => r.name },
        { label: 'Identificador', render: (r) => r.slug },
        { label: 'CNPJ', render: (r) => r.cnpj ?? '—' },
      ]}
      fields={[
        { name: 'name', label: 'Nome do laboratório', required: true, full: true },
        { name: 'cnpj', label: 'CNPJ' },
        { name: 'slug', label: 'Identificador (ex.: lab-central)', required: true },
        { name: 'adminName', label: 'Nome do administrador', required: true },
        { name: 'adminEmail', label: 'E-mail do administrador', type: 'email', required: true },
        { name: 'adminPassword', label: 'Senha inicial (mín. 8)', type: 'password', required: true },
      ]}
    />
  );
}
