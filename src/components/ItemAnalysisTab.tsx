'use client';

import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { CalculationOutput, SUBTEST_ORDER, SubtestKey } from '@/lib/constants';

interface ItemAnalysisTabProps {
  result: CalculationOutput;
}

export default function ItemAnalysisTab({ result }: ItemAnalysisTabProps) {
  const [subFilter, setSubFilter] = useState<SubtestKey | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'all' | 'anomalous' | 'hard' | 'essay'>('all');

  const filteredItems = useMemo(() => {
    return result.items.filter((it) => {
      if (subFilter !== 'ALL' && it.subtes !== subFilter) return false;
      if (statusFilter === 'anomalous' && !it.isAnomalous) return false;
      if (statusFilter === 'hard' && it.pAll >= 0.3) return false;
      if (statusFilter === 'essay' && it.cSource !== 'essay_lock') return false;
      return true;
    });
  }, [result.items, subFilter, statusFilter]);

  const filteredTopics = useMemo(() => {
    return result.topicStats
      .filter((t) => subFilter === 'ALL' || t.subtes === subFilter)
      .sort((a, b) => (a.avgAccDepok ?? a.avgAccAll) - (b.avgAccDepok ?? b.avgAccAll));
  }, [result.topicStats, subFilter]);

  return (
    <div className="space-y-4 min-w-0">
      {/* Bar Filter Subtes & Kondisi Soal */}
      <div className="paper-card p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 min-w-0"
          role="group"
          aria-label="Filter Subtes"
        >
          <button
            type="button"
            aria-pressed={subFilter === 'ALL'}
            onClick={() => setSubFilter('ALL')}
            className={`px-3.5 py-1.5 rounded-xl text-[12px] font-semibold whitespace-nowrap shrink-0 transition ${
              subFilter === 'ALL' ? 'bg-[#EDF3FC] text-[#3D6AB8]' : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E3E9F0]'
            }`}
          >
            Semua
          </button>
          {result.activeSubtests.map((k) => {
            const active = subFilter === k;
            const anom = result.subtestSummary[k].anomalousCount;
            return (
              <button
                key={k}
                type="button"
                aria-pressed={active}
                onClick={() => setSubFilter(k)}
                className={`px-3 py-1.5 rounded-xl text-[12px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition ${
                  active ? 'bg-[#EDF3FC] text-[#3D6AB8]' : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E3E9F0]'
                }`}
              >
                <span>{k}</span>
                {anom > 0 && (
                  <span className="text-[10.5px] px-1.5 py-0.2 rounded-full bg-[#FBECEC] text-[#9E2A2B]">
                    {anom}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <select
          aria-label="Filter kategori soal"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'anomalous' | 'hard' | 'essay')}
          className="w-full md:w-auto max-w-full min-w-0 truncate text-[12.5px] font-medium bg-[#F1F5F9] rounded-xl px-3.5 py-2 text-[#1F2937] shrink-0"
        >
          <option value="all">Semua Soal ({filteredItems.length})</option>
          <option value="anomalous">Anomali / Cek Kunci (r_pbis ≤ 0)</option>
          <option value="hard">Soal Sulit (% Benar &lt; 30%)</option>
          <option value="essay">Soal Essay / Isian (c = 0)</option>
        </select>
      </div>

      {/* Ringkasan Penguasaan Materi Kelas */}
      <div className="paper-card p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#64748B]">
              Diagnostik Kelas
            </p>
            <h2 className="font-editorial text-[16px] sm:text-[16.5px] font-bold text-[#1F2937]">
              Penguasaan Materi — {subFilter === 'ALL' ? 'Semua Subtes' : subFilter}
            </h2>
          </div>
          <div className="flex items-center gap-3 text-[11.5px] font-medium text-[#475569]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#5887D4]" /> Depok
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#94A3B8]" /> Semua
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredTopics.map((t) => {
            const pctAll = Math.round(t.avgAccAll * 100);
            const pctDepok = t.avgAccDepok !== null ? Math.round(t.avgAccDepok * 100) : null;
            return (
              <div key={`${t.subtes}-${t.materi}`} className="paper-card-tint p-3.5">
                <div className="flex items-center justify-between gap-2 mb-2 min-w-0">
                  <div className="text-[12.5px] sm:text-[13px] font-semibold text-[#1F2937] truncate min-w-0">
                    <span className="text-[#3D6AB8] mr-1">[{t.subtes}]</span>
                    {t.materi}
                    <span className="text-[#64748B] font-normal text-[11.5px] ml-1">({t.questionCount})</span>
                  </div>
                  <div className="text-[11.5px] sm:text-[12px] font-semibold tabular-nums shrink-0 whitespace-nowrap">
                    {pctDepok !== null && <span className="text-[#3D6AB8] mr-2">Dpk {pctDepok}%</span>}
                    <span className="text-[#64748B]">All {pctAll}%</span>
                  </div>
                </div>
                <div className="w-full h-2 bg-[#E3E9F0] rounded-full overflow-hidden relative">
                  <div className="h-full bg-[#94A3B8]/70 rounded-full" style={{ width: `${pctAll}%` }} />
                  {pctDepok !== null && (
                    <div
                      className="h-full bg-[#5887D4] rounded-full absolute top-0 left-0"
                      style={{ width: `${pctDepok}%` }}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tabel Audit Parameter Soal IRT */}
      <div className="paper-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px] sm:text-[13px] text-left border-collapse">
            <thead>
              <tr className="bg-[#F1F5F9] text-[#475569] text-[11px] uppercase tracking-wider">
                <th scope="col" className="py-3 px-3 font-semibold whitespace-nowrap">Soal / ID</th>
                <th scope="col" className="py-3 px-2 font-semibold whitespace-nowrap">Jenis</th>
                <th scope="col" className="py-3 px-3 font-semibold min-w-[220px]">Materi & Sub Materi</th>
                <th scope="col" className="py-3 px-2 text-right font-semibold whitespace-nowrap">All</th>
                <th scope="col" className="py-3 px-2 text-right font-semibold whitespace-nowrap">Depok</th>
                <th scope="col" className="py-3 px-2 text-right font-semibold whitespace-nowrap">r_pbis</th>
                <th scope="col" className="py-3 px-2 text-right font-semibold whitespace-nowrap">a</th>
                <th scope="col" className="py-3 px-2 text-right font-semibold whitespace-nowrap">b</th>
                <th scope="col" className="py-3 px-2 text-right font-semibold whitespace-nowrap">c</th>
                <th scope="col" className="py-3 px-3 text-center font-semibold whitespace-nowrap">Audit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E9F0]/60 tabular-nums">
              {filteredItems.map((it) => (
                <tr key={it.colIndex} className={`cv-auto ${it.isAnomalous ? 'bg-[#FBECEC]/50' : 'hover:bg-[#EDF3FC]/40'}`}>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <div className="font-bold text-[#1F2937]">
                      {it.subtes} #{it.noSubtes}
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      Raw #{it.noUrut} · ID {it.itemId}
                    </div>
                  </td>
                  <td className="py-3 px-2 whitespace-nowrap">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                        it.cSource === 'essay_lock'
                          ? 'bg-[#F1EEFA] text-[#56389E]'
                          : 'bg-[#F1F5F9] text-[#475569]'
                      }`}
                    >
                      {it.jenisSoal}
                    </span>
                  </td>
                  <td className="py-3 px-3 max-w-md">
                    <div className="font-semibold text-[#1F2937]">{it.materi}</div>
                    <div className="text-[12px] text-[#475569]">{it.subMateri}</div>
                    <div className="text-[11.5px] text-[#64748B] line-clamp-2 mt-0.5">{it.objektif}</div>
                  </td>
                  <td className="py-3 px-2 text-right text-[#475569] whitespace-nowrap">{(it.pAll * 100).toFixed(1)}%</td>
                  <td className="py-3 px-2 text-right font-semibold text-[#3D6AB8] whitespace-nowrap">
                    {it.pDepok !== null ? `${(it.pDepok * 100).toFixed(1)}%` : '-'}
                  </td>
                  <td className={`py-3 px-2 text-right font-semibold whitespace-nowrap ${it.rPbis <= 0 ? 'text-[#9E2A2B]' : 'text-[#1F2937]'}`}>
                    {it.rPbis.toFixed(2)}
                  </td>
                  <td className="py-3 px-2 text-right text-[#475569] whitespace-nowrap">{it.a.toFixed(2)}</td>
                  <td className="py-3 px-2 text-right text-[#475569] whitespace-nowrap">
                    {it.b >= 0 ? `+${it.b.toFixed(2)}` : it.b.toFixed(2)}
                  </td>
                  <td className="py-3 px-2 text-right text-[#64748B] whitespace-nowrap">{it.c.toFixed(2)}</td>
                  <td className="py-3 px-3 text-center whitespace-nowrap">
                    {it.isAnomalous ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FBECEC] text-[#9E2A2B]">
                        <AlertTriangle className="w-3.5 h-3.5" /> Cek Kunci
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#1D633B]">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Valid
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}