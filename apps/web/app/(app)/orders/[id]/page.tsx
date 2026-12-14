'use client';
import { PAYMENT_LABELS, PAYMENT_METHODS } from '@rmlab/shared';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, session } from '@/lib/api';
import { brl, cpfMask, dateBR, dateTimeBR } from '@/lib/format';
import { ErrorBox, StatusBadge } from '@/components/ui';

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const role = session.user()?.role;
  const [o, setO] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [method, setMethod] = useState('PIX');
  const [amount, setAmount] = useState('');

  const load = useCallback(async () => {
    try {
      setO(await api(`/orders/${id}`));
      setError(null);
    } catch (e) {
      setError((e as ApiError).detail);
    }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function run(fn: () => Promise<unknown>) {
    try {
      await fn();
      await load();
    } catch (e) {
      setError((e as ApiError).detail);
    }
  }

  if (!o) return <ErrorBox message={error} />;
  const canSell = role === 'ADMIN' || role === 'ATENDENTE';
  const canPay = canSell || role === 'FINANCEIRO';
  const canLab = role === 'ADMIN' || role === 'ANALISTA';
  const canReport = canLab || role === 'ATENDENTE';

  return (
    <div>
      <div className="row between" style={{ marginBottom: 12 }}>
        <h1 style={{ margin: 0 }}>Pedido nº {o.number} <StatusBadge status={o.status} /></h1>
        <div className="row">
          {o.status === 'AWAITING_COLLECTION' && (role === 'ADMIN' || role === 'ATENDENTE' || role === 'ANALISTA') && (
            <button className="btn" onClick={() => run(() => api(`/orders/${id}/collect`, { method: 'POST' }))}>Registrar coleta</button>
          )}
          {role === 'ADMIN' && o.status !== 'CANCELLED' && (
            <button className="btn danger" onClick={() => {
              const reason = window.prompt('Motivo do cancelamento (mín. 5 caracteres):');
              if (reason) run(() => api(`/orders/${id}/cancel`, { method: 'POST', body: { reason } }));
            }}>Cancelar pedido</button>
          )}
          <Link href="/orders" className="btn secondary">Voltar</Link>
        </div>
      </div>
      <ErrorBox message={error} />

      <div className="card">
        <div className="form-grid">
          <div><div className="muted">Paciente</div><strong>{o.patient.name}</strong> · CPF {cpfMask(o.patient.cpf)} · Nasc. {dateBR(o.patient.birthDate)}</div>
          <div><div className="muted">Solicitante</div>{o.requester ? `${o.requester.name} (${o.requester.councilType} ${o.requester.councilNumber}/${o.requester.councilState})` : '—'}</div>
          <div><div className="muted">Convênio</div>{o.healthInsurance?.name ?? 'Particular'}</div>
          <div><div className="muted">Criado em</div>{dateTimeBR(o.createdAt)}</div>
        </div>
        {o.cancelReason && <p className="muted">Motivo do cancelamento: {o.cancelReason}</p>}
        {o.notes && <p className="muted">Obs.: {o.notes}</p>}
      </div>

      <h2>Exames</h2>
      <div className="table-wrap" style={{ marginBottom: 16 }}>
        <table>
          <thead><tr><th>Exame</th><th>Material</th><th>Amostra</th><th>Preço</th><th>Status</th><th /></tr></thead>
          <tbody>
            {o.items.map((i: any) => (
              <tr key={i.id}>
                <td>{i.exam.code} — {i.exam.name}</td>
                <td>{i.exam.material?.name ?? '—'}</td>
                <td>{i.sample?.barcode ?? '—'}</td>
                <td>{brl(i.price)}</td>
                <td><StatusBadge status={i.status} kind="item" /></td>
                <td className="right">
                  <div className="row" style={{ justifyContent: 'flex-end' }}>
                    {canLab && ['COLLECTED', 'RESULTED'].includes(i.status) && <Link className="btn secondary sm" href={`/lab/${i.id}`}>Resultados</Link>}
                    {canReport && i.status === 'RELEASED' && <Link className="btn secondary sm" href={`/lab/${i.id}/report`}>Laudo</Link>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>
        <div className="card">
          <h2>Valores</h2>
          <div className="row between"><span>Subtotal</span><span>{brl(o.subtotal)}</span></div>
          <div className="row between"><span>Desconto</span><span>- {brl(o.discount)}</span></div>
          <div className="row between"><strong>Total</strong><strong>{brl(o.total)}</strong></div>
          <div className="row between"><span>Pago</span><span>{brl(o.paidTotal)}</span></div>
          <div className="row between"><strong>Saldo</strong><strong>{brl(o.balance)}</strong></div>
        </div>
        <div className="card">
          <h2>Pagamentos</h2>
          {o.payments.length === 0 && <p className="muted">Nenhum pagamento registrado.</p>}
          {o.payments.map((p: any) => (
            <div className="row between" key={p.id}><span>{dateTimeBR(p.paidAt)} · {PAYMENT_LABELS[p.method as keyof typeof PAYMENT_LABELS]}</span><span>{brl(p.amount)}</span></div>
          ))}
          {canPay && o.status !== 'CANCELLED' && Number(o.balance) > 0 && (
            <form className="row" style={{ marginTop: 12 }} onSubmit={(e) => {
              e.preventDefault();
              run(async () => { await api(`/orders/${id}/payments`, { method: 'POST', body: { method, amount: amount.replace(',', '.') } }); setAmount(''); });
            }}>
              <select style={{ width: 150 }} value={method} onChange={(e) => setMethod(e.target.value)}>
                {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_LABELS[m]}</option>)}
              </select>
              <input style={{ width: 110 }} inputMode="decimal" placeholder="Valor" value={amount} onChange={(e) => setAmount(e.target.value)} required />
              <button className="btn">Registrar</button>
              <button type="button" className="btn secondary" onClick={() => setAmount(String(Number(o.balance)))}>Saldo total</button>
            </form>
          )}
        </div>
      </div>
      {canSell && o.samples.length > 0 && (
        <div className="card">
          <h2>Amostras coletadas</h2>
          {o.samples.map((s: any) => <div key={s.id}>{s.barcode} · {s.material?.name ?? 'Sem material'} · {dateTimeBR(s.collectedAt)}</div>)}
        </div>
      )}
    </div>
  );
}
