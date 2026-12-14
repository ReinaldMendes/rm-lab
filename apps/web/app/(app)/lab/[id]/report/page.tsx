'use client';
import { SEX_LABELS } from '@rmlab/shared';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, ApiError, session } from '@/lib/api';
import { dateBR, dateTimeBR } from '@/lib/format';
import { ErrorBox } from '@/components/ui';

const FLAG_MARK: Record<string, string> = { LOW: '↓ Baixo', HIGH: '↑ Alto', NORMAL: '', NA: '' };

export default function ReportPage() {
  const { id } = useParams<{ id: string }>();
  const tenant = session.user()?.tenant?.name ?? '';
  const [r, setR] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api(`/lab/items/${id}/report`).then(setR).catch((e: ApiError) => setError(e.detail));
  }, [id]);

  if (!r) return <ErrorBox message={error} />;
  const c = r.content;
  return (
    <div>
      <div className="row no-print" style={{ marginBottom: 12 }}>
        <Link href={`/lab/${id}`} className="btn secondary">Voltar</Link>
        <button className="btn" onClick={() => window.print()}>Imprimir / salvar PDF</button>
        <span className="muted">Versão {r.version} de {r.versions} · liberado em {dateTimeBR(r.releasedAt)}</span>
      </div>
      <div className="report">
        <h1>{tenant}</h1>
        <div className="sub">Laudo de exame · Pedido {c.order.number}</div>
        <p>
          <strong>Paciente:</strong> {c.patient.name}
          {c.patient.sex ? ` · ${SEX_LABELS[c.patient.sex as keyof typeof SEX_LABELS]}` : ''}
          {c.patient.age != null ? ` · ${c.patient.age} anos` : ''}<br />
          {c.patient.birthDate && <><strong>Nascimento:</strong> {dateBR(c.patient.birthDate)} · </>}
          {c.patient.cpf && <><strong>CPF:</strong> {c.patient.cpf}<br /></>}
          {c.requester && <><strong>Solicitante:</strong> {c.requester.name} ({c.requester.council})<br /></>}
          {c.sample && <><strong>Amostra:</strong> {c.sample.barcode} · coletada em {dateTimeBR(c.sample.collectedAt)}</>}
        </p>
        <h2>{c.exam.name}{c.exam.material ? ` — ${c.exam.material}` : ''}</h2>
        <table>
          <thead><tr><th>Analito</th><th>Resultado</th><th>Unidade</th><th>Valores de referência</th><th /></tr></thead>
          <tbody>
            {c.results.map((x: any, i: number) => (
              <tr key={i}>
                <td>{x.analyte}</td>
                <td className={`flag-${x.flag}`}>{x.value}</td>
                <td>{x.unit ?? ''}</td>
                <td>{x.reference}</td>
                <td className={`flag-${x.flag}`}>{FLAG_MARK[x.flag]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="sign">
          {c.releasedBy.name}<br />{c.releasedBy.council}<br />
          <span className="muted">Liberado eletronicamente em {dateTimeBR(r.releasedAt)}</span>
        </div>
      </div>
    </div>
  );
}
