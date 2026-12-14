'use client';
import { ITEM_STATUS_LABELS, ORDER_STATUS_LABELS, BUDGET_STATUS_LABELS } from '@rmlab/shared';
import type { ReactNode } from 'react';
import { statusTone } from '@/lib/format';

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? ' wide' : ''}`}>
        <div className="row between" style={{ marginBottom: 12 }}>
          <h2 style={{ margin: 0 }}>{title}</h2>
          <button className="btn secondary sm" onClick={onClose}>Fechar</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function StatusBadge({ status, kind = 'order' }: { status: string; kind?: 'order' | 'item' | 'budget' }) {
  const labels = kind === 'item' ? ITEM_STATUS_LABELS : kind === 'budget' ? BUDGET_STATUS_LABELS : ORDER_STATUS_LABELS;
  return <span className={`badge ${statusTone(status)}`}>{labels[status] ?? status}</span>;
}

export function ErrorBox({ message }: { message?: string | null }) {
  return message ? <div className="error">{message}</div> : null;
}

export function Pager({ page, pageSize, total, onChange }: { page: number; pageSize: number; total: number; onChange: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="row" style={{ marginTop: 12 }}>
      <button className="btn secondary sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>Anterior</button>
      <span className="muted">Página {page} de {pages} · {total} registro(s)</span>
      <button className="btn secondary sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>Próxima</button>
    </div>
  );
}
