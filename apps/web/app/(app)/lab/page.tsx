'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { dateTimeBR } from '@/lib/format';
import { ErrorBox, StatusBadge } from '@/components/ui';

export default function LabWorklistPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const s = new URLSearchParams(window.location.search).get('status');
    if (s) setStatus(s);
  }, []);

  const load = useCallback(async () => {
    try {
      setRows((await api(`/lab/worklist?status=${status}`)).data);
      setError(null);
    } catch (e) {
      setError((e as ApiError).detail);
    }
  }, [status]);
  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <div className="row between" style={{ marginBottom: 12 }}>
        <h1 style={{ margin: 0 }}>Bancada</h1>
        <select style={{ width: 240 }} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Todos pendentes</option>
          <option value="COLLECTED">Aguardando resultado</option>
          <option value="RESULTED">Aguardando liberação</option>
        </select>
      </div>
      <ErrorBox message={error} />
      <div className="table-wrap">
        <table>
          <thead><tr><th>Amostra</th><th>Pedido</th><th>Paciente</th><th>Exame</th><th>Pedido em</th><th>Status</th><th /></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.sample?.barcode ?? '—'}</td><td>{r.order.number}</td><td>{r.order.patient.name}</td>
                <td>{r.exam.code} — {r.exam.name}</td><td>{dateTimeBR(r.order.createdAt)}</td>
                <td><StatusBadge status={r.status} kind="item" /></td>
                <td className="right"><Link className="btn sm" href={`/lab/${r.id}`}>Abrir</Link></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={7} className="muted">Nada pendente na bancada.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
