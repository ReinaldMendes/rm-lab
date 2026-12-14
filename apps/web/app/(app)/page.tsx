'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { brl } from '@/lib/format';
import { ErrorBox } from '@/components/ui';

export default function Dashboard() {
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api('/dashboard').then(setD).catch((e: ApiError) => setError(e.detail));
  }, []);

  const stats = d
    ? [
        { n: d.ordersToday, l: 'Pedidos hoje', href: '/orders' },
        { n: d.awaitingCollection, l: 'Aguardando coleta', href: '/orders?status=AWAITING_COLLECTION' },
        { n: d.awaitingResults, l: 'Aguardando resultado', href: '/lab?status=COLLECTED' },
        { n: d.toRelease, l: 'Aguardando liberação', href: '/lab?status=RESULTED' },
        { n: d.releasedToday, l: 'Laudos liberados hoje', href: '/lab' },
        { n: brl(d.revenueToday), l: 'Recebido hoje', href: '/orders' },
      ]
    : [];

  return (
    <div>
      <h1>Painel</h1>
      <ErrorBox message={error} />
      <div className="grid cols-4">
        {stats.map((s) => (
          <Link key={s.l} href={s.href} className="card stat" style={{ textDecoration: 'none', color: 'inherit' }}>
            <div className="n">{s.n}</div>
            <div className="l">{s.l}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
