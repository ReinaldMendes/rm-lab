'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { dateTimeBR } from '@/lib/format';
import { ErrorBox, Pager } from '@/components/ui';

const ENTITIES = ['', 'Patient', 'Order', 'OrderItem', 'Report', 'Budget', 'Exam', 'User', 'HealthInsurance'];

export default function AuditPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [entity, setEntity] = useState('');
  const [action, setAction] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api(`/audit?page=${page}&pageSize=30&entity=${entity}&action=${action}`);
      setRows(r.data);
      setTotal(r.total);
      setError(null);
    } catch (e) {
      setError((e as ApiError).detail);
    }
  }, [page, entity, action]);
  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <h1>Auditoria</h1>
      <p className="muted">Registro somente-leitura de acessos e alterações (inclui leituras de dados de pacientes e laudos).</p>
      <div className="row" style={{ marginBottom: 12 }}>
        <select style={{ width: 200 }} value={entity} onChange={(e) => { setEntity(e.target.value); setPage(1); }}>
          {ENTITIES.map((x) => <option key={x} value={x}>{x || 'Todas as entidades'}</option>)}
        </select>
        <input style={{ width: 200 }} placeholder="Ação (ex.: RELEASE)" value={action} onChange={(e) => { setAction(e.target.value.toUpperCase()); setPage(1); }} />
      </div>
      <ErrorBox message={error} />
      <div className="table-wrap">
        <table>
          <thead><tr><th>Data</th><th>Usuário</th><th>Ação</th><th>Entidade</th><th>Registro</th><th>IP</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{dateTimeBR(r.createdAt)}</td><td>{r.userName ?? '—'}</td><td>{r.action}</td>
                <td>{r.entity}</td><td className="muted">{r.entityId?.slice(0, 8) ?? '—'}</td><td className="muted">{r.ip ?? '—'}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={6} className="muted">Sem registros.</td></tr>}
          </tbody>
        </table>
      </div>
      <Pager page={page} pageSize={30} total={total} onChange={setPage} />
    </div>
  );
}
