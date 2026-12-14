import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import {
  CalculationOutput,
  SKD_PASSING_GRADES,
  SUBTEST_DEFAULT_KATEGORI,
  SUBTEST_FULL_NAMES,
  SUBTEST_LABELS,
  StudentResult,
  SubtestKey,
} from './constants';

type Rgb = [number, number, number];

// Palet Soft Pastel Paper (design.md v3.4) dalam RGB
const PALETTE = {
  paperBg: [249, 250, 252] as Rgb,
  surfaceTint: [241, 245, 249] as Rgb,
  track: [227, 233, 240] as Rgb,
  blue50: [237, 243, 252] as Rgb,
  blue500: [88, 135, 212] as Rgb,
  blue600: [61, 106, 184] as Rgb,
  mango50: [253, 247, 231] as Rgb,
  mango500: [240, 191, 89] as Rgb,
  mango700: [140, 94, 11] as Rgb,
  sageBg: [233, 245, 238] as Rgb,
  sageBar: [108, 181, 138] as Rgb,
  sageInk: [29, 99, 59] as Rgb,
  butterBg: [253, 246, 227] as Rgb,
  butterBar: [227, 179, 76] as Rgb,
  butterInk: [138, 90, 8] as Rgb,
  roseBg: [251, 236, 236] as Rgb,
  roseBar: [222, 122, 122] as Rgb,
  roseInk: [158, 42, 43] as Rgb,
  inkPrimary: [31, 41, 55] as Rgb,
  inkSecondary: [71, 85, 105] as Rgb,
  inkMuted: [100, 116, 139] as Rgb,
};

function getFinalY(doc: jsPDF, fallback = 40): number {
  const anyDoc = doc as unknown as { lastAutoTable?: { finalY?: number } };
  return anyDoc.lastAutoTable?.finalY ?? fallback;
}

function fmt(n: number, dec = 1): string {
  return Number.isFinite(n) ? n.toFixed(dec) : '-';
}

function sanitizeFileName(name: string): string {
  return (
    name
      .trim()
      .replace(/[\\/:*?"<>|]+/g, '')
      .replace(/\s+/g, '_')
      .slice(0, 60) || 'Siswa'
  );
}

function toNumberIfNumeric(val: string): number | string {
  const trimmed = String(val ?? '').trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  return trimmed;
}

function drawPaperHeader(doc: jsPDF, eyebrow: string, title: string, subtitle: string): void {
  const pageW = doc.internal.pageSize.getWidth();
  doc.setFillColor(...PALETTE.surfaceTint);
  doc.rect(0, 0, pageW, 27, 'F');
  doc.setFillColor(...PALETTE.blue500);
  doc.rect(0, 0, pageW * 0.72, 2.2, 'F');
  doc.setFillColor(...PALETTE.mango500);
  doc.rect(pageW * 0.72, 0, pageW * 0.28, 2.2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...PALETTE.blue600);
  doc.text(eyebrow.toUpperCase(), 14, 9);

  doc.setFont('times', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...PALETTE.inkPrimary);
  doc.text(title, 14, 16.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  doc.setTextColor(...PALETTE.inkSecondary);
  doc.text(subtitle, 14, 22.5);
}

function addPageFooters(doc: jsPDF, result: CalculationOutput): void {
  const totalPages = doc.getNumberOfPages();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const dateStr = new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const modeNote =
    result.examMode === 'SKD'
      ? 'SKD Passing Grade (TWK ≥ 65 · TIU ≥ 80 · TKP ≥ 156)'
      : 'IRT 3PL Terkalibrasi SNPMB 2026';

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...PALETTE.track);
    doc.setLineWidth(0.3);
    doc.line(14, pageH - 11, pageW - 14, pageH - 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...PALETTE.inkMuted);
    doc.text(`${result.packageTitle}  ·  ${modeNote}`, 14, pageH - 6.5);
    doc.text(`Dicetak ${dateStr}  |  Halaman ${p} / ${totalPages}`, pageW - 14, pageH - 6.5, {
      align: 'right',
    });
  }
}

/**
 * 1. Export PDF Tabel Hasil TO & Peringkat Khusus Siswa Depok
 */
export function exportDepokRankingPdf(result: CalculationOutput): void {
  const isSkd = result.examMode === 'SKD';
  const subs = result.activeSubtests;
  const depokStudents = result.students
    .filter((s) => s.isDepok && s.isActive)
    .sort((a, b) => (a.rankDepok ?? 9999) - (b.rankDepok ?? 9999));

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();

  drawPaperHeader(
    doc,
    `Rekapitulasi Peringkat Cabang Depok · ${result.jenisTo}`,
    `Hasil Try Out & Peringkat Siswa Depok — ${result.packageTitle}`,
    `${
      isSkd
        ? 'Penilaian SKD (TWK ≥ 65 · TIU ≥ 80 · TKP ≥ 156)'
        : 'Model: IRT 3PL EM Terkalibrasi SNPMB 2026'
    }  ·  Siswa Depok Aktif: ${depokStudents.length}  ·  Total Peserta Aktif: ${result.activeParticipants}`
  );

  const avgDepok =
    depokStudents.length > 0
      ? depokStudents.reduce((acc, s) => acc + s.averageScore, 0) / depokStudents.length
      : 0;
  const maxDepok = depokStudents[0]?.averageScore ?? 0;
  const minDepok = depokStudents[depokStudents.length - 1]?.averageScore ?? 0;
  const pgCount = depokStudents.filter((s) => s.skdStatus === 'PG').length;

  const cardY = 31;
  const cardW = (pageW - 28 - 8) / 3;
  const kpis: { label: string; val: string; bg: Rgb; ink: Rgb }[] = isSkd
    ? [
        { label: 'RATA-RATA TOTAL SKD DEPOK', val: fmt(avgDepok, 1), bg: PALETTE.blue50, ink: PALETTE.blue600 },
        { label: 'TOTAL NILAI TERTINGGI', val: fmt(maxDepok, 0), bg: PALETTE.mango50, ink: PALETTE.mango700 },
        {
          label: 'LULUS PASSING GRADE (PG)',
          val: `${pgCount} / ${depokStudents.length} siswa`,
          bg: PALETTE.sageBg,
          ink: PALETTE.sageInk,
        },
      ]
    : [
        { label: 'RATA-RATA SKOR DEPOK', val: fmt(avgDepok, 2), bg: PALETTE.blue50, ink: PALETTE.blue600 },
        { label: 'SKOR TERTINGGI DEPOK', val: fmt(maxDepok, 2), bg: PALETTE.mango50, ink: PALETTE.mango700 },
        { label: 'SKOR TERENDAH DEPOK', val: fmt(minDepok, 2), bg: PALETTE.surfaceTint, ink: PALETTE.inkPrimary },
      ];

  kpis.forEach((k, i) => {
    const x = 14 + i * (cardW + 4);
    doc.setFillColor(...k.bg);
    doc.roundedRect(x, cardY, cardW, 13, 2.5, 2.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...PALETTE.inkMuted);
    doc.text(k.label, x + 4, cardY + 4.8);
    doc.setFont('times', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...k.ink);
    doc.text(k.val, x + 4, cardY + 10.6);
  });

  const head = [
    [
      'Rank Depok',
      'Rank All',
      'Nama Siswa',
      'Kelas',
      'Benar',
      ...subs,
      isSkd ? 'Total' : 'Rata-rata',
      ...(isSkd ? ['Status'] : []),
    ],
  ];

  const body = depokStudents.map((s) => [
    `#${s.rankDepok ?? '-'}`,
    `${s.rankAll ?? '-'}/${result.activeParticipants}`,
    s.displayName,
    s.kelas,
    `${s.totalBenar}/${s.totalSoal}`,
    ...subs.map((k) => fmt(s.subtests[k].score, isSkd ? 0 : 1)),
    fmt(s.averageScore, isSkd ? 0 : 2),
    ...(isSkd ? [s.skdStatus ?? 'TL'] : []),
  ]);

  const totalColIdx = 5 + subs.length;
  const statusColIdx = isSkd ? totalColIdx + 1 : -1;

  const colStyles: Record<number, Record<string, unknown>> = {
    0: { halign: 'center', fontStyle: 'bold', cellWidth: 16 },
    1: { halign: 'center', textColor: PALETTE.inkMuted, cellWidth: 18 },
    2: { cellWidth: 50, fontStyle: 'bold' },
    3: { halign: 'center', cellWidth: 20 },
    4: { halign: 'center', cellWidth: 17 },
  };
  subs.forEach((_, idx) => {
    colStyles[5 + idx] = { halign: 'right' };
  });
  colStyles[totalColIdx] = {
    halign: 'right',
    fontStyle: 'bold',
    fillColor: PALETTE.blue50,
    textColor: PALETTE.blue600,
  };
  if (isSkd) {
    colStyles[statusColIdx] = { halign: 'center', fontStyle: 'bold', cellWidth: 16 };
  }

  autoTable(doc, {
    startY: 48,
    margin: { left: 14, right: 14, bottom: 16 },
    head,
    body,
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 8.3,
      cellPadding: 2.6,
      textColor: PALETTE.inkPrimary,
      lineColor: PALETTE.track,
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: PALETTE.surfaceTint,
      textColor: PALETTE.inkSecondary,
      fontStyle: 'bold',
      halign: 'center',
    },
    alternateRowStyles: { fillColor: PALETTE.paperBg },
    columnStyles: colStyles,
    didParseCell: (data) => {
      if (isSkd && data.section === 'body' && data.column.index === statusColIdx) {
        const val = String(data.cell.raw);
        if (val === 'PG') {
          data.cell.styles.fillColor = PALETTE.sageBg;
          data.cell.styles.textColor = PALETTE.sageInk;
        } else {
          data.cell.styles.fillColor = PALETTE.roseBg;
          data.cell.styles.textColor = PALETTE.roseInk;
        }
      }
    },
  });

  addPageFooters(doc, result);
  doc.save(`Peringkat_Depok_${sanitizeFileName(result.packageTitle)}.pdf`);
}

/**
 * Helper: Render 1 Rapor Individu Siswa bernuansa Soft Pastel Paper + Editorial Serif
 */
function renderSingleStudentReportPage(
  doc: jsPDF,
  result: CalculationOutput,
  student: StudentResult,
  selectedSubtestFilter: SubtestKey | 'ALL' = 'ALL'
): void {
  const isSkd = result.examMode === 'SKD';
  const pageW = doc.internal.pageSize.getWidth();

  drawPaperHeader(
    doc,
    `Laporan Hasil & Diagnostik Materi Try Out · ${result.jenisTo}`,
    student.displayName,
    `Paket: ${result.packageTitle}  ·  Akun: ${student.accountName}  ·  Kelas: ${student.kelas}`
  );

  // 3 Kartu KPI Profil
  const kpiY = 31;
  const kpiW = (pageW - 28 - 8) / 3;
  const pctTotal = (student.totalBenar / Math.max(student.totalSoal, 1)) * 100;
  const cards: { label: string; value: string; sub: string; bg: Rgb; ink: Rgb }[] = [
    isSkd
      ? {
          label: 'TOTAL NILAI SKD',
          value: `${fmt(student.averageScore, 0)} (${student.skdStatus ?? 'TL'})`,
          sub: `Benar ${student.totalBenar}/${student.totalSoal} (${fmt(pctTotal, 1)}%)`,
          bg: student.skdStatus === 'PG' ? PALETTE.sageBg : PALETTE.roseBg,
          ink: student.skdStatus === 'PG' ? PALETTE.sageInk : PALETTE.roseInk,
        }
      : {
          label: 'RATA-RATA SKOR IRT',
          value: fmt(student.averageScore, 1),
          sub: `Benar ${student.totalBenar}/${student.totalSoal} (${fmt(pctTotal, 1)}%)`,
          bg: PALETTE.blue50,
          ink: PALETTE.blue600,
        },
    {
      label: 'PERINGKAT DEPOK',
      value: student.rankDepok ? `#${student.rankDepok}` : '-',
      sub: student.rankDepok ? `dari ${result.depokMatchedCount} siswa Depok` : 'Di luar daftar Depok',
      bg: PALETTE.mango50,
      ink: PALETTE.mango700,
    },
    {
      label: 'PERINGKAT KESELURUHAN',
      value: student.rankAll ? `#${student.rankAll}` : '-',
      sub: `dari ${result.activeParticipants} peserta aktif`,
      bg: PALETTE.surfaceTint,
      ink: PALETTE.inkPrimary,
    },
  ];

  cards.forEach((c, idx) => {
    const x = 14 + idx * (kpiW + 4);
    doc.setFillColor(...c.bg);
    doc.roundedRect(x, kpiY, kpiW, 18, 2.5, 2.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...PALETTE.inkMuted);
    doc.text(c.label, x + 4, kpiY + 5);
    doc.setFont('times', 'bold');
    doc.setFontSize(13.5);
    doc.setTextColor(...c.ink);
    doc.text(c.value, x + 4, kpiY + 11.8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...PALETTE.inkSecondary);
    doc.text(c.sub, x + 4, kpiY + 15.8);
  });

  // Bagian 1: Skor Per Subtes
  doc.setFont('times', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...PALETTE.inkPrimary);
  doc.text('1. Ringkasan Skor Per Subtes', 14, 56.5);

  if (isSkd) {
    const subBody = result.activeSubtests.map((key) => {
      const st = student.subtests[key];
      const sum = result.subtestSummary[key];
      const minPg = SKD_PASSING_GRADES[key as 'TWK' | 'TIU' | 'TKP'];
      return [
        SUBTEST_LABELS[key],
        `${st.benar} / ${st.totalSoal}`,
        fmt(st.score, 0),
        String(minPg),
        st.passedPg ? 'PG' : 'TL',
        sum.medianDepok !== null ? fmt(sum.medianDepok, 0) : '-',
      ];
    });

    autoTable(doc, {
      startY: 59,
      margin: { left: 14, right: 14, bottom: 16 },
      head: [['Subtes', 'Benar', 'Skor', 'Min. PG', 'Status', 'Med Depok']],
      body: subBody,
      theme: 'plain',
      styles: {
        font: 'helvetica',
        fontSize: 8.2,
        cellPadding: 2.4,
        textColor: PALETTE.inkPrimary,
        lineColor: PALETTE.track,
        lineWidth: 0.15,
      },
      headStyles: { fillColor: PALETTE.surfaceTint, textColor: PALETTE.inkSecondary, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: PALETTE.paperBg },
      columnStyles: {
        1: { halign: 'center' },
        2: { halign: 'right', fontStyle: 'bold', fillColor: PALETTE.blue50, textColor: PALETTE.blue600 },
        3: { halign: 'center', textColor: PALETTE.inkMuted },
        4: { halign: 'center', fontStyle: 'bold' },
        5: { halign: 'right', textColor: PALETTE.inkSecondary },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 4) {
          const val = String(data.cell.raw);
          if (val === 'PG') {
            data.cell.styles.fillColor = PALETTE.sageBg;
            data.cell.styles.textColor = PALETTE.sageInk;
          } else {
            data.cell.styles.fillColor = PALETTE.roseBg;
            data.cell.styles.textColor = PALETTE.roseInk;
          }
        }
      },
    });
  } else {
    const subBody = result.activeSubtests.map((key) => {
      const st = student.subtests[key];
      const sum = result.subtestSummary[key];
      return [
        SUBTEST_LABELS[key],
        `${st.benar} / ${st.totalSoal}`,
        st.totalSoal > 0 ? `${fmt((st.benar / st.totalSoal) * 100, 1)}%` : '-',
        fmt(st.score, 1),
        sum.medianDepok !== null ? fmt(sum.medianDepok, 1) : '-',
        fmt(sum.medianAll, 1),
      ];
    });

    autoTable(doc, {
      startY: 59,
      margin: { left: 14, right: 14, bottom: 16 },
      head: [['Subtes', 'Benar', 'Akurasi', 'Skor IRT', 'Med Depok', 'Med All']],
      body: subBody,
      theme: 'plain',
      styles: {
        font: 'helvetica',
        fontSize: 8.2,
        cellPadding: 2.4,
        textColor: PALETTE.inkPrimary,
        lineColor: PALETTE.track,
        lineWidth: 0.15,
      },
      headStyles: { fillColor: PALETTE.surfaceTint, textColor: PALETTE.inkSecondary, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: PALETTE.paperBg },
      columnStyles: {
        1: { halign: 'center' },
        2: { halign: 'center' },
        3: { halign: 'right', fontStyle: 'bold', fillColor: PALETTE.blue50, textColor: PALETTE.blue600 },
        4: { halign: 'right', textColor: PALETTE.inkSecondary },
        5: { halign: 'right', textColor: PALETTE.inkMuted },
      },
    });
  }

  // Bagian 2: Penguasaan Materi dengan Progress Bar Pastel
  const yAfterSub = getFinalY(doc) + 8;
  doc.setFont('times', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...PALETTE.inkPrimary);
  doc.text('2. Peta Penguasaan Materi (Urut Prioritas Perbaikan)', 14, yAfterSub);

  const filteredItems = result.items.filter(
    (it) => selectedSubtestFilter === 'ALL' || it.subtes === selectedSubtestFilter
  );
  const matAgg = new Map<string, { subtes: SubtestKey; materi: string; benar: number; total: number }>();
  for (const it of filteredItems) {
    const k = `${it.subtes}||${it.materi}`;
    if (!matAgg.has(k)) matAgg.set(k, { subtes: it.subtes, materi: it.materi, benar: 0, total: 0 });
    const rec = matAgg.get(k)!;
    rec.total++;
    if (student.responses[it.colIndex] === 1) rec.benar++;
  }

  const matSorted = Array.from(matAgg.values()).sort((a, b) => a.benar / a.total - b.benar / b.total);
  const matRows = matSorted.map((m) => {
    const pct = (m.benar / m.total) * 100;
    const status = pct < 50 ? 'Prioritas' : pct < 75 ? 'Perlu Latihan' : 'Baik';
    return [m.subtes, m.materi, `${m.benar} / ${m.total}`, `${fmt(pct, 0)}%`, status];
  });

  autoTable(doc, {
    startY: yAfterSub + 3,
    margin: { left: 14, right: 14, bottom: 16 },
    head: [['Subtes', 'Materi', 'Benar', 'Penguasaan', 'Kategori']],
    body: matRows,
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 7.8,
      cellPadding: 2.2,
      textColor: PALETTE.inkPrimary,
      lineColor: PALETTE.track,
      lineWidth: 0.15,
    },
    headStyles: { fillColor: PALETTE.surfaceTint, textColor: PALETTE.inkSecondary, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: PALETTE.paperBg },
    columnStyles: {
      0: { halign: 'center', cellWidth: 16, fontStyle: 'bold', textColor: PALETTE.blue600 },
      2: { halign: 'center', cellWidth: 18 },
      3: { halign: 'right', cellWidth: 34 },
      4: { halign: 'center', cellWidth: 26, fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 4) {
        const val = String(data.cell.raw);
        if (val === 'Prioritas') {
          data.cell.styles.fillColor = PALETTE.roseBg;
          data.cell.styles.textColor = PALETTE.roseInk;
        } else if (val === 'Perlu Latihan') {
          data.cell.styles.fillColor = PALETTE.butterBg;
          data.cell.styles.textColor = PALETTE.butterInk;
        } else {
          data.cell.styles.fillColor = PALETTE.sageBg;
          data.cell.styles.textColor = PALETTE.sageInk;
        }
      }
    },
    didDrawCell: (data) => {
      if (data.section === 'body' && data.column.index === 3) {
        const rec = matSorted[data.row.index];
        if (!rec) return;
        const pct = rec.benar / rec.total;
        const barX = data.cell.x + 2.5;
        const barY = data.cell.y + data.cell.height / 2 - 1.1;
        const barW = 19;
        const barH = 2.2;
        doc.setFillColor(...PALETTE.track);
        doc.roundedRect(barX, barY, barW, barH, 1, 1, 'F');
        const fillCol = pct < 0.5 ? PALETTE.roseBar : pct < 0.75 ? PALETTE.butterBar : PALETTE.sageBar;
        doc.setFillColor(...fillCol);
        if (pct > 0) {
          doc.roundedRect(barX, barY, Math.max(barW * pct, 1.5), barH, 1, 1, 'F');
        }
      }
    },
  });

  // Bagian 3: Rincian Soal Salah + Sub Materi & Objektif Soal
  const wrongItems = filteredItems.filter((it) => student.responses[it.colIndex] === 0);
  const yAfterMat = getFinalY(doc) + 8;
  let startYWrong = yAfterMat + 3;
  if (yAfterMat > 240) {
    doc.addPage();
    doc.setFont('times', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...PALETTE.inkPrimary);
    doc.text(`3. Rincian Soal yang Perlu Dievaluasi (${wrongItems.length} Soal Salah) — ${student.displayName}`, 14, 16);
    startYWrong = 20;
  } else {
    doc.setFont('times', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...PALETTE.inkPrimary);
    doc.text(`3. Rincian Soal yang Perlu Dievaluasi (${wrongItems.length} Soal Salah)`, 14, yAfterMat);
  }

  if (wrongItems.length > 0) {
    const wrongBody = wrongItems.map((it) => [
      `${it.subtes} #${it.noSubtes}`,
      it.materi,
      it.subMateri,
      it.objektif,
      `${fmt(it.pAll * 100, 0)}%`,
    ]);

    autoTable(doc, {
      startY: startYWrong,
      margin: { left: 14, right: 14, bottom: 16 },
      head: [['Soal', 'Materi', 'Sub Materi', 'Objektif Soal', '% TO']],
      body: wrongBody,
      theme: 'plain',
      styles: {
        font: 'helvetica',
        fontSize: 7.3,
        cellPadding: 2,
        textColor: PALETTE.inkPrimary,
        lineColor: PALETTE.track,
        lineWidth: 0.15,
        overflow: 'linebreak',
      },
      headStyles: { fillColor: PALETTE.roseBg, textColor: PALETTE.roseInk, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: PALETTE.paperBg },
      columnStyles: {
        0: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
        1: { cellWidth: 30, fontStyle: 'bold' },
        2: { cellWidth: 36 },
        3: { cellWidth: 82, textColor: PALETTE.inkSecondary },
        4: { cellWidth: 16, halign: 'center' },
      },
    });
  }
}

/**
 * 2. Export PDF Rapor Individu 1 Siswa
 */
export function exportStudentReportPdf(
  result: CalculationOutput,
  student: StudentResult,
  selectedSubtestFilter: SubtestKey | 'ALL' = 'ALL'
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  renderSingleStudentReportPage(doc, result, student, selectedSubtestFilter);
  addPageFooters(doc, result);
  doc.save(`Rapor_${sanitizeFileName(student.displayName)}_${sanitizeFileName(result.packageTitle)}.pdf`);
}

/**
 * 3. Export Batch Rapor Individu -> 1 PDF per Siswa -> Gabung ke 1 File ZIP
 */
export async function exportAllReportsZip(
  result: CalculationOutput,
  scope: 'depok' | 'all' = 'depok',
  onProgress?: (current: number, total: number) => void
): Promise<void> {
  const targetStudents = result.students
    .filter((s) => s.isActive && (scope === 'all' || s.isDepok))
    .sort((a, b) => {
      if (scope === 'depok') return (a.rankDepok ?? 9999) - (b.rankDepok ?? 9999);
      return (a.rankAll ?? 9999) - (b.rankAll ?? 9999);
    });

  if (targetStudents.length === 0) return;

  const zip = new JSZip();
  const safePkg = sanitizeFileName(result.packageTitle);
  const folderName = scope === 'depok' ? `Rapor_Depok_${safePkg}` : `Rapor_Semua_Siswa_${safePkg}`;
  const folder = zip.folder(folderName) ?? zip;
  const usedNames = new Set<string>();
  const padWidth = String(targetStudents.length).length < 2 ? 2 : String(targetStudents.length).length;

  for (let i = 0; i < targetStudents.length; i++) {
    const student = targetStudents[i];
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    renderSingleStudentReportPage(doc, result, student, 'ALL');
    addPageFooters(doc, result);

    const rankNum = scope === 'depok' ? (student.rankDepok ?? i + 1) : (student.rankAll ?? i + 1);
    const rankPrefix = String(rankNum).padStart(padWidth, '0');
    const baseName = `${rankPrefix}_${sanitizeFileName(student.displayName)}`;

    let fileName = `${baseName}.pdf`;
    let dup = 2;
    while (usedNames.has(fileName.toLowerCase())) {
      fileName = `${baseName}_${dup}.pdf`;
      dup++;
    }
    usedNames.add(fileName.toLowerCase());

    const pdfArrayBuffer = doc.output('arraybuffer');
    folder.file(fileName, pdfArrayBuffer);

    onProgress?.(i + 1, targetStudents.length);

    if ((i + 1) % 5 === 0) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  const zipBlob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const url = URL.createObjectURL(zipBlob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${folderName}.zip`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * 4. Export Excel sesuai Data Structure Export TO.xlsx
 *    - Sheet 1: `riwayat_to` (khusus siswa Depok, JSON `pengerjaan` & `skor`, dinamis UTBK/TKA/SKD)
 *    - Sheet 2: `soal_id` (sebaran materi 9 kolom berurutan)
 */
export function exportFullExcel(result: CalculationOutput): void {
  const wb = XLSX.utils.book_new();
  const subs = result.activeSubtests;

  const depokStudents = result.students
    .filter((s) => s.isDepok && s.isActive)
    .sort((a, b) => (a.rankDepok ?? 9999) - (b.rankDepok ?? 9999));

  const orderedItems = [...result.items].sort((a, b) => a.colIndex - b.colIndex);

  const riwayatRows = depokStudents.map((s) => {
    const pengerjaanObj: Record<string, number> = {};
    for (const it of orderedItems) {
      pengerjaanObj[it.itemId] = s.responses[it.colIndex] === 1 ? 1 : 0;
    }

    const skorObj: Record<string, number | string> = {};
    if (result.examMode === 'SKD') {
      for (const k of subs) {
        skorObj[k.toLowerCase()] = Math.round(s.subtests[k].score);
      }
      skorObj['total'] = Math.round(s.averageScore);
      skorObj['status'] = s.skdStatus ?? 'TL';
    } else {
      for (const k of subs) {
        skorObj[k.toLowerCase()] = Number(s.subtests[k].score.toFixed(2));
      }
      skorObj['rata-rata'] = Number(s.averageScore.toFixed(2));
    }

    return {
      id_siswa: s.idSiswa ? toNumberIfNumeric(s.idSiswa) : '',
      nama: s.displayName,
      lokasi_cabang: 'DEPOK',
      jenis_to: result.jenisTo || result.examMode,
      paket_to: result.packageTitle,
      tanggal_to: result.examDate,
      total_benar: s.totalBenar,
      pengerjaan: JSON.stringify(pengerjaanObj),
      skor: JSON.stringify(skorObj),
    };
  });

  const wsRiwayat = XLSX.utils.json_to_sheet(riwayatRows, {
    header: [
      'id_siswa',
      'nama',
      'lokasi_cabang',
      'jenis_to',
      'paket_to',
      'tanggal_to',
      'total_benar',
      'pengerjaan',
      'skor',
    ],
  });
  wsRiwayat['!cols'] = [
    { wch: 12 },
    { wch: 32 },
    { wch: 14 },
    { wch: 10 },
    { wch: 22 },
    { wch: 13 },
    { wch: 12 },
    { wch: 48 },
    { wch: 48 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRiwayat, 'riwayat_to');

  const soalRows = orderedItems.map((it) => ({
    id: toNumberIfNumeric(it.itemId),
    paket: result.packageTitle,
    kategori: it.kategori || SUBTEST_DEFAULT_KATEGORI[it.subtes] || result.jenisTo,
    jenis_soal: it.jenisSoal,
    subtes: SUBTEST_FULL_NAMES[it.subtes] || it.subtes,
    subtes_akronim: it.subtes,
    materi: it.materi,
    submateri: it.subMateri,
    objektif: it.objektif,
  }));

  const wsSoal = XLSX.utils.json_to_sheet(soalRows, {
    header: [
      'id',
      'paket',
      'kategori',
      'jenis_soal',
      'subtes',
      'subtes_akronim',
      'materi',
      'submateri',
      'objektif',
    ],
  });
  wsSoal['!cols'] = [
    { wch: 10 },
    { wch: 22 },
    { wch: 22 },
    { wch: 15 },
    { wch: 30 },
    { wch: 15 },
    { wch: 26 },
    { wch: 34 },
    { wch: 65 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSoal, 'soal_id');

  XLSX.writeFile(wb, `Export_TO_${sanitizeFileName(result.packageTitle)}.xlsx`);
}