'use client';
import { BUDGET_STATUS_LABELS } from '@rmlab/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, session } from '@/lib/api';
import { brl, dateBR, dateTimeBR } from '@/lib/format';
import { ErrorBox, Pager, StatusBadge } from '@/components/ui';

export default function BudgetsPage() {
  const router = useRouter();
  const role = session.user()?.role;
  const canWrite = role === 'ADMIN' || role === 'ATENDENTE';
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api(`/budgets?page=${page}&pageSize=20&q=${encodeURIComponent(q)}&status=${status}`);
      setRows(r.data);
      setTotal(r.total);
      setError(null);
    } catch (e) {
      setError((e as ApiError).detail);
    }
  }, [page, q, status]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  async function approve(id: string) {
    try {
      const order = await api(`/budgets/${id}/approve`, { method: 'POST' });
      router.push(`/orders/${order.id}`);
    } catch (e) {
      setError((e as ApiError).detail);
    }
  }
  async function cancel(id: string) {
    const reason = window.prompt('Motivo do cancelamento (mín. 5 caracteres):');
    if (!reason) return;
    try {
      await api(`/budgets/${id}/cancel`, { method: 'POST', body: { reason } });
      await load();
    } catch (e) {
      setError((e as ApiError).detail);
    }
  }

  return (
    <div>
      <div className="row between" style={{ marginBottom: 12 }}>
        <h1 style={{ margin: 0 }}>Orçamentos</h1>
        {canWrite && <Link href="/budgets/new" className="btn">Novo orçamento</Link>}
      </div>
      <div className="row" style={{ marginBottom: 12 }}>
        <input className="search" placeholder="Nome do paciente…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <select style={{ width: 220 }} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">Todos os status</option>
          {Object.entries(BUDGET_STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
      <ErrorBox message={error} />
      <div className="table-wrap">
        <table>
          <thead><tr><th>Nº</th><th>Data</th><th>Paciente</th><th>Exames</th><th>Total</th><th>Validade</th><th>Status</th><th /></tr></thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.id}>
                <td>{b.number}</td><td>{dateTimeBR(b.createdAt)}</td><td>{b.patient.name}</td><td>{b._count.items}</td>
                <td>{brl(b.total)}</td><td>{dateBR(b.validUntil)}</td><td><StatusBadge status={b.status} kind="budget" /></td>
                <td className="right">
                  {canWrite && b.status === 'OPEN' && (
                    <div className="row" style={{ justifyContent: 'flex-end' }}>
                      <button className="btn sm" onClick={() => approve(b.id)}>Aprovar → pedido</button>
                      <button className="btn secondary sm" onClick={() => cancel(b.id)}>Cancelar</button>
                    </div>
                  )}
                  {b.orderId && <Link className="btn secondary sm" href={`/orders/${b.orderId}`}>Ver pedido</Link>}
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={8} className="muted">Nenhum orçamento.</td></tr>}
          </tbody>
        </table>
      </div>
      <Pager page={page} pageSize={20} total={total} onChange={setPage} />
    </div>
  );
}
