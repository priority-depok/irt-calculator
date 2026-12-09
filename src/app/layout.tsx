import type { Metadata } from 'next';
import { Inter, Libre_Baskerville } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
});

const libreBaskerville = Libre_Baskerville({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-serif',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Kalkulator IRT 3PL & Diagnostik UTBK',
  description: 'Sistem perhitungan skor IRT 3PL terkalibrasi SNPMB 2026, audit soal, dan rapor materi siswa.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${inter.variable} ${libreBaskerville.variable}`}>
      <body className="font-sans antialiased text-[#1F2937] selection:bg-[#C5D9F5] selection:text-[#1F2937]">
        {children}
      </body>
    </html>
  );
}