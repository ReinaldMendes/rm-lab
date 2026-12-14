'use client';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { api, ApiError } from '@/lib/api';
import { ErrorBox, Modal, Pager } from './ui';

export type Field = {
  name: string;
  label: string;
  type?: 'text' | 'email' | 'date' | 'number' | 'select' | 'checkbox' | 'password';
  options?: { value: string; label: string }[];
  required?: boolean;
  createOnly?: boolean;
  full?: boolean;
  placeholder?: string;
};

type Props = {
  title: string;
  endpoint: string;
  columns: { label: string; render: (row: any) => ReactNode }[];
  fields: Field[];
  canWrite: boolean;
  canToggle?: boolean;
  canEdit?: boolean;
  extraActions?: (row: any) => ReactNode;
  newLabel?: string;
};

/** Listagem paginada com busca + modal de cadastro/edição, dirigida por configuração. */
export default function ResourcePage({ title, endpoint, columns, fields, canWrite, canToggle, canEdit = true, extraActions, newLabel = 'Novo' }: Props) {
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<any | 'new' | null>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const pageSize = 20;

  const load = useCallback(async () => {
    try {
      const r = await api(`${endpoint}?page=${page}&pageSize=${pageSize}&q=${encodeURIComponent(q)}`);
      setRows(r.data);
      setTotal(r.total);
      setError(null);
    } catch (e) {
      setError((e as ApiError).detail);
    }
  }, [endpoint, page, q]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  function open(row: any | 'new') {
    const initial: Record<string, any> = {};
    for (const f of fields) {
      let v = row === 'new' ? '' : row[f.name] ?? '';
      if (f.type === 'date' && typeof v === 'string') v = v.slice(0, 10);
      if (f.type === 'checkbox') v = row === 'new' ? false : Boolean(row[f.name]);
      if (f.type === 'password') v = '';
      initial[f.name] = v;
    }
    setForm(initial);
    setEditing(row);
    setError(null);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const isNew = editing === 'new';
      const body: Record<string, any> = {};
      for (const f of fields) {
        if (f.createOnly && !isNew) continue;
        body[f.name] = form[f.name];
      }
      await api(isNew ? endpoint : `${endpoint}/${editing.id}`, { method: isNew ? 'POST' : 'PUT', body });
      setEditing(null);
      await load();
    } catch (err) {
      setError((err as ApiError).detail);
    } finally {
      setSaving(false);
    }
  }

  async function toggle(row: any) {
    try {
      await api(`${endpoint}/${row.id}/active`, { method: 'PATCH', body: { active: !row.active } });
      await load();
    } catch (e) {
      setError((e as ApiError).detail);
    }
  }

  const visibleFields = fields.filter((f) => !(f.createOnly && editing !== 'new'));

  return (
    <div>
      <div className="row between" style={{ marginBottom: 12 }}>
        <h1 style={{ margin: 0 }}>{title}</h1>
        {canWrite && <button className="btn" onClick={() => open('new')}>{newLabel}</button>}
      </div>
      <div className="row" style={{ marginBottom: 12 }}>
        <input className="search" placeholder="Buscar…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
      </div>
      {!editing && <ErrorBox message={error} />}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {columns.map((c) => <th key={c.label}>{c.label}</th>)}
              {'active' in (rows[0] ?? {}) && <th>Situação</th>}
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                {columns.map((c) => <td key={c.label}>{c.render(r)}</td>)}
                {'active' in r && <td><span className={`badge ${r.active ? 'ok' : 'danger'}`}>{r.active ? 'Ativo' : 'Inativo'}</span></td>}
                <td className="right">
                  <div className="row" style={{ justifyContent: 'flex-end' }}>
                    {extraActions?.(r)}
                    {canWrite && canEdit && <button className="btn secondary sm" onClick={() => open(r)}>Editar</button>}
                    {canToggle && 'active' in r && <button className="btn secondary sm" onClick={() => toggle(r)}>{r.active ? 'Desativar' : 'Ativar'}</button>}
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={columns.length + 2} className="muted">Nenhum registro.</td></tr>}
          </tbody>
        </table>
      </div>
      <Pager page={page} pageSize={pageSize} total={total} onChange={setPage} />

      {editing && (
        <Modal title={editing === 'new' ? `${newLabel}` : 'Editar'} onClose={() => setEditing(null)}>
          <form onSubmit={save}>
            <ErrorBox message={error} />
            <div className="form-grid">
              {visibleFields.map((f) => (
                <div className={`field${f.full ? ' full' : ''}`} key={f.name}>
                  {f.type === 'checkbox' ? (
                    <label style={{ display: 'flex', gap: 8, alignItems: 'center', color: 'inherit' }}>
                      <input type="checkbox" checked={Boolean(form[f.name])} onChange={(e) => setForm({ ...form, [f.name]: e.target.checked })} />
                      {f.label}
                    </label>
                  ) : (
                    <>
                      <label>{f.label}{f.required ? ' *' : ''}</label>
                      {f.type === 'select' ? (
                        <select value={form[f.name]} onChange={(e) => setForm({ ...form, [f.name]: e.target.value })} required={f.required}>
                          <option value="">—</option>
                          {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                      ) : (
                        <input
                          type={f.type ?? 'text'}
                          value={form[f.name]}
                          placeholder={f.placeholder}
                          required={f.required}
                          autoComplete={f.type === 'password' ? 'new-password' : undefined}
                          onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}
                        />
                      )}
                    </>
                  )}
                </div>
              ))}
            </div>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn secondary" onClick={() => setEditing(null)}>Cancelar</button>
              <button className="btn" disabled={saving}>{saving ? 'Salvando…' : 'Salvar'}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
