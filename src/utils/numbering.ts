import type {
  SchoolSettings,
  TransactionCategoryType,
  TransactionDirection,
  TransactionRecord,
} from '../types/lpj.ts';

const ROMAN_MONTHS = [
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
];

export function toRomanMonth(dateOrMonth: string | number): string {
  let monthNum = 1;
  if (typeof dateOrMonth === 'number') {
    monthNum = dateOrMonth;
  } else if (typeof dateOrMonth === 'string') {
    const trimmed = dateOrMonth.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
      monthNum = parseInt(trimmed.slice(5, 7), 10);
    } else if (/^\d{1,2}$/.test(trimmed)) {
      monthNum = parseInt(trimmed, 10);
    }
  }
  if (!Number.isFinite(monthNum) || monthNum < 1 || monthNum > 12) {
    monthNum = new Date().getMonth() + 1;
  }
  return ROMAN_MONTHS[monthNum - 1] || 'I';
}

export function getMonthTwoDigits(dateStr: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test((dateStr || '').trim())) {
    return dateStr.trim().slice(5, 7);
  }
  return String(new Date().getMonth() + 1).padStart(2, '0');
}

export function getYearFourDigits(dateStr: string, fallbackYear: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test((dateStr || '').trim())) {
    return dateStr.trim().slice(0, 4);
  }
  return fallbackYear || String(new Date().getFullYear());
}

export function getUnitCode(settings: Pick<SchoolSettings, 'namaSekolah'>): string {
  const upper = (settings.namaSekolah || '').toUpperCase().trim();
  if (!upper || upper.includes('KIARAPEDES')) {
    return 'REVIT-SMKNK';
  }
  const words = upper
    .replace(/[^A-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'REVIT-SMK';
  const initials = words
    .map((w) => (/^\d+$/.test(w) ? w : w[0]))
    .join('')
    .slice(0, 8);
  return `REVIT-${initials || 'SMK'}`;
}

export function padSeq(n: number): string {
  return String(Math.max(1, Math.floor(n))).padStart(3, '0');
}

export function extractSeqNumber(value: string | undefined, tahun?: string): number {
  if (!value || typeof value !== 'string') return 0;
  const trimmed = value.trim();
  if (!trimmed) return 0;

  // Format baru: 001/SP/REVIT-SMKNK/XI/2026
  const leadingMatch = trimmed.match(/^(\d{1,4})\s*\//);
  if (leadingMatch) {
    const parsed = parseInt(leadingMatch[1], 10);
    if (Number.isFinite(parsed) && parsed > 0 && String(parsed) !== tahun) {
      return parsed;
    }
  }

  // Format lama / BKU: BKU-2026-11-001 atau SP/REVIT-SMKNK/2026/001
  const trailingMatch = trimmed.match(/(?:-|\/)(\d{1,4})$/);
  if (trailingMatch) {
    const parsed = parseInt(trailingMatch[1], 10);
    if (
      Number.isFinite(parsed) &&
      parsed > 0 &&
      String(parsed) !== tahun &&
      !(parsed >= 2000 && parsed <= 2099 && trailingMatch[1].length === 4)
    ) {
      return parsed;
    }
  }

  return 0;
}

export function formatOfficialDocNumber(
  seq: number,
  prefix: 'KWT' | 'BKM' | 'SP' | 'BAPB' | 'BAST',
  settings: Pick<SchoolSettings, 'namaSekolah' | 'tahunAnggaran'>,
  tanggal: string
): string {
  const unit = getUnitCode(settings);
  const roman = toRomanMonth(tanggal);
  const tahun = getYearFourDigits(tanggal, settings.tahunAnggaran);
  return `${padSeq(seq)}/${prefix}/${unit}/${roman}/${tahun}`;
}

export function formatBkuNumber(
  seq: number,
  settings: Pick<SchoolSettings, 'tahunAnggaran'>,
  tanggal: string
): string {
  const tahun = getYearFourDigits(tanggal, settings.tahunAnggaran);
  const mm = getMonthTwoDigits(tanggal);
  return `BKU-${tahun}-${mm}-${padSeq(seq)}`;
}

export interface GeneratedDocNumbers {
  noBukti: string;
  noKwitansi: string;
  spNomor: string;
  bapbNomor: string;
  bastNomor: string;
}

export function generateNextDocumentNumbers(
  transactions: TransactionRecord[],
  settings: Pick<SchoolSettings, 'namaSekolah' | 'tahunAnggaran'>,
  tanggal: string,
  direction: TransactionDirection,
  jenisBelanja: TransactionCategoryType,
  excludeTxId?: string
): GeneratedDocNumbers {
  const tahun = getYearFourDigits(tanggal, settings.tahunAnggaran);
  let maxBku = 0;
  let maxReceipt = 0;
  let maxProc = 0;

  for (const tx of transactions) {
    if (excludeTxId && tx.id === excludeTxId) continue;

    const bkuSeq = extractSeqNumber(tx.noBukti, tahun);
    if (bkuSeq > maxBku) maxBku = bkuSeq;

    if (tx.direction === direction) {
      const kwtSeq = extractSeqNumber(tx.noKwitansi, tahun);
      if (kwtSeq > maxReceipt) maxReceipt = kwtSeq;
    }

    if (tx.direction === 'PENGELUARAN' && tx.jenisBelanja !== 'UPAH') {
      const spSeq = extractSeqNumber(tx.pemesanan?.nomorPesanan, tahun);
      const bapbSeq = extractSeqNumber(tx.suratPenerimaan?.nomorSurat, tahun);
      const bastSeq = extractSeqNumber(tx.bast?.nomorBast, tahun);
      const txProcMax = Math.max(spSeq, bapbSeq, bastSeq);
      if (txProcMax > maxProc) maxProc = txProcMax;
    }
  }

  const nextBku = maxBku + 1;
  const nextReceipt = maxReceipt + 1;
  const nextProc = maxProc + 1;

  const receiptPrefix = direction === 'PENERIMAAN' ? 'BKM' : 'KWT';
  const isProc = direction === 'PENGELUARAN' && jenisBelanja !== 'UPAH';
  const procSeq = isProc ? nextProc : nextReceipt;

  return {
    noBukti: formatBkuNumber(nextBku, settings, tanggal),
    noKwitansi: formatOfficialDocNumber(nextReceipt, receiptPrefix, settings, tanggal),
    spNomor: formatOfficialDocNumber(procSeq, 'SP', settings, tanggal),
    bapbNomor: formatOfficialDocNumber(procSeq, 'BAPB', settings, tanggal),
    bastNomor: formatOfficialDocNumber(procSeq, 'BAST', settings, tanggal),
  };
}

export function getSeqLabelFromTransaction(tx: TransactionRecord, tahun?: string): string {
  const fromKwt = extractSeqNumber(tx.noKwitansi, tahun);
  if (fromKwt > 0) return padSeq(fromKwt);
  const fromBku = extractSeqNumber(tx.noBukti, tahun);
  if (fromBku > 0) return padSeq(fromBku);
  return '001';
}

export function renumberTransactionsChronologically(
  transactions: TransactionRecord[],
  settings: SchoolSettings
): TransactionRecord[] {
  const chronological = [...transactions].sort((a, b) => {
    const dateCmp = (a.tanggal || '').localeCompare(b.tanggal || '');
    if (dateCmp !== 0) return dateCmp;
    const createdCmp = (a.createdAt || '').localeCompare(b.createdAt || '');
    if (createdCmp !== 0) return createdCmp;
    return a.id.localeCompare(b.id);
  });

  let bkuSeq = 0;
  let bkmSeq = 0;
  let kwtSeq = 0;
  let procSeq = 0;

  return chronological.map((tx) => {
    bkuSeq += 1;
    const noBukti = formatBkuNumber(bkuSeq, settings, tx.tanggal);

    let noKwitansi: string;
    if (tx.direction === 'PENERIMAAN') {
      bkmSeq += 1;
      noKwitansi = formatOfficialDocNumber(bkmSeq, 'BKM', settings, tx.tanggal);
    } else {
      kwtSeq += 1;
      noKwitansi = formatOfficialDocNumber(kwtSeq, 'KWT', settings, tx.tanggal);
    }

    if (tx.direction === 'PENGELUARAN' && tx.jenisBelanja !== 'UPAH') {
      procSeq += 1;
      const spTanggal = tx.pemesanan?.tanggalPesanan || tx.tanggal;
      const bapbTanggal = tx.suratPenerimaan?.tanggalTerima || tx.tanggal;
      const bastTanggal = tx.bast?.tanggalBast || bapbTanggal || tx.tanggal;

      const spNomor = formatOfficialDocNumber(procSeq, 'SP', settings, spTanggal);
      const bapbNomor = formatOfficialDocNumber(procSeq, 'BAPB', settings, bapbTanggal);
      const bastNomor = formatOfficialDocNumber(procSeq, 'BAST', settings, bastTanggal);

      const oldDasar = tx.bast?.dasarKontrak || '';
      const shouldUpdateDasar =
        !oldDasar.trim() || /^Surat Pesanan Nomor /i.test(oldDasar.trim());

      return {
        ...tx,
        noBukti,
        noKwitansi,
        pemesanan: {
          ...(tx.pemesanan || {}),
          nomorPesanan: spNomor,
          tanggalPesanan: spTanggal,
        },
        suratPenerimaan: {
          ...(tx.suratPenerimaan || {}),
          nomorSurat: bapbNomor,
          tanggalTerima: bapbTanggal,
        },
        bast: {
          ...(tx.bast || {}),
          nomorBast: bastNomor,
          tanggalBast: bastTanggal,
          dasarKontrak: shouldUpdateDasar
            ? `Surat Pesanan Nomor ${spNomor} tanggal ${spTanggal}`
            : oldDasar,
        },
      };
    }

    return {
      ...tx,
      noBukti,
      noKwitansi,
    };
  });
}
