'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { brl, cpfMask } from '@/lib/format';
import { ErrorBox } from './ui';

type Exam = { id: string; code: string; name: string };

/** Formulário compartilhado de orçamento e pedido. */
export default function OrderForm({ mode }: { mode: 'order' | 'budget' }) {
  const router = useRouter();
  const [patientQ, setPatientQ] = useState('');
  const [patientResults, setPatientResults] = useState<any[]>([]);
  const [patient, setPatient] = useState<any>(null);
  const [requesters, setRequesters] = useState<any[]>([]);
  const [insurances, setInsurances] = useState<any[]>([]);
  const [requesterId, setRequesterId] = useState('');
  const [insuranceId, setInsuranceId] = useState('');
  const [examQ, setExamQ] = useState('');
  const [examResults, setExamResults] = useState<any[]>([]);
  const [selected, setSelected] = useState<Exam[]>([]);
  const [discount, setDiscount] = useState('0');
  const [notes, setNotes] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [preview, setPreview] = useState<any>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api('/requesters?active=true&pageSize=100').then((r) => setRequesters(r.data)).catch(() => undefined);
    api('/health-insurances?active=true&pageSize=100').then((r) => setInsurances(r.data)).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (patient || patientQ.trim().length < 2) { setPatientResults([]); return; }
    const t = setTimeout(() => api(`/patients?active=true&pageSize=8&q=${encodeURIComponent(patientQ)}`).then((r) => setPatientResults(r.data)).catch(() => undefined), 250);
    return () => clearTimeout(t);
  }, [patientQ, patient]);

  useEffect(() => {
    if (examQ.trim().length < 1) { setExamResults([]); return; }
    const t = setTimeout(() => api(`/exams?active=true&pageSize=8&q=${encodeURIComponent(examQ)}`).then((r) => setExamResults(r.data)).catch(() => undefined), 250);
    return () => clearTimeout(t);
  }, [examQ]);

  useEffect(() => {
    if (selected.length === 0) { setPreview(null); setPreviewError(null); return; }
    api('/pricing/preview', { method: 'POST', body: { examIds: selected.map((s) => s.id), healthInsuranceId: insuranceId } })
      .then((r) => { setPreview(r); setPreviewError(null); })
      .catch((e: ApiError) => { setPreview(null); setPreviewError(e.detail); });
  }, [selected, insuranceId]);

  const subtotal = Number(preview?.subtotal ?? 0);
  const total = Math.max(0, subtotal - Number(discount.replace(',', '.') || 0));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!patient) { setError('Selecione o paciente'); return; }
    setSaving(true);
    setError(null);
    try {
      const body: any = {
        patientId: patient.id, requesterId, healthInsuranceId: insuranceId,
        discount: discount.replace(',', '.') || 0, notes, examIds: selected.map((s) => s.id),
      };
      if (mode === 'budget') body.validUntil = validUntil;
      const r = await api(mode === 'order' ? '/orders' : '/budgets', { method: 'POST', body });
      router.push(mode === 'order' ? `/orders/${r.id}` : '/budgets');
    } catch (err) {
      setError((err as ApiError).detail);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <h1>{mode === 'order' ? 'Novo pedido' : 'Novo orçamento'}</h1>
      <ErrorBox message={error} />

      <div className="card">
        <h2>Paciente</h2>
        {patient ? (
          <div className="row between">
            <div><strong>{patient.name}</strong> <span className="muted">· CPF {cpfMask(patient.cpf)}</span></div>
            <button type="button" className="btn secondary sm" onClick={() => { setPatient(null); setPatientQ(''); }}>Trocar</button>
          </div>
        ) : (
          <>
            <input placeholder="Digite nome, CPF ou telefone…" value={patientQ} onChange={(e) => setPatientQ(e.target.value)} />
            {patientResults.length > 0 && (
              <div className="pick-list">
                {patientResults.map((p) => <div key={p.id} onClick={() => setPatient(p)}>{p.name} <span className="muted">{cpfMask(p.cpf)}</span></div>)}
              </div>
            )}
            <p className="muted" style={{ marginBottom: 0 }}>Paciente novo? Cadastre antes em Pacientes.</p>
          </>
        )}
      </div>

      <div className="card">
        <div className="form-grid">
          <div className="field">
            <label>Médico solicitante</label>
            <select value={requesterId} onChange={(e) => setRequesterId(e.target.value)}>
              <option value="">— Sem solicitante —</option>
              {requesters.map((r) => <option key={r.id} value={r.id}>{r.name} ({r.councilType} {r.councilNumber}/{r.councilState})</option>)}
            </select>
          </div>
          <div className="field">
            <label>Convênio</label>
            <select value={insuranceId} onChange={(e) => setInsuranceId(e.target.value)}>
              <option value="">Particular</option>
              {insurances.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="card">
        <h2>Exames</h2>
        <input placeholder="Buscar exame por nome ou código…" value={examQ} onChange={(e) => setExamQ(e.target.value)} />
        {examResults.length > 0 && (
          <div className="pick-list">
            {examResults.filter((x) => !selected.some((s) => s.id === x.id)).map((x) => (
              <div key={x.id} onClick={() => { setSelected([...selected, { id: x.id, code: x.code, name: x.name }]); setExamQ(''); }}>
                {x.code} — {x.name} <span className="muted">{brl(x.basePrice)}</span>
              </div>
            ))}
          </div>
        )}
        <div className="chips">
          {selected.map((s) => (
            <span className="chip" key={s.id}>{s.code} — {s.name}<button type="button" onClick={() => setSelected(selected.filter((x) => x.id !== s.id))}>×</button></span>
          ))}
        </div>
        <ErrorBox message={previewError} />
        {preview && (
          <table>
            <thead><tr><th>Exame</th><th className="right">Preço</th></tr></thead>
            <tbody>
              {preview.items.map((i: any) => <tr key={i.examId}><td>{i.code} — {i.name}</td><td className="right">{brl(i.price)}</td></tr>)}
            </tbody>
          </table>
        )}
      </div>

      <div className="card">
        <div className="form-grid">
          <div className="field"><label>Desconto (R$)</label><input inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} /></div>
          {mode === 'budget' && <div className="field"><label>Válido até</label><input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} /></div>}
          <div className="field full"><label>Observações</label><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
        </div>
        <div className="row between">
          <div>Subtotal {brl(subtotal)} · <strong>Total {brl(total)}</strong></div>
          <button className="btn" disabled={saving || selected.length === 0 || Boolean(previewError)}>{saving ? 'Salvando…' : mode === 'order' ? 'Criar pedido' : 'Criar orçamento'}</button>
        </div>
      </div>
    </form>
  );
}
