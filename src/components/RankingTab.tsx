'use client';

import React, { useMemo, useState } from 'react';
import { Download, FileText, Search, AlertTriangle, UserCheck } from 'lucide-react';
import { CalculationOutput, StudentResult, SubtestKey } from '@/lib/constants';
import { exportAllReportsZip, exportDepokRankingPdf, exportFullExcel } from '@/lib/exporters';

interface RankingTabProps {
  result: CalculationOutput;
  onSelectStudentForReport: (student: StudentResult) => void;
}

export default function RankingTab({ result, onSelectStudentForReport }: RankingTabProps) {
  const isSkd = result.examMode === 'SKD';
  const [scope, setScope] = useState<'depok' | 'all'>(result.depokMatchedCount > 0 ? 'depok' : 'all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'avg' | SubtestKey>('avg');
  const [zipProgress, setZipProgress] = useState<{ current: number; total: number } | null>(null);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return result.students
      .filter((s) => s.isActive && (scope === 'all' || s.isDepok))
      .filter(
        (s) =>
          !q ||
          s.displayName.toLowerCase().includes(q) ||
          s.accountName.toLowerCase().includes(q) ||
          s.kelas.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        if (sortBy === 'avg') {
          if (isSkd) {
            const pgDiff = (b.skdStatus === 'PG' ? 1 : 0) - (a.skdStatus === 'PG' ? 1 : 0);
            if (pgDiff !== 0) return pgDiff;
          }
          return b.averageScore - a.averageScore;
        }
        return b.subtests[sortBy].score - a.subtests[sortBy].score;
      });
  }, [result.students, scope, search, sortBy, isSkd]);

  const kpi = useMemo(() => {
    const list = result.students.filter((s) => s.isActive && (scope === 'all' || s.isDepok));
    if (list.length === 0) return { avg: 0, max: 0, min: 0, aberrant: 0, pgCount: 0 };
    const scores = list.map((s) => s.averageScore);
    const sum = scores.reduce((a, b) => a + b, 0);
    return {
      avg: sum / list.length,
      max: Math.max(...scores),
      min: Math.min(...scores),
      aberrant: list.filter((s) => s.isAberrant).length,
      pgCount: list.filter((s) => s.skdStatus === 'PG').length,
    };
  }, [result.students, scope]);

  const handleExportZip = async () => {
    if (zipProgress) return;
    const total = result.students.filter((s) => s.isActive && (scope === 'all' || s.isDepok)).length;
    if (total === 0) return;
    setZipProgress({ current: 0, total });
    try {
      await exportAllReportsZip(result, scope, (current, tot) => {
        setZipProgress({ current, total: tot });
      });
    } finally {
      setZipProgress(null);
    }
  };

  return (
    <div className="space-y-4 min-w-0">
      {/* KPI Ringkas berbasis @container */}
      <div className="kpi-container">
        <div className="kpi-grid">
          <div className="paper-card p-3.5 sm:p-4">
            <p className="text-[10px] sm:text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#64748B]">
              {scope === 'depok' ? 'Rata-rata Depok' : 'Rata-rata Semua'}
            </p>
            <p className="font-editorial text-[20px] sm:text-[22px] text-[#3D6AB8] mt-1 tabular-nums">
              {kpi.avg.toFixed(1)}
            </p>
            <p className="text-[11.5px] text-[#475569] mt-0.5">{rows.length} siswa</p>
          </div>
          <div className="paper-card p-3.5 sm:p-4 bg-[#FDF7E7]">
            <p className="text-[10px] sm:text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#8C5E0B]">
              {isSkd ? 'Total Tertinggi' : 'Skor Tertinggi'}
            </p>
            <p className="font-editorial text-[20px] sm:text-[22px] text-[#1F2937] mt-1 tabular-nums">
              {isSkd ? kpi.max.toFixed(0) : kpi.max.toFixed(1)}
            </p>
            <p className="text-[11.5px] text-[#8C5E0B] mt-0.5">Peringkat #1</p>
          </div>
          <div className="paper-card p-3.5 sm:p-4">
            <p className="text-[10px] sm:text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#64748B]">
              {isSkd ? 'Total Terendah' : 'Skor Terendah'}
            </p>
            <p className="font-editorial text-[20px] sm:text-[22px] text-[#1F2937] mt-1 tabular-nums">
              {isSkd ? kpi.min.toFixed(0) : kpi.min.toFixed(1)}
            </p>
            <p className="text-[11.5px] text-[#475569] mt-0.5">Peserta aktif</p>
          </div>
          {isSkd ? (
            <div className="paper-card p-3.5 sm:p-4 bg-[#E9F5EE]">
              <p className="text-[10px] sm:text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#1D633B]">
                Lulus Passing Grade
              </p>
              <p className="font-editorial text-[20px] sm:text-[22px] text-[#1D633B] mt-1 tabular-nums">
                {kpi.pgCount}
              </p>
              <p className="text-[11.5px] text-[#1D633B] mt-0.5">
                {rows.length > 0 ? `${Math.round((kpi.pgCount / rows.length) * 100)}% PG` : '0% PG'}
              </p>
            </div>
          ) : (
            <div className="paper-card p-3.5 sm:p-4">
              <p className="text-[10px] sm:text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#64748B]">
                Radar Pola (l_z)
              </p>
              <p className="font-editorial text-[20px] sm:text-[22px] text-[#9E2A2B] mt-1 tabular-nums">
                {kpi.aberrant}
              </p>
              <p className="text-[11.5px] text-[#475569] mt-0.5">Perlu cek pola</p>
            </div>
          )}
        </div>
      </div>

      {/* Peringatan nama Depok belum cocok */}
      {result.depokUnmatched.length > 0 && (
        <div className="rounded-2xl p-4 bg-[#FDF6E3] text-[12.5px] text-[#8A5A08]">
          <div className="flex items-center gap-2 font-semibold mb-1">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{result.depokUnmatched.length} siswa dari Daftar Depok tidak ditemukan di file raw:</span>
          </div>
          <p className="leading-relaxed break-words">
            {result.depokUnmatched.map((u) => `${u.namaLengkap} (${u.akun})`).join(', ')}
          </p>
        </div>
      )}

      {/* Toolbar Filter & Ekspor Responsif */}
      <div className="paper-card p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 min-w-0">
            <div className="grid grid-cols-2 sm:inline-flex bg-[#F1F5F9] p-1 rounded-xl shrink-0">
              <button
                type="button"
                aria-pressed={scope === 'depok'}
                onClick={() => setScope('depok')}
                className={`px-3 py-1.5 rounded-lg text-[12px] sm:text-[12.5px] font-semibold transition ${
                  scope === 'depok' ? 'bg-[#FCFDFE] text-[#3D6AB8] shadow-xs' : 'text-[#475569]'
                }`}
              >
                Depok ({result.depokMatchedCount})
              </button>
              <button
                type="button"
                aria-pressed={scope === 'all'}
                onClick={() => setScope('all')}
                className={`px-3 py-1.5 rounded-lg text-[12px] sm:text-[12.5px] font-semibold transition ${
                  scope === 'all' ? 'bg-[#FCFDFE] text-[#3D6AB8] shadow-xs' : 'text-[#475569]'
                }`}
              >
                Semua ({result.activeParticipants})
              </button>
            </div>

            <div className="relative flex-1 sm:flex-initial min-w-0">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, akun, kelas..."
                className="w-full sm:w-52 pl-9 pr-3 py-2 text-[13px] bg-[#F1F5F9] rounded-xl text-[#1F2937] placeholder:text-[#64748B]"
              />
            </div>

            <select
              aria-label="Urutkan peringkat berdasarkan"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'avg' | SubtestKey)}
              className="w-full sm:w-auto max-w-full min-w-0 truncate text-[12.5px] font-medium bg-[#F1F5F9] rounded-xl px-3 py-2 text-[#1F2937]"
            >
              <option value="avg">{isSkd ? 'Urut: PG & Total Nilai' : 'Urut: Rata-rata Skor'}</option>
              {result.activeSubtests.map((k) => (
                <option key={k} value={k}>
                  Urut: Skor {k}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={result.depokMatchedCount === 0}
              onClick={() => exportDepokRankingPdf(result)}
              className="paper-cta-mango flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-[12px] sm:text-[12.5px] font-bold disabled:opacity-45 transition"
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span>PDF Peringkat</span>
            </button>
            <button
              type="button"
              disabled={
                Boolean(zipProgress) ||
                (scope === 'depok' ? result.depokMatchedCount === 0 : result.activeParticipants === 0)
              }
              onClick={handleExportZip}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-[12px] sm:text-[12.5px] font-semibold bg-[#EDF3FC] hover:bg-[#C5D9F5] text-[#3D6AB8] disabled:opacity-45 transition"
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span>
                {zipProgress
                  ? `ZIP (${zipProgress.current}/${zipProgress.total})...`
                  : scope === 'depok'
                  ? 'ZIP Rapor Depok'
                  : 'ZIP Rapor Semua'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => exportFullExcel(result)}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-[12px] sm:text-[12.5px] font-semibold bg-[#E9F5EE] hover:bg-[#d6ecdf] text-[#1D633B] transition"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Excel</span>
            </button>
          </div>
        </div>
      </div>

      {/* Tabel Peringkat */}
      <div className="paper-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px] sm:text-[13px] text-left border-collapse">
            <thead>
              <tr className="bg-[#F1F5F9] text-[#475569] text-[11px] uppercase tracking-wider">
                <th scope="col" className="py-3 px-3 text-center font-semibold whitespace-nowrap">Rank</th>
                {scope === 'depok' && (
                  <th scope="col" className="py-3 px-2 text-center font-semibold whitespace-nowrap">All</th>
                )}
                <th scope="col" className="py-3 px-3 font-semibold whitespace-nowrap">Nama Siswa</th>
                <th scope="col" className="py-3 px-2 font-semibold whitespace-nowrap">Kelas</th>
                <th scope="col" className="py-3 px-2 text-center font-semibold whitespace-nowrap">Benar</th>
                {result.activeSubtests.map((k) => (
                  <th key={k} scope="col" className="py-3 px-2 text-right font-semibold whitespace-nowrap">{k}</th>
                ))}
                <th scope="col" className="py-3 px-3 text-right font-semibold text-[#3D6AB8] whitespace-nowrap">
                  {isSkd ? 'Total' : 'Rata²'}
                </th>
                <th scope="col" className="py-3 px-2 text-center font-semibold whitespace-nowrap">
                  {isSkd ? 'Status' : 'Pola'}
                </th>
                <th scope="col" className="py-3 px-3 text-center font-semibold whitespace-nowrap">Rapor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E9F0]/60 tabular-nums">
              {rows.map((s) => (
                <tr key={s.rawIndex} className="cv-auto hover:bg-[#EDF3FC]/45 transition">
                  <td className="py-3 px-3 text-center font-editorial font-bold text-[#1F2937] whitespace-nowrap">
                    #{scope === 'depok' ? s.rankDepok : s.rankAll}
                  </td>
                  {scope === 'depok' && (
                    <td className="py-3 px-2 text-center text-[#64748B] text-[11.5px] whitespace-nowrap">
                      #{s.rankAll}
                    </td>
                  )}
                  <td className="py-3 px-3 min-w-[160px]">
                    <div className="font-semibold text-[#1F2937]">{s.displayName}</div>
                    {s.displayName !== s.accountName && (
                      <div className="text-[11px] text-[#64748B]">{s.accountName}</div>
                    )}
                  </td>
                  <td className="py-3 px-2 text-[#475569] whitespace-nowrap">{s.kelas}</td>
                  <td className="py-3 px-2 text-center text-[#475569] whitespace-nowrap">
                    {s.totalBenar}/{s.totalSoal}
                  </td>
                  {result.activeSubtests.map((k) => {
                    const st = s.subtests[k];
                    const failPg = isSkd && st.passedPg === false;
                    return (
                      <td
                        key={k}
                        className={`py-3 px-2 text-right whitespace-nowrap ${
                          failPg ? 'text-[#9E2A2B] font-semibold' : 'text-[#475569]'
                        }`}
                      >
                        {isSkd ? st.score.toFixed(0) : st.score.toFixed(1)}
                      </td>
                    );
                  })}
                  <td className="py-3 px-3 text-right font-bold text-[#3D6AB8] bg-[#EDF3FC]/40 whitespace-nowrap">
                    {isSkd ? s.averageScore.toFixed(0) : s.averageScore.toFixed(1)}
                  </td>
                  <td className="py-3 px-2 text-center whitespace-nowrap">
                    {isSkd ? (
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          s.skdStatus === 'PG'
                            ? 'bg-[#E9F5EE] text-[#1D633B]'
                            : 'bg-[#FBECEC] text-[#9E2A2B]'
                        }`}
                      >
                        {s.skdStatus}
                      </span>
                    ) : s.isAberrant ? (
                      <span
                        title={`Person-Fit l_z = ${s.personFitLz.toFixed(2)}`}
                        className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#FBECEC] text-[#9E2A2B]"
                      >
                        Cek ({s.personFitLz.toFixed(1)})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#1D633B]">
                        <UserCheck className="w-3.5 h-3.5" />
                        {s.personFitLz.toFixed(1)}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-center whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onSelectStudentForReport(s)}
                      className="px-2.5 py-1 rounded-lg text-[12px] font-semibold bg-[#EDF3FC] hover:bg-[#C5D9F5] text-[#3D6AB8] transition"
                    >
                      Detail
                    </button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={15} className="py-10 text-center text-[#64748B]">
                    Tidak ada siswa yang sesuai dengan filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}