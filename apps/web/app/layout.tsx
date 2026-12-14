import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'RM Lab',
  description: 'Sistema de gestão para laboratórios de análises clínicas',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
