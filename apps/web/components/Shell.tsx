'use client';
import { ROLE_LABELS, type Role } from '@rmlab/shared';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { session, type SessionUser } from '@/lib/api';

type Item = { href: string; label: string; roles: Role[] } | { sep: string };
const ALL: Role[] = ['ADMIN', 'ATENDENTE', 'ANALISTA', 'FINANCEIRO'];

const NAV: Item[] = [
  { href: '/', label: 'Painel', roles: ALL },
  { sep: 'Atendimento' },
  { href: '/budgets', label: 'Orçamentos', roles: ['ADMIN', 'ATENDENTE', 'FINANCEIRO'] },
  { href: '/orders', label: 'Pedidos', roles: ALL },
  { sep: 'Laboratório' },
  { href: '/lab', label: 'Bancada', roles: ['ADMIN', 'ANALISTA'] },
  { sep: 'Cadastros' },
  { href: '/patients', label: 'Pacientes', roles: ALL },
  { href: '/requesters', label: 'Solicitantes', roles: ALL },
  { href: '/exams', label: 'Exames', roles: ALL },
  { href: '/materials', label: 'Materiais', roles: ALL },
  { href: '/health-insurances', label: 'Convênios', roles: ALL },
  { sep: 'Administração' },
  { href: '/users', label: 'Usuários', roles: ['ADMIN'] },
  { href: '/audit', label: 'Auditoria', roles: ['ADMIN'] },
  { href: '/tenants', label: 'Laboratórios', roles: ['SUPER_ADMIN'] },
];

export default function Shell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const u = session.user();
    if (!session.token() || !u) {
      router.replace('/login');
      return;
    }
    setUser(u);
    setReady(true);
  }, [router]);

  if (!ready || !user) return null;

  const visible = NAV.filter((n, i) => {
    if ('sep' in n) {
      // mostra o separador só se houver item visível até o próximo separador
      for (let j = i + 1; j < NAV.length; j++) {
        const m = NAV[j];
        if ('sep' in m) break;
        if (m.roles.includes(user.role)) return true;
      }
      return false;
    }
    return n.roles.includes(user.role);
  });

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">RM Lab</div>
        <div className="tenant">{user.tenant?.name ?? 'Administração da plataforma'}</div>
        {visible.map((n, i) =>
          'sep' in n ? (
            <div className="sep" key={i}>{n.sep}</div>
          ) : (
            <Link key={n.href} href={n.href} className={n.href === '/' ? (path === '/' ? 'active' : '') : path.startsWith(n.href) ? 'active' : ''}>
              {n.label}
            </Link>
          ),
        )}
        <div className="user">
          {user.name}<br />
          <span style={{ opacity: 0.7 }}>{ROLE_LABELS[user.role]}</span><br />
          <a href="#" onClick={(e) => { e.preventDefault(); session.clear(); router.replace('/login'); }} style={{ padding: 0, display: 'inline', marginTop: 6 }}>Sair</a>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
