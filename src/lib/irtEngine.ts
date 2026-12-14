import {
  CalculationOutput,
  DepokRosterEntry,
  EngineOptions,
  ItemAnalysisResult,
  JSB_SNPMB_2026,
  MaterialMap,
  ParsedRawDataset,
  StudentResult,
  StudentSubtestResult,
  SubtestKey,
  TKA_SUBTEST_ORDER,
  TopicStat,
  UTBK_SUBTEST_ORDER,
  SUBTEST_DEFAULT_KATEGORI,
  getSubtestOrder,
  SKD_SUBTEST_ORDER,
  SkdScoreMap,
  SkdScoreRecord,
  SKD_PASSING_GRADES,
} from './constants';
import { normalizeAccountKey, normalizeText, parseNumberRanges } from './parsers';

const ALL_SUBTESTS: SubtestKey[] = [...UTBK_SUBTEST_ORDER, ...TKA_SUBTEST_ORDER, ...SKD_SUBTEST_ORDER];

function normPdf(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

function normPpf(p: number): number {
  const pc = Math.min(Math.max(p, 1e-7), 1 - 1e-7);
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  let q: number, r: number;
  if (pc < pLow) {
    q = Math.sqrt(-2 * Math.log(pc));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
           ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (pc <= pHigh) {
    q = pc - 0.5;
    r = q * q;
    return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
           (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  q = Math.sqrt(-2 * Math.log(1 - pc));
  return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
          ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(Math.max(v, lo), hi);
}

function quantile(arr: number[], q: number): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  let s = 0;
  for (let i = 0; i < arr.length; i++) s += arr[i];
  return s / arr.length;
}

function stdDev(arr: number[]): number {
  if (arr.length <= 1) return 0;
  const m = mean(arr);
  let s = 0;
  for (let i = 0; i < arr.length; i++) {
    const d = arr[i] - m;
    s += d * d;
  }
  return Math.sqrt(s / (arr.length - 1));
}

function pearsonCorr(x: number[], y: number[]): number {
  const n = x.length;
  if (n <= 1) return 0;
  const mx = mean(x);
  const my = mean(y);
  let num = 0, dx2 = 0, dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx;
    const dy = y[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const denom = Math.sqrt(dx2 * dy2);
  return denom > 1e-12 ? num / denom : 0;
}

export function zNasToJsbScore(zNas: number, subtes: SubtestKey): number {
  const p = JSB_SNPMB_2026[subtes];
  const expArg = clamp(-(zNas - p.a) / p.b, -30, 30);
  return p.loc + p.scale / (1 + Math.exp(expArg));
}

function matchDepokRoster(
  rawStudents: ParsedRawDataset['students'],
  roster: DepokRosterEntry[]
): {
  matchedByRawIdx: Map<number, DepokRosterEntry>;
  unmatchedRoster: DepokRosterEntry[];
} {
  const matchedByRawIdx = new Map<number, DepokRosterEntry>();
  const unmatchedRoster: DepokRosterEntry[] = [];

  if (roster.length === 0) {
    rawStudents.forEach((st, idx) => {
      if (normalizeText(st.cabang).includes('depok')) {
                matchedByRawIdx.set(idx, {
          idSiswa: '',
          namaLengkap: st.accountName,
          akun: st.accountName,
          kelas: st.cabang,
        });
      }
    });
    return { matchedByRawIdx, unmatchedRoster };
  }

  const exactMap = new Map<string, number[]>();
  const normKeyMap = new Map<string, number[]>();
  rawStudents.forEach((st, idx) => {
    const t = normalizeText(st.accountName);
    const k = normalizeAccountKey(st.accountName);
    if (!exactMap.has(t)) exactMap.set(t, []);
    exactMap.get(t)!.push(idx);
    if (!normKeyMap.has(k)) normKeyMap.set(k, []);
    normKeyMap.get(k)!.push(idx);
  });

  const usedRawIdx = new Set<number>();

  for (const entry of roster) {
    const candidates = [entry.akun, entry.namaLengkap].filter(Boolean);
    let foundIdx = -1;

    for (const cand of candidates) {
      const hit = exactMap.get(normalizeText(cand))?.find((i) => !usedRawIdx.has(i));
      if (hit !== undefined) {
        foundIdx = hit;
        break;
      }
    }

    if (foundIdx < 0) {
      for (const cand of candidates) {
        const hit = normKeyMap.get(normalizeAccountKey(cand))?.find((i) => !usedRawIdx.has(i));
        if (hit !== undefined) {
          foundIdx = hit;
          break;
        }
      }
    }

    if (foundIdx < 0) {
      for (const cand of candidates) {
        const k = normalizeAccountKey(cand);
        if (k.length < 5) continue;
        const idx = rawStudents.findIndex((st, i) => {
          if (usedRawIdx.has(i)) return false;
          const rk = normalizeAccountKey(st.accountName);
          return rk.includes(k) || k.includes(rk);
        });
        if (idx >= 0) {
          foundIdx = idx;
          break;
        }
      }
    }

    if (foundIdx >= 0) {
      usedRawIdx.add(foundIdx);
      matchedByRawIdx.set(foundIdx, entry);
    } else {
      unmatchedRoster.push(entry);
    }
  }

  return { matchedByRawIdx, unmatchedRoster };
}

export function runIrtPipeline(
  raw: ParsedRawDataset,
  materialMap: MaterialMap,
  depokRoster: DepokRosterEntry[],
  options: EngineOptions,
  skdScoreMap?: SkdScoreMap
): CalculationOutput {
    const isSkd = options.examMode === 'SKD';

  const lookupSkd = (accountName: string, displayName: string): SkdScoreRecord | undefined => {
    if (!skdScoreMap || skdScoreMap.size === 0) return undefined;
    return (
      skdScoreMap.get(normalizeText(accountName)) ??
      skdScoreMap.get(normalizeAccountKey(accountName)) ??
      skdScoreMap.get(normalizeText(displayName)) ??
      skdScoreMap.get(normalizeAccountKey(displayName))
    );
  };

  const activeSubtests = getSubtestOrder(options.examMode);
  const activeSet = new Set<SubtestKey>(activeSubtests);
  const nStudents = raw.students.length;
  const nItems = raw.items.length;

  const { matchedByRawIdx, unmatchedRoster } = matchDepokRoster(raw.students, depokRoster);
  const depokRawIndices = new Set<number>(matchedByRawIdx.keys());

  const manualNoToSubtes = new Map<number, SubtestKey>();
  activeSubtests.forEach((subKey) => {
    const nums = parseNumberRanges(options.manualRanges[subKey] || '');
    nums.forEach((no) => manualNoToSubtes.set(no, subKey));
  });
  const manualEssaySet = new Set<number>(parseNumberRanges(options.manualEssayNumbers || ''));

  const subtestItemColIndices = {} as Record<SubtestKey, number[]>;
  const studentSubtestMap = {} as Record<SubtestKey, StudentSubtestResult[]>;
  const subtestSummary = {} as CalculationOutput['subtestSummary'];
  ALL_SUBTESTS.forEach((k) => {
    subtestItemColIndices[k] = [];
    studentSubtestMap[k] = raw.students.map(() => ({
      benar: 0, totalSoal: 0, theta: 0, zLocal: 0, zNational: 0, score: 0,
    }));
    subtestSummary[k] = {
      questionCount: 0, anomalousCount: 0, medianAll: 0, meanAll: 0,
      medianDepok: null, meanDepok: null, maxAll: 0,
    };
  });

  // Prioritas pemetaan subtes: 1) Sebaran Materi (by ID), 2) Deteksi Nama File (TKA terpisah), 3) Rentang Manual
  const itemMeta = raw.items.map((hdr) => {
    const mat = materialMap.get(hdr.itemId);
    const matSubtes = mat?.subtes && activeSet.has(mat.subtes) ? mat.subtes : null;
    const fileSubtes = hdr.detectedSubtes && activeSet.has(hdr.detectedSubtes) ? hdr.detectedSubtes : null;
    const subtes = matSubtes ?? fileSubtes ?? manualNoToSubtes.get(hdr.noUrut) ?? null;

    const isManualEssay = manualEssaySet.has(hdr.noUrut);
    const jenisSoal = isManualEssay ? 'Essay' : mat?.jenisSoal ?? 'Pilihan Ganda';
    if (subtes) {
      subtestItemColIndices[subtes].push(hdr.colIndex);
    }
    return {
      hdr,
      kategori: mat?.kategori || (subtes ? SUBTEST_DEFAULT_KATEGORI[subtes] : options.jenisTo || options.examMode),
      subtes,
      noSubtes: mat?.noSubtes ?? 0,
      jenisSoal,
      materi: mat?.materi ?? 'Belum Dipetakan',
      subMateri: mat?.subMateri ?? '-',
      objektif: mat?.objektif ?? '-',
    };
  });

  activeSubtests.forEach((subKey) => {
    subtestItemColIndices[subKey].forEach((colIdx, idx) => {
      if (!itemMeta[colIdx].noSubtes) {
        itemMeta[colIdx].noSubtes = idx + 1;
      }
    });
  });

  const totalBenarAll = raw.students.map((s) => s.totalBenar);
  const activeMask = totalBenarAll.map((t) => t > 0);
  const activeCount = activeMask.filter(Boolean).length;

  const D = 1.7;
  const grid41 = Array.from({ length: 41 }, (_, k) => -4 + (8 * k) / 40);
  const rawW41 = grid41.map(normPdf);
  const sumW41 = rawW41.reduce((a, b) => a + b, 0);
  const g41 = rawW41.map((w) => w / sumW41);

  const grid61 = Array.from({ length: 61 }, (_, k) => -4 + (8 * k) / 60);
  const rawW61 = grid61.map(normPdf);
  const sumW61 = rawW61.reduce((a, b) => a + b, 0);
  const g61 = rawW61.map((w) => w / sumW61);

  const itemResults: ItemAnalysisResult[] = [];
  const l0Acc = new Float64Array(nStudents);
  const eL0Acc = new Float64Array(nStudents);
  const vL0Acc = new Float64Array(nStudents);
  const validItemColsGlobal: { colIndex: number; pAll: number }[] = [];

  for (const subKey of activeSubtests) {
    
    const cols = subtestItemColIndices[subKey];
    const m = cols.length;
    if (m === 0) continue;

    const subSum = raw.students.map((st) => {
      let s = 0;
      for (let j = 0; j < m; j++) s += st.responses[cols[j]];
      return s;
    });

    const calIndices: number[] = [];
    for (let i = 0; i < nStudents; i++) {
      if (activeMask[i] && subSum[i] > 0) calIndices.push(i);
    }
    const effCalIndices =
      calIndices.length >= 5 ? calIndices : raw.students.map((_, i) => i).filter((i) => activeMask[i]);
    const totCal = effCalIndices.map((i) => totalBenarAll[i]);
    const q15Cutoff = quantile(totCal, 0.15);
    const low15Indices = effCalIndices.filter((i) => totalBenarAll[i] <= q15Cutoff);

    const pAllArr = new Array<number>(m);
    const pDepokArr = new Array<number | null>(m);
    const pLowArr = new Array<number>(m);
    const rPbisArr = new Array<number>(m);
    const aVec = new Array<number>(m);
    const bVec = new Array<number>(m);
    const cVec = new Array<number>(m);
    const cSourceArr = new Array<ItemAnalysisResult['cSource']>(m);

    const depokActiveInSub = effCalIndices.filter((i) => depokRawIndices.has(i));

    for (let j = 0; j < m; j++) {
      const cIdx = cols[j];
      const itemRespCal = effCalIndices.map((i) => raw.students[i].responses[cIdx]);
      const pAll = mean(itemRespCal);
      pAllArr[j] = pAll;

      pDepokArr[j] =
        depokActiveInSub.length > 0
          ? mean(depokActiveInSub.map((i) => raw.students[i].responses[cIdx]))
          : null;

      const pLow = low15Indices.length > 0
        ? mean(low15Indices.map((i) => raw.students[i].responses[cIdx]))
        : pAll * 0.5;
      pLowArr[j] = pLow;

      const restTotal = effCalIndices.map((i, k) => totCal[k] - itemRespCal[k]);
      const rPb = pearsonCorr(itemRespCal, restTotal);
      rPbisArr[j] = rPb;

      const jenisLower = itemMeta[cIdx].jenisSoal.toLowerCase();
      let cj = 0;
      let cSrc: ItemAnalysisResult['cSource'] = 'empirical_bounded';
      if (jenisLower.includes('essay') || jenisLower.includes('isian') || jenisLower.includes('uraian')) {
        cj = 0.0;
        cSrc = 'essay_lock';
      } else if (jenisLower.includes('kompleks') || jenisLower.includes('benar-salah') || jenisLower.includes('benar salah')) {
        cj = 0.05;
        cSrc = 'kompleks_lock';
      } else {
        cj = pLow < 0.06 ? 0.02 : clamp(pLow * 0.75, 0.02, 0.20);
        if (pAll <= cj + 0.02) cj = Math.max(0.0, pAll * 0.5);
        cSrc = 'empirical_bounded';
      }
      cVec[j] = cj;
      cSourceArr[j] = cSrc;

      const pStar = clamp((pAll - cj) / Math.max(1 - cj, 1e-6), 0.03, 0.97);
      bVec[j] = clamp(-normPpf(pStar), -2.8, 2.8);

      const zP = normPpf(clamp(pAll, 0.01, 0.99));
      const rBis = clamp((rPb * Math.sqrt(pAll * (1 - pAll))) / Math.max(normPdf(zP), 1e-6), 0.12, 0.85);
      aVec[j] = rPb <= 0 ? 0.15 : clamp(rBis / Math.sqrt(1 - rBis * rBis), 0.15, 2.2);
    }

    if (isSkd) {
      const pgThreshold = SKD_PASSING_GRADES[subKey as 'TWK' | 'TIU' | 'TKP'] ?? 0;
      const subResults: StudentSubtestResult[] = new Array(nStudents);
      const activeScoresAll: number[] = [];
      const activeScoresDepok: number[] = [];

      for (let i = 0; i < nStudents; i++) {
        const st = raw.students[i];
        const depokInfo = matchedByRawIdx.get(i);
        const rec = lookupSkd(st.accountName, depokInfo?.namaLengkap ?? st.accountName);
        let score = 0;
        if (rec) {
          score = subKey === 'TWK' ? rec.twk : subKey === 'TIU' ? rec.tiu : rec.tkp;
        } else {
          // Fallback jika tidak ada di file hasil SKD: 5 poin per benar
          score = subSum[i] * 5;
        }
        const passedPg = score >= pgThreshold;
        subResults[i] = {
          benar: subSum[i],
          totalSoal: m,
          theta: 0,
          zLocal: 0,
          zNational: 0,
          score,
          passedPg,
        };
        const isRowActive = activeMask[i] || (rec ? rec.total > 0 : false);
        if (isRowActive && score > 0) {
          activeScoresAll.push(score);
          if (depokRawIndices.has(i)) activeScoresDepok.push(score);
        }
      }
      studentSubtestMap[subKey] = subResults;

      let anomalousCount = 0;
      for (let j = 0; j < m; j++) {
        const cIdx = cols[j];
        const meta = itemMeta[cIdx];
        const isAnomalous = rPbisArr[j] <= 0;
        if (isAnomalous) anomalousCount++;
        itemResults.push({
          colIndex: cIdx,
          noUrut: meta.hdr.noUrut,
          noSubtes: meta.noSubtes,
          itemId: meta.hdr.itemId,
          subtes: subKey,
          kategori: meta.kategori,
          jenisSoal: meta.jenisSoal,
          materi: meta.materi,
          subMateri: meta.subMateri,
          objektif: meta.objektif,
          pAll: pAllArr[j],
          pDepok: pDepokArr[j],
          pLow15: pLowArr[j],
          rPbis: rPbisArr[j],
          a: 0,
          b: 0,
          c: 0,
          cSource: 'empirical_bounded',
          isAnomalous,
          excludedFromScoring: false,
        });
      }

      subtestSummary[subKey] = {
        questionCount: m,
        anomalousCount,
        medianAll: activeScoresAll.length > 0 ? quantile(activeScoresAll, 0.5) : 0,
        meanAll: activeScoresAll.length > 0 ? mean(activeScoresAll) : 0,
        medianDepok: activeScoresDepok.length > 0 ? quantile(activeScoresDepok, 0.5) : null,
        meanDepok: activeScoresDepok.length > 0 ? mean(activeScoresDepok) : null,
        maxAll: activeScoresAll.length > 0 ? Math.max(...activeScoresAll) : 0,
      };
      continue;
    }

    const usedLocalIdx: number[] = [];
    for (let j = 0; j < m; j++) {
      if (!options.dropNegativeRpbis || rPbisArr[j] > 0) usedLocalIdx.push(j);
    }
    if (usedLocalIdx.length === 0) {
      for (let j = 0; j < m; j++) usedLocalIdx.push(j);
    }

    const nEm = 10;
    const nGrid = grid41.length;

    for (let iter = 0; iter < nEm; iter++) {
      const logP = usedLocalIdx.map((j) =>
        grid41.map((th) => {
          const z = clamp(D * aVec[j] * (th - bVec[j]), -20, 20);
          return Math.log(clamp(cVec[j] + (1 - cVec[j]) / (1 + Math.exp(-z)), 1e-9, 1 - 1e-9));
        })
      );
      const logQ = usedLocalIdx.map((j) =>
        grid41.map((th) => {
          const z = clamp(D * aVec[j] * (th - bVec[j]), -20, 20);
          return Math.log(1 - clamp(cVec[j] + (1 - cVec[j]) / (1 + Math.exp(-z)), 1e-9, 1 - 1e-9));
        })
      );

      const Nk = new Float64Array(nGrid);
      const Rjk = Array.from({ length: m }, () => new Float64Array(nGrid));
      const postBuf = new Float64Array(nGrid);

      for (let idx = 0; idx < effCalIndices.length; idx++) {
        const stResp = raw.students[effCalIndices[idx]].responses;
        let maxLog = -Infinity;
        for (let k = 0; k < nGrid; k++) {
          let ll = 0;
          for (let u = 0; u < usedLocalIdx.length; u++) {
            const j = usedLocalIdx[u];
            ll += stResp[cols[j]] === 1 ? logP[u][k] : logQ[u][k];
          }
          postBuf[k] = ll;
          if (ll > maxLog) maxLog = ll;
        }
        let sumPost = 0;
        for (let k = 0; k < nGrid; k++) {
          const w = Math.exp(postBuf[k] - maxLog) * g41[k];
          postBuf[k] = w;
          sumPost += w;
        }
        const invSum = sumPost > 0 ? 1 / sumPost : 1 / nGrid;
        for (let k = 0; k < nGrid; k++) {
          const pk = postBuf[k] * invSum;
          Nk[k] += pk;
          for (let u = 0; u < usedLocalIdx.length; u++) {
            const j = usedLocalIdx[u];
            if (stResp[cols[j]] === 1) Rjk[j][k] += pk;
          }
        }
      }

      for (const j of usedLocalIdx) {
        if (rPbisArr[j] <= 0) continue;
        let aj = aVec[j];
        let bj = bVec[j];
        const cj = cVec[j];
        const rj = Rjk[j];

        for (let step = 0; step < 4; step++) {
          let gA = -(Math.log(Math.max(aj, 0.1)) / (0.36 * Math.max(aj, 0.1)));
          let gB = -(bj / 6.25);
          let hAA = 1.0 / (0.36 * Math.max(aj, 0.1) * Math.max(aj, 0.1));
          let hBB = 1.0 / 6.25;
          let hAB = 0;

          for (let k = 0; k < nGrid; k++) {
            const th = grid41[k];
            const z = clamp(D * aj * (th - bj), -20, 20);
            const pStar = 1 / (1 + Math.exp(-z));
            const pj = clamp(cj + (1 - cj) * pStar, 1e-6, 1 - 1e-6);
            const dpDz = (1 - cj) * pStar * (1 - pStar);
            const denom = pj * (1 - pj);
            const factor = dpDz / denom;
            const resid = rj[k] - Nk[k] * pj;
            const dzDa = D * (th - bj);
            const dzDb = -D * aj;

            gA += resid * factor * dzDa;
            gB += resid * factor * dzDb;

            const infoZ = (Nk[k] * dpDz * dpDz) / denom;
            hAA += infoZ * dzDa * dzDa;
            hBB += infoZ * dzDb * dzDb;
            hAB += infoZ * dzDa * dzDb;
          }

          const det = hAA * hBB - hAB * hAB;
          if (det <= 1e-9) break;
          const dA = clamp((hBB * gA - hAB * gB) / det, -0.35, 0.35);
          const dB = clamp((-hAB * gA + hAA * gB) / det, -0.5, 0.5);
          aj = clamp(aj + dA, 0.15, 2.5);
          bj = clamp(bj + dB, -3.2, 3.2);
        }

        aVec[j] = aj;
        bVec[j] = bj;
      }
    }

    const logP61 = usedLocalIdx.map((j) =>
      grid61.map((th) => {
        const z = clamp(D * aVec[j] * (th - bVec[j]), -20, 20);
        return Math.log(clamp(cVec[j] + (1 - cVec[j]) / (1 + Math.exp(-z)), 1e-9, 1 - 1e-9));
      })
    );
    const logQ61 = usedLocalIdx.map((j) =>
      grid61.map((th) => {
        const z = clamp(D * aVec[j] * (th - bVec[j]), -20, 20);
        return Math.log(1 - clamp(cVec[j] + (1 - cVec[j]) / (1 + Math.exp(-z)), 1e-9, 1 - 1e-9));
      })
    );

    const thetaAll = new Array<number>(nStudents);
    for (let i = 0; i < nStudents; i++) {
      const stResp = raw.students[i].responses;
      let maxLog = -Infinity;
      const llArr = new Float64Array(61);
      for (let k = 0; k < 61; k++) {
        let ll = 0;
        for (let u = 0; u < usedLocalIdx.length; u++) {
          const j = usedLocalIdx[u];
          ll += stResp[cols[j]] === 1 ? logP61[u][k] : logQ61[u][k];
        }
        llArr[k] = ll;
        if (ll > maxLog) maxLog = ll;
      }
      let num = 0, den = 0;
      for (let k = 0; k < 61; k++) {
        const w = Math.exp(llArr[k] - maxLog) * g61[k];
        num += grid61[k] * w;
        den += w;
      }
      thetaAll[i] = den > 0 ? num / den : 0;
    }

    for (let j = 0; j < m; j++) {
      if (rPbisArr[j] <= 0.05) continue;
      const cIdx = cols[j];
      validItemColsGlobal.push({ colIndex: cIdx, pAll: pAllArr[j] });
      const aj = aVec[j], bj = bVec[j], cj = cVec[j];
      for (let i = 0; i < nStudents; i++) {
        if (!activeMask[i]) continue;
        const z = clamp(D * aj * (thetaAll[i] - bj), -20, 20);
        const p = clamp(cj + (1 - cj) / (1 + Math.exp(-z)), 1e-6, 1 - 1e-6);
        const q = 1 - p;
        const lp = Math.log(p);
        const lq = Math.log(q);
        const u = raw.students[i].responses[cIdx];
        l0Acc[i] += u === 1 ? lp : lq;
        eL0Acc[i] += p * lp + q * lq;
        const diff = lp - lq;
        vL0Acc[i] += p * q * diff * diff;
      }
    }

    const calThetas = effCalIndices.map((i) => thetaAll[i]);
    let center = 0;
    let spread = 1;
    if (options.useRobustZ) {
      center = quantile(calThetas, 0.5);
      const iqr = quantile(calThetas, 0.75) - quantile(calThetas, 0.25);
      spread = iqr > 1e-6 ? iqr / 1.34898 : Math.max(stdDev(calThetas), 1e-6);
    } else {
      center = mean(calThetas);
      spread = Math.max(stdDev(calThetas), 1e-6);
    }

    const calParam = options.calibration[subKey];
    const subResults: StudentSubtestResult[] = new Array(nStudents);
    const activeScoresAll: number[] = [];
    const activeScoresDepok: number[] = [];

    for (let i = 0; i < nStudents; i++) {
      const zLocal = (thetaAll[i] - center) / spread;
      const zNational = calParam.mu + calParam.sigma * zLocal;
      const score = subSum[i] > 0 ? zNasToJsbScore(zNational, subKey) : 0;
      subResults[i] = {
        benar: subSum[i],
        totalSoal: m,
        theta: thetaAll[i],
        zLocal,
        zNational,
        score,
      };
      if (activeMask[i] && subSum[i] > 0) {
        activeScoresAll.push(score);
        if (depokRawIndices.has(i)) activeScoresDepok.push(score);
      }
    }
    studentSubtestMap[subKey] = subResults;

    let anomalousCount = 0;
    for (let j = 0; j < m; j++) {
      const cIdx = cols[j];
      const meta = itemMeta[cIdx];
      const isAnomalous = rPbisArr[j] <= 0;
      if (isAnomalous) anomalousCount++;
      itemResults.push({
        colIndex: cIdx,
        noUrut: meta.hdr.noUrut,
        noSubtes: meta.noSubtes,
        itemId: meta.hdr.itemId,
        kategori: meta.kategori,
        subtes: subKey,
        jenisSoal: meta.jenisSoal,
        materi: meta.materi,
        subMateri: meta.subMateri,
        objektif: meta.objektif,
        pAll: pAllArr[j],
        pDepok: pDepokArr[j],
        pLow15: pLowArr[j],
        rPbis: rPbisArr[j],
        a: aVec[j],
        b: bVec[j],
        c: cVec[j],
        cSource: cSourceArr[j],
        isAnomalous,
        excludedFromScoring: options.dropNegativeRpbis && isAnomalous,
      });
    }

    subtestSummary[subKey] = {
      questionCount: m,
      anomalousCount,
      medianAll: activeScoresAll.length > 0 ? quantile(activeScoresAll, 0.5) : 0,
      meanAll: activeScoresAll.length > 0 ? mean(activeScoresAll) : 0,
      medianDepok: activeScoresDepok.length > 0 ? quantile(activeScoresDepok, 0.5) : null,
      meanDepok: activeScoresDepok.length > 0 ? mean(activeScoresDepok) : null,
      maxAll: activeScoresAll.length > 0 ? Math.max(...activeScoresAll) : 0,
    };
  }

  const populatedSubtests = activeSubtests.filter((s) => subtestItemColIndices[s].length > 0);
  const divisor = populatedSubtests.length || 1;
  const globalPAllVec = validItemColsGlobal.map((v) => v.pAll);

  const studentsOut: StudentResult[] = raw.students.map((st, i) => {
    const depokInfo = matchedByRawIdx.get(i);
    const subObj = {} as Record<SubtestKey, StudentSubtestResult>;
    let sumScore = 0;
    const skdRec = isSkd ? lookupSkd(st.accountName, depokInfo?.namaLengkap ?? st.accountName) : undefined;
    const isRowActive = isSkd ? (activeMask[i] || (skdRec ? skdRec.total > 0 : false)) : activeMask[i];

    const headlineScore = isSkd
      ? (skdRec ? skdRec.total : subObj.TWK.score + subObj.TIU.score + subObj.TKP.score)
      : (activeMask[i] ? sumScore / divisor : 0);

    const skdStatus: 'PG' | 'TL' | null = isSkd
      ? (
          subObj.TWK.score >= SKD_PASSING_GRADES.TWK &&
          subObj.TIU.score >= SKD_PASSING_GRADES.TIU &&
          subObj.TKP.score >= SKD_PASSING_GRADES.TKP
            ? 'PG'
            : 'TL'
        )
      : null;
    ALL_SUBTESTS.forEach((s) => {
      subObj[s] = studentSubtestMap[s][i];
    });
    populatedSubtests.forEach((s) => {
      sumScore += subObj[s].score;
    });
    const avgScore = activeMask[i] ? sumScore / divisor : 0;

    const lz = activeMask[i] && vL0Acc[i] > 1e-6 ? (l0Acc[i] - eL0Acc[i]) / Math.sqrt(vL0Acc[i]) : 0;
    const pCorr =
      activeMask[i] && validItemColsGlobal.length > 5
        ? pearsonCorr(
            validItemColsGlobal.map((v) => st.responses[v.colIndex]),
            globalPAllVec
          )
        : 0;

    return {
      rawIndex: i,
      accountName: st.accountName,
      idSiswa: depokInfo?.idSiswa ?? '',
      displayName: depokInfo ? depokInfo.namaLengkap : st.accountName,
      kelas: depokInfo?.kelas || st.cabang || '-',
      cabang: st.cabang,
      isDepok: Boolean(depokInfo),
      isActive: isRowActive,
      totalBenar: st.totalBenar,
      totalSoal: nItems,
      subtests: subObj,
      averageScore: headlineScore,
      rankAll: null,
      rankDepok: null,
      personFitLz: lz,
      personCorr: pCorr,
      isAberrant: activeMask[i] && lz < -2.0,
      responses: st.responses,
      skdStatus,
      skdFromResultFile: Boolean(skdRec),
    };
  });

    const sortedAll = studentsOut
    .filter((s) => s.isActive)
    .sort((a, b) => {
      if (isSkd) {
        const pgDiff = (b.skdStatus === 'PG' ? 1 : 0) - (a.skdStatus === 'PG' ? 1 : 0);
        if (pgDiff !== 0) return pgDiff;
        if (b.averageScore !== a.averageScore) return b.averageScore - a.averageScore;
        if (b.subtests.TKP.score !== a.subtests.TKP.score) return b.subtests.TKP.score - a.subtests.TKP.score;
        if (b.subtests.TIU.score !== a.subtests.TIU.score) return b.subtests.TIU.score - a.subtests.TIU.score;
        return b.subtests.TWK.score - a.subtests.TWK.score;
      }
      return b.averageScore - a.averageScore || b.totalBenar - a.totalBenar;
    })

  const sortedDepok = sortedAll.filter((s) => s.isDepok);
  sortedDepok.forEach((s, idx) => {
    s.rankDepok = idx + 1;
  });

  const topicStats: TopicStat[] = [];
  for (const subKey of activeSubtests) {
    const subItems = itemResults.filter((it) => it.subtes === subKey);
    const byMateri = new Map<string, ItemAnalysisResult[]>();
    for (const it of subItems) {
      if (!byMateri.has(it.materi)) byMateri.set(it.materi, []);
      byMateri.get(it.materi)!.push(it);
    }

    byMateri.forEach((list, materi) => {
      const bySub = new Map<string, ItemAnalysisResult[]>();
      list.forEach((it) => {
        if (!bySub.has(it.subMateri)) bySub.set(it.subMateri, []);
        bySub.get(it.subMateri)!.push(it);
      });

      const subTopics = Array.from(bySub.entries()).map(([subMateri, sList]) => {
        const depokVals = sList.map((x) => x.pDepok).filter((v): v is number => v !== null);
        return {
          subMateri,
          questionCount: sList.length,
          avgAccAll: mean(sList.map((x) => x.pAll)),
          avgAccDepok: depokVals.length > 0 ? mean(depokVals) : null,
        };
      });

      const depokValsAll = list.map((x) => x.pDepok).filter((v): v is number => v !== null);
      topicStats.push({
        subtes: subKey,
        materi,
        questionCount: list.length,
        avgAccAll: mean(list.map((x) => x.pAll)),
        avgAccDepok: depokValsAll.length > 0 ? mean(depokValsAll) : null,
        subTopics,
      });
    });
  }

  return {
    examMode: options.examMode,
    activeSubtests,
    packageTitle: options.packageTitle || raw.fileName.replace(/\.[^.]+$/, ''),
    totalParticipants: nStudents,
    activeParticipants: activeCount,
    zeroParticipants: nStudents - activeCount,
    depokMatchedCount: depokRawIndices.size,
    depokUnmatched: unmatchedRoster,
    items: itemResults,
    students: studentsOut,
    topicStats,
    subtestSummary,
    jenisTo: options.jenisTo || options.examMode,
    examDate: options.examDate || new Date().toISOString().slice(0, 10),
  };
}