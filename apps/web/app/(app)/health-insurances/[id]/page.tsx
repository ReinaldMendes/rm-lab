'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, ApiError, session } from '@/lib/api';
import { brl } from '@/lib/format';
import { ErrorBox } from '@/components/ui';

async function loadAllExams() {
  const all: any[] = [];
  for (let page = 1; page < 50; page++) {
    const r = await api(`/exams?active=true&page=${page}&pageSize=100`);
    all.push(...r.data);
    if (all.length >= r.total) break;
  }
  return all;
}

export default function InsurancePricesPage() {
  const { id } = useParams<{ id: string }>();
  const role = session.user()?.role;
  const canWrite = role === 'ADMIN' || role === 'FINANCEIRO';
  const [insurance, setInsurance] = useState<any>(null);
  const [exams, setExams] = useState<any[]>([]);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [p, e] = await Promise.all([api(`/health-insurances/${id}/prices`), loadAllExams()]);
        setInsurance(p.insurance);
        setExams(e);
        setPrices(Object.fromEntries(p.prices.map((x: any) => [x.examId, String(Number(x.price))])));
      } catch (err) {
        setError((err as ApiError).detail);
      }
    })();
  }, [id]);

  async function save() {
    setError(null);
    setSaved(false);
    try {
      const list = Object.entries(prices)
        .filter(([, v]) => v !== '')
        .map(([examId, price]) => ({ examId, price: price.replace(',', '.') }));
      await api(`/health-insurances/${id}/prices`, { method: 'PUT', body: { prices: list } });
      setSaved(true);
    } catch (err) {
      setError((err as ApiError).detail);
    }
  }

  return (
    <div>
      <div className="row between" style={{ marginBottom: 12 }}>
        <h1 style={{ margin: 0 }}>Tabela de preços — {insurance?.name ?? '…'}</h1>
        <Link href="/health-insurances" className="btn secondary">Voltar</Link>
      </div>
      <p className="muted">Exames sem preço preenchido não podem ser vendidos neste convênio.</p>
      <ErrorBox message={error} />
      {saved && <div className="notice">Tabela salva.</div>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Código</th><th>Exame</th><th>Preço particular</th><th>Preço no convênio</th></tr></thead>
          <tbody>
            {exams.map((e) => (
              <tr key={e.id}>
                <td>{e.code}</td>
                <td>{e.name}</td>
                <td>{brl(e.basePrice)}</td>
                <td style={{ width: 180 }}>
                  <input disabled={!canWrite} inputMode="decimal" value={prices[e.id] ?? ''} onChange={(ev) => setPrices({ ...prices, [e.id]: ev.target.value })} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canWrite && <button className="btn" style={{ marginTop: 12 }} onClick={save}>Salvar tabela</button>}
    </div>
  );
}
