'use client';

import React, { useMemo, useState } from 'react';
import { FileText, CheckCircle2, XCircle } from 'lucide-react';
import {
  CalculationOutput,
  SKD_PASSING_GRADES,
  StudentResult,
  SubtestKey,
} from '@/lib/constants';
import { exportStudentReportPdf } from '@/lib/exporters';

interface StudentReportTabProps {
  result: CalculationOutput;
  selectedRawIndex: number | null;
  onChangeSelected: (rawIndex: number) => void;
}

export default function StudentReportTab({
  result,
  selectedRawIndex,
  onChangeSelected,
}: StudentReportTabProps) {
  const isSkd = result.examMode === 'SKD';
  const [onlyDepokList, setOnlyDepokList] = useState(result.depokMatchedCount > 0);
  const [subFilter, setSubFilter] = useState<SubtestKey | 'ALL'>('ALL');
  const [answerFilter, setAnswerFilter] = useState<'all' | 'wrong' | 'right'>('wrong');

  const selectableStudents = useMemo(() => {
    return result.students
      .filter((s) => s.isActive && (!onlyDepokList || s.isDepok))
      .sort((a, b) => (a.rankDepok ?? a.rankAll ?? 9999) - (b.rankDepok ?? b.rankAll ?? 9999));
  }, [result.students, onlyDepokList]);

  const student: StudentResult | undefined = useMemo(() => {
    if (selectedRawIndex !== null) {
      const found = result.students.find((s) => s.rawIndex === selectedRawIndex);
      if (found) return found;
    }
    return selectableStudents[0];
  }, [result.students, selectedRawIndex, selectableStudents]);

  const studentTopicBreakdown = useMemo(() => {
    if (!student) return [];
    const items = result.items.filter((it) => subFilter === 'ALL' || it.subtes === subFilter);
    const map = new Map<string, { subtes: SubtestKey; materi: string; benar: number; total: number }>();
    for (const it of items) {
      const k = `${it.subtes}||${it.materi}`;
      if (!map.has(k)) map.set(k, { subtes: it.subtes, materi: it.materi, benar: 0, total: 0 });
      const rec = map.get(k)!;
      rec.total++;
      if (student.responses[it.colIndex] === 1) rec.benar++;
    }
    return Array.from(map.values()).sort((a, b) => a.benar / a.total - b.benar / b.total);
  }, [student, result.items, subFilter]);

  const detailItems = useMemo(() => {
    if (!student) return [];
    return result.items.filter((it) => {
      if (subFilter !== 'ALL' && it.subtes !== subFilter) return false;
      const isRight = student.responses[it.colIndex] === 1;
      if (answerFilter === 'wrong' && isRight) return false;
      if (answerFilter === 'right' && !isRight) return false;
      return true;
    });
  }, [student, result.items, subFilter, answerFilter]);

  if (!student) {
    return (
      <div className="paper-card p-8 text-center text-[13.5px] text-[#64748B]">
        Belum ada siswa aktif untuk ditampilkan.
      </div>
    );
  }

  return (
    <div className="space-y-4 min-w-0">
      {/* Selector Siswa & CTA PDF */}
      <div className="paper-card p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0 flex-1">
          <select
            aria-label="Pilih siswa untuk rapor"
            value={student.rawIndex}
            onChange={(e) => onChangeSelected(Number(e.target.value))}
            className="w-full sm:w-80 max-w-full min-w-0 truncate text-[13px] font-semibold bg-[#F1F5F9] rounded-xl px-3.5 py-2.5 text-[#1F2937]"
          >
            {selectableStudents.map((s) => (
              <option key={s.rawIndex} value={s.rawIndex}>
                {s.isDepok ? `[Depok #${s.rankDepok}] ` : `[#${s.rankAll}] `}
                {s.displayName} — {isSkd ? `${s.averageScore.toFixed(0)} (${s.skdStatus})` : s.averageScore.toFixed(1)}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-2 text-[12.5px] font-medium text-[#475569] cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={onlyDepokList}
              onChange={(e) => setOnlyDepokList(e.target.checked)}
              className="w-4 h-4 accent-[#3D6AB8]"
            />
            <span>Hanya daftar Depok</span>
          </label>
        </div>

        <button
          type="button"
          onClick={() => exportStudentReportPdf(result, student, subFilter)}
          className="paper-cta-mango w-full md:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-[12.5px] font-bold shrink-0 transition"
        >
          <FileText className="w-4 h-4" />
          <span>Export PDF Rapor Siswa</span>
        </button>
      </div>

      {/* Kartu Profil & Subtes */}
      <div className="paper-card p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 pb-5 border-b border-[#E3E9F0]/70">
          <div className="min-w-0">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#64748B]">
              Rapor Diagnostik Individu · {result.jenisTo}
            </p>
            <h2 className="font-editorial text-[19px] sm:text-[21px] font-bold text-[#1F2937] mt-0.5 break-words">
              {student.displayName}
            </h2>
            <p className="text-[12.5px] sm:text-[13px] text-[#475569] mt-1 break-words">
              Akun: <span className="font-semibold text-[#1F2937]">{student.accountName}</span> · Kelas:{' '}
              <span className="font-semibold text-[#1F2937]">{student.kelas}</span> · Benar:{' '}
              <span className="font-semibold text-[#1F2937]">
                {student.totalBenar}/{student.totalSoal}
              </span>
            </p>
          </div>

          <div
            className={`grid gap-2 tabular-nums w-full lg:w-auto shrink-0 ${
              student.rankDepok ? 'grid-cols-3' : 'grid-cols-2'
            }`}
          >
            {student.rankDepok && (
              <div className="px-2.5 sm:px-4 py-2.5 rounded-xl bg-[#FDF7E7] text-center">
                <div className="text-[9.5px] sm:text-[10.5px] font-bold uppercase tracking-wider text-[#8C5E0B]">
                  Depok
                </div>
                <div className="font-editorial text-[16px] sm:text-[19px] text-[#1F2937]">
                  #{student.rankDepok}
                  <span className="text-[11px] font-sans text-[#8C5E0B]">/{result.depokMatchedCount}</span>
                </div>
              </div>
            )}
            <div className="px-2.5 sm:px-4 py-2.5 rounded-xl bg-[#F1F5F9] text-center">
              <div className="text-[9.5px] sm:text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">
                Rank All
              </div>
              <div className="font-editorial text-[16px] sm:text-[19px] text-[#1F2937]">
                #{student.rankAll}
                <span className="text-[11px] font-sans text-[#64748B]">/{result.activeParticipants}</span>
              </div>
            </div>
            <div
              className={`px-2.5 sm:px-4 py-2.5 rounded-xl text-center ${
                isSkd
                  ? student.skdStatus === 'PG'
                    ? 'bg-[#E9F5EE]'
                    : 'bg-[#FBECEC]'
                  : 'bg-[#EDF3FC]'
              }`}
            >
              <div
                className={`text-[9.5px] sm:text-[10.5px] font-bold uppercase tracking-wider ${
                  isSkd
                    ? student.skdStatus === 'PG'
                      ? 'text-[#1D633B]'
                      : 'text-[#9E2A2B]'
                    : 'text-[#3D6AB8]'
                }`}
              >
                {isSkd ? `Total (${student.skdStatus})` : 'Rata-rata'}
              </div>
              <div
                className={`font-editorial text-[17px] sm:text-[20px] font-bold ${
                  isSkd
                    ? student.skdStatus === 'PG'
                      ? 'text-[#1D633B]'
                      : 'text-[#9E2A2B]'
                    : 'text-[#3D6AB8]'
                }`}
              >
                {isSkd ? student.averageScore.toFixed(0) : student.averageScore.toFixed(1)}
              </div>
            </div>
          </div>
        </div>

        {/* Kartu Skor Per Subtes */}
        <div className="kpi-container mt-4">
          <div
            className={`grid gap-3 tabular-nums ${
              result.activeSubtests.length <= 3 ? 'grid-cols-1 sm:grid-cols-3' : 'kpi-grid kpi-grid-7'
            }`}
          >
            {result.activeSubtests.map((k) => {
              const st = student.subtests[k];
              const active = subFilter === k;
              const pgMin = isSkd ? SKD_PASSING_GRADES[k as 'TWK' | 'TIU' | 'TKP'] : null;
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSubFilter(active ? 'ALL' : k)}
                  className={`p-3 sm:p-3.5 rounded-xl text-left transition ${
                    active ? 'bg-[#FDF7E7] ring-2 ring-[#F0BF59]' : 'bg-[#F1F5F9] hover:bg-[#EDF3FC]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">{k}</span>
                    {isSkd && pgMin !== null && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          st.passedPg ? 'bg-[#E9F5EE] text-[#1D633B]' : 'bg-[#FBECEC] text-[#9E2A2B]'
                        }`}
                      >
                        {st.passedPg ? 'PG' : 'TL'} (≥{pgMin})
                      </span>
                    )}
                  </div>
                  <div className="font-editorial text-[19px] sm:text-[20px] text-[#1F2937] mt-1">
                    {isSkd ? st.score.toFixed(0) : st.score.toFixed(1)}
                  </div>
                  <div className="text-[11.5px] text-[#475569] mt-0.5">
                    Benar {st.benar}/{st.totalSoal}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Peta Penguasaan Materi Siswa */}
      <div className="paper-card p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 mb-4">
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#64748B]">Prioritas Belajar</p>
            <h3 className="font-editorial text-[16px] font-bold text-[#1F2937]">
              Penguasaan Materi ({subFilter === 'ALL' ? 'Semua Subtes' : subFilter})
            </h3>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {(['ALL', ...result.activeSubtests] as const).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={subFilter === k}
                onClick={() => setSubFilter(k)}
                className={`px-2.5 py-1 rounded-lg text-[11.5px] font-semibold whitespace-nowrap shrink-0 transition ${
                  subFilter === k ? 'bg-[#EDF3FC] text-[#3D6AB8]' : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E3E9F0]'
                }`}
              >
                {k === 'ALL' ? 'Semua' : k}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {studentTopicBreakdown.map((m) => {
            const pct = Math.round((m.benar / m.total) * 100);
            const barColor = pct < 50 ? 'bg-[#DE7A7A]' : pct < 75 ? 'bg-[#E3B34C]' : 'bg-[#6CB58A]';
            const badgeClass =
              pct < 50
                ? 'bg-[#FBECEC] text-[#9E2A2B]'
                : pct < 75
                ? 'bg-[#FDF6E3] text-[#8A5A08]'
                : 'bg-[#E9F5EE] text-[#1D633B]';
            return (
              <div key={`${m.subtes}-${m.materi}`} className="paper-card-tint p-3.5">
                <div className="flex justify-between items-center gap-2 mb-2 min-w-0">
                  <span className="text-[12.5px] font-semibold text-[#1F2937] truncate min-w-0">
                    <span className="text-[#3D6AB8] mr-1">[{m.subtes}]</span>
                    {m.materi}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums shrink-0 ${badgeClass}`}>
                    {m.benar}/{m.total} ({pct}%)
                  </span>
                </div>
                <div className="w-full h-2 bg-[#E3E9F0] rounded-full overflow-hidden">
                  <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tabel Pencocokan Soal & Materi */}
      <div className="paper-card overflow-hidden">
        <div className="p-4 bg-[#F1F5F9]/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <h3 className="font-editorial text-[15.5px] font-bold text-[#1F2937]">
            Rincian Pencocokan Soal &amp; Materi ({detailItems.length} soal)
          </h3>
          <div className="grid grid-cols-3 sm:inline-flex bg-[#F1F5F9] p-1 rounded-xl">
            {(
              [
                { id: 'wrong', label: 'Salah' },
                { id: 'right', label: 'Benar' },
                { id: 'all', label: 'Semua' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={answerFilter === opt.id}
                onClick={() => setAnswerFilter(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold transition ${
                  answerFilter === opt.id ? 'bg-[#FCFDFE] text-[#3D6AB8] shadow-xs' : 'text-[#475569]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px] sm:text-[13px] text-left border-collapse">
            <thead>
              <tr className="bg-[#F1F5F9] text-[#475569] text-[11px] uppercase tracking-wider">
                <th scope="col" className="py-3 px-3 font-semibold whitespace-nowrap">Status</th>
                <th scope="col" className="py-3 px-3 font-semibold whitespace-nowrap">Soal</th>
                <th scope="col" className="py-3 px-3 font-semibold min-w-[140px]">Materi</th>
                <th scope="col" className="py-3 px-3 font-semibold min-w-[160px]">Sub Materi</th>
                <th scope="col" className="py-3 px-3 font-semibold min-w-[240px]">Objektif Soal</th>
                <th scope="col" className="py-3 px-3 text-right font-semibold whitespace-nowrap">% TO</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E9F0]/60 tabular-nums">
              {detailItems.map((it) => {
                const isRight = student.responses[it.colIndex] === 1;
                return (
                  <tr key={it.colIndex} className="cv-auto hover:bg-[#EDF3FC]/40">
                    <td className="py-3 px-3 whitespace-nowrap">
                      {isRight ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold bg-[#E9F5EE] text-[#1D633B]">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Benar
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold bg-[#FBECEC] text-[#9E2A2B]">
                          <XCircle className="w-3.5 h-3.5" /> Salah
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-bold text-[#1F2937]">
                        {it.subtes} #{it.noSubtes}
                      </div>
                      <div className="text-[11px] text-[#64748B]">ID {it.itemId}</div>
                    </td>
                    <td className="py-3 px-3 font-semibold text-[#1F2937]">{it.materi}</td>
                    <td className="py-3 px-3 text-[#475569]">{it.subMateri}</td>
                    <td className="py-3 px-3 text-[#475569] max-w-md">{it.objektif}</td>
                    <td className="py-3 px-3 text-right font-medium text-[#475569] whitespace-nowrap">
                      {(it.pAll * 100).toFixed(0)}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}