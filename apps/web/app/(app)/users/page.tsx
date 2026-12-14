'use client';
import { COUNCIL_TYPES, ROLE_LABELS, TENANT_ROLES } from '@rmlab/shared';
import ResourcePage from '@/components/ResourcePage';
import { session } from '@/lib/api';

export default function UsersPage() {
  const role = session.user()?.role;
  return (
    <ResourcePage
      title="Usuários"
      endpoint="/users"
      newLabel="Novo usuário"
      canWrite={role === 'ADMIN'}
      canToggle={role === 'ADMIN'}
      columns={[
        { label: 'Nome', render: (r) => r.name },
        { label: 'E-mail', render: (r) => r.email },
        { label: 'Perfil', render: (r) => ROLE_LABELS[r.role as keyof typeof ROLE_LABELS] },
        { label: 'Registro profissional', render: (r) => (r.councilType ? `${r.councilType} ${r.councilNumber}${r.councilState ? '/' + r.councilState : ''}` : '—') },
      ]}
      fields={[
        { name: 'name', label: 'Nome', required: true, full: true },
        { name: 'email', label: 'E-mail', type: 'email', required: true },
        { name: 'password', label: 'Senha (em branco mantém a atual)', type: 'password' },
        { name: 'role', label: 'Perfil', type: 'select', required: true, options: TENANT_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] })) },
        { name: 'councilType', label: 'Conselho (necessário p/ liberar laudos)', type: 'select', options: COUNCIL_TYPES.map((c) => ({ value: c, label: c })) },
        { name: 'councilNumber', label: 'Nº do registro' },
        { name: 'councilState', label: 'UF do registro' },
      ]}
    />
  );
}
