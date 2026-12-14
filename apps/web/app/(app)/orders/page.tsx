'use client';
import { ORDER_STATUS_LABELS } from '@rmlab/shared';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, session } from '@/lib/api';
import { brl, dateTimeBR } from '@/lib/format';
import { ErrorBox, Pager, StatusBadge } from '@/components/ui';

export default function OrdersPage() {
  const role = session.user()?.role;
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const s = new URLSearchParams(window.location.search).get('status');
    if (s) setStatus(s);
  }, []);

  const load = useCallback(async () => {
    try {
      const r = await api(`/orders?page=${page}&pageSize=20&q=${encodeURIComponent(q)}&status=${status}`);
      setRows(r.data);
      setTotal(r.total);
      setError(null);
    } catch (e) {
      setError((e as ApiError).detail);
    }
  }, [page, q, status]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <div>
      <div className="row between" style={{ marginBottom: 12 }}>
        <h1 style={{ margin: 0 }}>Pedidos</h1>
        {(role === 'ADMIN' || role === 'ATENDENTE') && <Link href="/orders/new" className="btn">Novo pedido</Link>}
      </div>
      <div className="row" style={{ marginBottom: 12 }}>
        <input className="search" placeholder="Nº do pedido ou nome do paciente…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <select style={{ width: 200 }} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">Todos os status</option>
          {Object.entries(ORDER_STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
      <ErrorBox message={error} />
      <div className="table-wrap">
        <table>
          <thead><tr><th>Nº</th><th>Data</th><th>Paciente</th><th>Exames</th><th>Total</th><th>Status</th><th /></tr></thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.id}>
                <td>{o.number}</td><td>{dateTimeBR(o.createdAt)}</td><td>{o.patient.name}</td>
                <td>{o._count.items}</td><td>{brl(o.total)}</td><td><StatusBadge status={o.status} /></td>
                <td className="right"><Link className="btn secondary sm" href={`/orders/${o.id}`}>Abrir</Link></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={7} className="muted">Nenhum pedido.</td></tr>}
          </tbody>
        </table>
      </div>
      <Pager page={page} pageSize={20} total={total} onChange={setPage} />
    </div>
  );
}
