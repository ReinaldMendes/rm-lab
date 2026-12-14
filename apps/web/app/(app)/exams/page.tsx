'use client';
import { SEXES, SEX_LABELS } from '@rmlab/shared';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, session } from '@/lib/api';
import { brl } from '@/lib/format';
import { ErrorBox, Modal, Pager } from '@/components/ui';

type Range = { sex: string; ageMinYears: string; ageMaxYears: string; min: string; max: string; text: string };
type Analyte = { name: string; unit: string; valueType: 'NUMERIC' | 'TEXT'; ranges: Range[] };
type Form = { code: string; name: string; materialId: string; preparation: string; deadlineDays: string; basePrice: string; analytes: Analyte[] };

const emptyRange = (): Range => ({ sex: '', ageMinYears: '', ageMaxYears: '', min: '', max: '', text: '' });
const emptyAnalyte = (): Analyte => ({ name: '', unit: '', valueType: 'NUMERIC', ranges: [emptyRange()] });
const emptyForm = (): Form => ({ code: '', name: '', materialId: '', preparation: '', deadlineDays: '1', basePrice: '', analytes: [emptyAnalyte()] });
const str = (v: unknown) => (v === null || v === undefined ? '' : String(Number.isNaN(Number(v)) ? v : v));

export default function ExamsPage() {
  const role = session.user()?.role;
  const canWrite = role === 'ADMIN' || role === 'ANALISTA';
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [materials, setMaterials] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | 'new' | null>(null);
  const [form, setForm] = useState<Form>(emptyForm());
  const [editAnalytes, setEditAnalytes] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api(`/exams?page=${page}&pageSize=20&q=${encodeURIComponent(q)}`);
      setRows(r.data);
      setTotal(r.total);
      setError(null);
    } catch (e) {
      setError((e as ApiError).detail);
    }
  }, [page, q]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);
  useEffect(() => {
    api('/materials?active=true&pageSize=100').then((r) => setMaterials(r.data)).catch(() => undefined);
  }, []);

  async function open(id: string | 'new') {
    setError(null);
    if (id === 'new') {
      setForm(emptyForm());
      setEditAnalytes(true);
      setEditingId('new');
      return;
    }
    try {
      const e = await api(`/exams/${id}`);
      setForm({
        code: e.code, name: e.name, materialId: e.materialId ?? '', preparation: e.preparation ?? '',
        deadlineDays: String(e.deadlineDays), basePrice: str(e.basePrice),
        analytes: e.analytes.map((a: any) => ({
          name: a.name, unit: a.unit ?? '', valueType: a.valueType,
          ranges: a.ranges.map((r: any) => ({
            sex: r.sex ?? '', ageMinYears: str(r.ageMinYears), ageMaxYears: str(r.ageMaxYears),
            min: str(r.min), max: str(r.max), text: r.text ?? '',
          })),
        })),
      });
      setEditAnalytes(false);
      setEditingId(id);
    } catch (err) {
      setError((err as ApiError).detail);
    }
  }

  async function save(ev: React.FormEvent) {
    ev.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const body: any = { ...form, materialId: form.materialId };
      if (editingId !== 'new' && !editAnalytes) delete body.analytes;
      await api(editingId === 'new' ? '/exams' : `/exams/${editingId}`, { method: editingId === 'new' ? 'POST' : 'PUT', body });
      setEditingId(null);
      await load();
    } catch (err) {
      setError((err as ApiError).detail);
    } finally {
      setSaving(false);
    }
  }

  async function toggle(r: any) {
    try {
      await api(`/exams/${r.id}/active`, { method: 'PATCH', body: { active: !r.active } });
      await load();
    } catch (e) {
      setError((e as ApiError).detail);
    }
  }

  const setAnalyte = (i: number, patch: Partial<Analyte>) =>
    setForm({ ...form, analytes: form.analytes.map((a, idx) => (idx === i ? { ...a, ...patch } : a)) });
  const setRange = (i: number, j: number, patch: Partial<Range>) =>
    setAnalyte(i, { ranges: form.analytes[i].ranges.map((r, idx) => (idx === j ? { ...r, ...patch } : r)) });

  return (
    <div>
      <div className="row between" style={{ marginBottom: 12 }}>
        <h1 style={{ margin: 0 }}>Exames</h1>
        {canWrite && <button className="btn" onClick={() => open('new')}>Novo exame</button>}
      </div>
      <div className="row" style={{ marginBottom: 12 }}>
        <input className="search" placeholder="Buscar por nome ou código…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
      </div>
      {!editingId && <ErrorBox message={error} />}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Código</th><th>Nome</th><th>Material</th><th>Prazo</th><th>Preço</th><th>Situação</th><th /></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.code}</td><td>{r.name}</td><td>{r.material?.name ?? '—'}</td>
                <td>{r.deadlineDays} dia(s)</td><td>{brl(r.basePrice)}</td>
                <td><span className={`badge ${r.active ? 'ok' : 'danger'}`}>{r.active ? 'Ativo' : 'Inativo'}</span></td>
                <td className="right">
                  <div className="row" style={{ justifyContent: 'flex-end' }}>
                    {canWrite && <button className="btn secondary sm" onClick={() => open(r.id)}>Editar</button>}
                    {role === 'ADMIN' && <button className="btn secondary sm" onClick={() => toggle(r)}>{r.active ? 'Desativar' : 'Ativar'}</button>}
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={7} className="muted">Nenhum exame.</td></tr>}
          </tbody>
        </table>
      </div>
      <Pager page={page} pageSize={20} total={total} onChange={setPage} />

      {editingId && (
        <Modal wide title={editingId === 'new' ? 'Novo exame' : 'Editar exame'} onClose={() => setEditingId(null)}>
          <form onSubmit={save}>
            <ErrorBox message={error} />
            <div className="form-grid">
              <div className="field"><label>Código *</label><input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></div>
              <div className="field"><label>Nome *</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
              <div className="field">
                <label>Material</label>
                <select value={form.materialId} onChange={(e) => setForm({ ...form, materialId: e.target.value })}>
                  <option value="">—</option>
                  {materials.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </div>
              <div className="field"><label>Prazo (dias)</label><input type="number" min={0} value={form.deadlineDays} onChange={(e) => setForm({ ...form, deadlineDays: e.target.value })} /></div>
              <div className="field"><label>Preço particular (R$) *</label><input required inputMode="decimal" value={form.basePrice} onChange={(e) => setForm({ ...form, basePrice: e.target.value.replace(',', '.') })} /></div>
              <div className="field"><label>Preparo / instruções ao paciente</label><input value={form.preparation} onChange={(e) => setForm({ ...form, preparation: e.target.value })} /></div>
            </div>

            <h2>Campos de resultado e valores de referência</h2>
            {editingId !== 'new' && (
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10 }}>
                <input type="checkbox" checked={editAnalytes} onChange={(e) => setEditAnalytes(e.target.checked)} />
                Alterar a estrutura de resultados (bloqueado se o exame já foi usado em pedidos)
              </label>
            )}
            {(editingId === 'new' || editAnalytes) && (
              <>
                {form.analytes.map((a, i) => (
                  <div className="card" key={i}>
                    <div className="form-grid">
                      <div className="field"><label>Analito *</label><input required value={a.name} onChange={(e) => setAnalyte(i, { name: e.target.value })} /></div>
                      <div className="field"><label>Unidade</label><input value={a.unit} onChange={(e) => setAnalyte(i, { unit: e.target.value })} /></div>
                      <div className="field">
                        <label>Tipo de valor</label>
                        <select value={a.valueType} onChange={(e) => setAnalyte(i, { valueType: e.target.value as Analyte['valueType'] })}>
                          <option value="NUMERIC">Numérico</option><option value="TEXT">Texto</option>
                        </select>
                      </div>
                    </div>
                    <label>Valores de referência (deixe sexo/idade vazios para valer a todos)</label>
                    {a.ranges.map((r, j) => (
                      <div className="row" key={j} style={{ marginBottom: 6 }}>
                        <select style={{ width: 120 }} value={r.sex} onChange={(e) => setRange(i, j, { sex: e.target.value })}>
                          <option value="">Todos</option>
                          {SEXES.map((s) => <option key={s} value={s}>{SEX_LABELS[s]}</option>)}
                        </select>
                        <input style={{ width: 90 }} placeholder="Idade mín" value={r.ageMinYears} onChange={(e) => setRange(i, j, { ageMinYears: e.target.value })} />
                        <input style={{ width: 90 }} placeholder="Idade máx" value={r.ageMaxYears} onChange={(e) => setRange(i, j, { ageMaxYears: e.target.value })} />
                        <input style={{ width: 90 }} placeholder="Mín" value={r.min} onChange={(e) => setRange(i, j, { min: e.target.value.replace(',', '.') })} />
                        <input style={{ width: 90 }} placeholder="Máx" value={r.max} onChange={(e) => setRange(i, j, { max: e.target.value.replace(',', '.') })} />
                        <input style={{ flex: 1 }} placeholder="Texto (opcional)" value={r.text} onChange={(e) => setRange(i, j, { text: e.target.value })} />
                        <button type="button" className="btn secondary sm" onClick={() => setAnalyte(i, { ranges: a.ranges.filter((_, k) => k !== j) })}>×</button>
                      </div>
                    ))}
                    <div className="row">
                      <button type="button" className="btn secondary sm" onClick={() => setAnalyte(i, { ranges: [...a.ranges, emptyRange()] })}>+ Faixa de referência</button>
                      <button type="button" className="btn secondary sm" onClick={() => setForm({ ...form, analytes: form.analytes.filter((_, k) => k !== i) })}>Remover analito</button>
                    </div>
                  </div>
                ))}
                <button type="button" className="btn secondary" onClick={() => setForm({ ...form, analytes: [...form.analytes, emptyAnalyte()] })}>+ Analito</button>
              </>
            )}
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
              <button type="button" className="btn secondary" onClick={() => setEditingId(null)}>Cancelar</button>
              <button className="btn" disabled={saving}>{saving ? 'Salvando…' : 'Salvar'}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
