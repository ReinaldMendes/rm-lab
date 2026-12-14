'use client';
import { FLAG_LABELS, SEX_LABELS } from '@rmlab/shared';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, session } from '@/lib/api';
import { ErrorBox, StatusBadge } from '@/components/ui';

export default function ResultEntryPage() {
  const { id } = useParams<{ id: string }>();
  const role = session.user()?.role;
  const canEdit = role === 'ADMIN' || role === 'ANALISTA';
  const [item, setItem] = useState<any>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api(`/lab/items/${id}`);
      setItem(r);
      setValues(Object.fromEntries(r.analytes.map((a: any) => [a.id, a.value ?? ''])));
      setError(null);
    } catch (e) {
      setError((e as ApiError).detail);
    }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const payload = () => ({
    results: Object.entries(values).filter(([, v]) => v.trim() !== '').map(([analyteId, value]) => ({ analyteId, value })),
  });

  async function run(action: () => Promise<void>, ok: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      await load();
      setNotice(ok);
    } catch (e) {
      setError((e as ApiError).detail);
    } finally {
      setBusy(false);
    }
  }

  const save = () => run(async () => { await api(`/lab/items/${id}/results`, { method: 'PUT', body: payload() }); }, 'Resultados salvos.');
  const release = () =>
    run(async () => {
      await api(`/lab/items/${id}/results`, { method: 'PUT', body: payload() });
      await api(`/lab/items/${id}/release`, { method: 'POST' });
    }, 'Laudo liberado.');
  const reopen = () => {
    const reason = window.prompt('Motivo da retificação (mín. 5 caracteres):');
    if (reason) run(async () => { await api(`/lab/items/${id}/reopen`, { method: 'POST', body: { reason } }); }, 'Item reaberto para retificação.');
  };

  if (!item) return <ErrorBox message={error} />;
  const locked = item.status === 'RELEASED';

  return (
    <div>
      <div className="row between" style={{ marginBottom: 12 }}>
        <h1 style={{ margin: 0 }}>{item.exam.name} <StatusBadge status={item.status} kind="item" /></h1>
        <Link href="/lab" className="btn secondary">Voltar à bancada</Link>
      </div>
      <div className="card">
        <strong>{item.patient.name}</strong>
        <span className="muted"> · {item.patient.sex ? SEX_LABELS[item.patient.sex as keyof typeof SEX_LABELS] : 'Sexo não informado'}
          {item.patient.age != null ? ` · ${item.patient.age} anos` : ''} · Pedido {item.order.number}
          {item.sample ? ` · Amostra ${item.sample}` : ''}{item.exam.material ? ` · ${item.exam.material}` : ''}</span>
      </div>
      <ErrorBox message={error} />
      {notice && <div className="notice">{notice}</div>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Analito</th><th style={{ width: 200 }}>Resultado</th><th>Unidade</th><th>Referência</th><th>Indicação</th></tr></thead>
          <tbody>
            {item.analytes.map((a: any) => (
              <tr key={a.id}>
                <td>{a.name}</td>
                <td><input disabled={!canEdit || locked} value={values[a.id] ?? ''} onChange={(e) => setValues({ ...values, [a.id]: e.target.value })} /></td>
                <td>{a.unit ?? ''}</td>
                <td>{a.reference || <span className="muted">—</span>}</td>
                <td className={a.flag ? `flag-${a.flag}` : ''}>{a.flag ? FLAG_LABELS[a.flag] : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        {canEdit && !locked && <button className="btn secondary" disabled={busy} onClick={save}>Salvar resultados</button>}
        {canEdit && !locked && <button className="btn" disabled={busy} onClick={release}>Salvar e liberar laudo</button>}
        {canEdit && locked && <button className="btn danger" disabled={busy} onClick={reopen}>Reabrir para retificação</button>}
        {locked && <Link className="btn secondary" href={`/lab/${id}/report`}>Ver laudo</Link>}
      </div>
      {!locked && <p className="muted">A liberação exige que o seu usuário tenha o registro profissional (conselho e número) cadastrado e fica registrada na auditoria.</p>}
    </div>
  );
}
