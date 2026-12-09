'use client';

import React, { useState } from 'react';
import { BarChart3, Trophy, ClipboardCheck, UserSquare2, Settings2, X } from 'lucide-react';
import {
  CalculationOutput,
  DepokRosterEntry,
  EngineOptions,
  MaterialRecord,
  PRESET_KESIAPAN,
  ParsedRawDataset,
  StudentResult,
} from '@/lib/constants';
import { buildDefaultManualRanges } from '@/lib/parsers';
import { runIrtPipeline } from '@/lib/irtEngine';
import SetupPanel from '@/components/SetupPanel';
import RankingTab from '@/components/RankingTab';
import ItemAnalysisTab from '@/components/ItemAnalysisTab';
import StudentReportTab from '@/components/StudentReportTab';

type MaterialMap = Map<string, MaterialRecord>;
type NavTabId = 'setup' | 'ranking' | 'items' | 'report';

function runWithViewTransition(updateFn: () => void): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    updateFn();
    return;
  }
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const docAny = document as unknown as { startViewTransition?: (cb: () => void) => void };
  if (!prefersReduced && typeof docAny.startViewTransition === 'function') {
    docAny.startViewTransition(updateFn);
  } else {
    updateFn();
  }
}

export default function HomePage() {
  const [rawData, setRawData] = useState<ParsedRawDataset | null>(null);
  const [materialMap, setMaterialMap] = useState<MaterialMap>(() => new Map());
  const [depokRoster, setDepokRoster] = useState<DepokRosterEntry[]>([]);
  const [options, setOptions] = useState<EngineOptions>({
    preset: 'kesiapan',
    calibration: { ...PRESET_KESIAPAN },
    useRobustZ: true,
    dropNegativeRpbis: false,
    manualRanges: buildDefaultManualRanges(160),
    manualEssayNumbers: '',
    packageTitle: 'UTBK Try Out',
  });

  const [isCalculating, setIsCalculating] = useState(false);
  const [result, setResult] = useState<CalculationOutput | null>(null);
  const [activeTab, setActiveTab] = useState<NavTabId>('setup');
  const [selectedStudentIdx, setSelectedStudentIdx] = useState<number | null>(null);
  const [toast, setToast] = useState<{ type: 'error' | 'info'; msg: string } | null>(null);

  const notify = (type: 'error' | 'info', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 5000);
  };

  const switchTab = (next: NavTabId) => {
    runWithViewTransition(() => setActiveTab(next));
  };

  const handleRun = () => {
    if (!rawData) return;
    setIsCalculating(true);
    setTimeout(() => {
      try {
        const out = runIrtPipeline(rawData, materialMap, depokRoster, options);
        runWithViewTransition(() => {
          setResult(out);
          setActiveTab('ranking');
        });
        notify(
          'info',
          `Selesai! ${out.activeParticipants} siswa aktif dihitung (${out.depokMatchedCount} siswa Depok cocok).`
        );
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Terjadi kesalahan saat menghitung IRT.');
      } finally {
        setIsCalculating(false);
      }
    }, 30);
  };

  const handleOpenStudentReport = (student: StudentResult) => {
    runWithViewTransition(() => {
      setSelectedStudentIdx(student.rawIndex);
      setActiveTab('report');
    });
  };

  const navItems: { id: NavTabId; label: string; icon: typeof Settings2; disabled: boolean }[] = [
    { id: 'setup', label: 'Data & Setup', icon: Settings2, disabled: false },
    { id: 'ranking', label: 'Peringkat', icon: Trophy, disabled: !result },
    { id: 'items', label: 'Soal & Materi', icon: ClipboardCheck, disabled: !result },
    { id: 'report', label: 'Rapor Siswa', icon: UserSquare2, disabled: !result },
  ];

  return (
    <div className="relative z-10 min-h-screen pb-24 md:pb-14">
      {/* Toast Notifikasi Solid (aria-live polite) */}
      <div aria-live="polite" className="fixed top-5 right-5 z-50">
        {toast && (
          <div
            role="status"
            className={`max-w-md px-4 py-3 rounded-2xl shadow-md text-[13px] font-medium flex items-center gap-3 ${
              toast.type === 'error'
                ? 'bg-[#FBECEC] text-[#9E2A2B]'
                : 'bg-[#FCFDFE] text-[#1F2937] paper-card'
            }`}
          >
            <span>{toast.msg}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Tutup notifikasi"
              className="p-1 rounded-lg hover:bg-[#E3E9F0]/60"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Header + Desktop Top-Right Solid Navbar (Tanpa Sidebar) */}
      <header className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#EDF3FC] text-[#3D6AB8] flex items-center justify-center paper-card">
            <BarChart3 className="w-5 h-5" fill="#C5D9F5" />
          </div>
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#64748B]">
              SNPMB 2026 Calibrated Engine
            </p>
            <h1 className="font-editorial text-[22px] font-bold text-[#1F2937] leading-tight">
              Kalkulator IRT 3PL & Diagnostik UTBK
            </h1>
          </div>
        </div>

        {/* Desktop Top-Right Navigation Bar (Solid #FCFDFE) */}
        <nav
          aria-label="Navigasi Utama"
          role="tablist"
          className="hidden md:inline-flex items-center gap-1 p-1.5 paper-card rounded-2xl"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                disabled={item.disabled}
                onClick={() => switchTab(item.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed ${
                  isActive
                    ? 'bg-[#EDF3FC] text-[#3D6AB8]'
                    : 'text-[#475569] hover:bg-[#F1F5F9]'
                }`}
              >
                <Icon className="w-4 h-4" fill={isActive ? '#C5D9F5' : 'none'} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Status Ringkas Kohort */}
      {result && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 mb-4 flex flex-wrap items-center gap-2 text-[12px]">
          <span className="px-3 py-1 rounded-full bg-[#FCFDFE] text-[#475569] font-medium paper-card">
            Paket: <strong className="text-[#1F2937]">{result.packageTitle}</strong>
          </span>
          <span className="px-3 py-1 rounded-full bg-[#E9F5EE] text-[#1D633B] font-semibold">
            {result.activeParticipants} Aktif ({result.zeroParticipants} kosong diabaikan)
          </span>
          <span className="px-3 py-1 rounded-full bg-[#FDF7E7] text-[#8C5E0B] font-semibold">
            {result.depokMatchedCount} Siswa Depok Cocok
          </span>
        </div>
      )}

      {/* Konten Utama */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 mt-2">
        {activeTab === 'setup' && (
          <SetupPanel
            rawData={rawData}
            materialMap={materialMap}
            depokRoster={depokRoster}
            options={options}
            isCalculating={isCalculating}
            onRawLoaded={setRawData}
            onMaterialLoaded={(map) => setMaterialMap(map)}
            onRosterLoaded={setDepokRoster}
            onOptionsChange={setOptions}
            onRunCalculation={handleRun}
            onNotify={notify}
          />
        )}

        {activeTab === 'ranking' && result && (
          <RankingTab result={result} onSelectStudentForReport={handleOpenStudentReport} />
        )}

        {activeTab === 'items' && result && <ItemAnalysisTab result={result} />}

        {activeTab === 'report' && result && (
          <StudentReportTab
            result={result}
            selectedRawIndex={selectedStudentIdx}
            onChangeSelected={setSelectedStudentIdx}
          />
        )}
      </main>

      {/* Mobile Bottom Solid Capsule Navbar (Icon-First, Melebar Saat Aktif) */}
      <nav
        aria-label="Navigasi Mobile"
        role="tablist"
        className="md:hidden fixed bottom-4 left-1/2 -translate-x-1/2 z-40 inline-flex items-center gap-1.5 p-1.5 rounded-full paper-card"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={item.label}
              disabled={item.disabled}
              onClick={() => switchTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-full transition-all disabled:opacity-35 ${
                isActive
                  ? 'bg-[#EDF3FC] text-[#3D6AB8] px-4 py-2.5'
                  : 'text-[#475569] p-2.5 hover:bg-[#F1F5F9]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" fill={isActive ? '#C5D9F5' : 'none'} />
              {isActive && <span className="text-[12px] font-semibold whitespace-nowrap">{item.label}</span>}
            </button>
          );
        })}
      </nav>
    </div>
  );
}