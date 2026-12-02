import {
  GoodsReceiptPhoto,
  MaterialItem,
  RabCategory,
  RabSubItem,
  TaxBreakdown,
  TaxConfig,
  TransactionCategoryType,
  TransactionRecord,
} from '../types/lpj';

export function formatRupiah(value: number): string {
  const rounded = Math.round(value || 0);
  const absFormatted = new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.abs(rounded));
  return rounded < 0 ? `-Rp ${absFormatted}` : `Rp ${absFormatted}`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value || 0);
}

const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function getMonthNameID(monthIndex1to12: number): string {
  return BULAN_ID[monthIndex1to12 - 1] || '';
}

export function formatDateID(dateStr: string): string {
  if (!dateStr) return '-';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const year = parts[0];
  const monthIdx = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  if (monthIdx < 0 || monthIdx > 11 || isNaN(day)) return dateStr;
  return `${day} ${BULAN_ID[monthIdx]} ${year}`;
}

export function formatDateShortID(dateStr: string): string {
  if (!dateStr) return '-';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function terbilangRaw(n: number): string {
  const satuan = [
    '',
    'Satu',
    'Dua',
    'Tiga',
    'Empat',
    'Lima',
    'Enam',
    'Tujuh',
    'Delapan',
    'Sembilan',
    'Sepuluh',
    'Sebelas',
  ];

  const num = Math.floor(Math.abs(n));
  if (num === 0) return '';
  if (num < 12) return satuan[num];
  if (num < 20) return `${terbilangRaw(num - 10)} Belas`;
  if (num < 100) {
    const puluhan = Math.floor(num / 10);
    const sisa = num % 10;
    return `${satuan[puluhan]} Puluh${sisa > 0 ? ' ' + terbilangRaw(sisa) : ''}`;
  }
  if (num < 200) {
    const sisa = num - 100;
    return `Seratus${sisa > 0 ? ' ' + terbilangRaw(sisa) : ''}`;
  }
  if (num < 1000) {
    const ratusan = Math.floor(num / 100);
    const sisa = num % 100;
    return `${satuan[ratusan]} Ratus${sisa > 0 ? ' ' + terbilangRaw(sisa) : ''}`;
  }
  if (num < 2000) {
    const sisa = num - 1000;
    return `Seribu${sisa > 0 ? ' ' + terbilangRaw(sisa) : ''}`;
  }
  if (num < 1_000_000) {
    const ribuan = Math.floor(num / 1000);
    const sisa = num % 1000;
    return `${terbilangRaw(ribuan)} Ribu${sisa > 0 ? ' ' + terbilangRaw(sisa) : ''}`;
  }
  if (num < 1_000_000_000) {
    const jutaan = Math.floor(num / 1_000_000);
    const sisa = num % 1_000_000;
    return `${terbilangRaw(jutaan)} Juta${sisa > 0 ? ' ' + terbilangRaw(sisa) : ''}`;
  }
  if (num < 1_000_000_000_000) {
    const miliaran = Math.floor(num / 1_000_000_000);
    const sisa = num % 1_000_000_000;
    return `${terbilangRaw(miliaran)} Miliar${sisa > 0 ? ' ' + terbilangRaw(sisa) : ''}`;
  }
  const triliunan = Math.floor(num / 1_000_000_000_000);
  const sisa = num % 1_000_000_000_000;
  return `${terbilangRaw(triliunan)} Triliun${sisa > 0 ? ' ' + terbilangRaw(sisa) : ''}`;
}

export function terbilangRupiah(amount: number): string {
  const rounded = Math.round(amount || 0);
  if (rounded === 0) return 'Nol Rupiah';
  const prefix = rounded < 0 ? 'Minus ' : '';
  return `${prefix}${terbilangRaw(rounded).replace(/\s+/g, ' ').trim()} Rupiah`;
}

/**
 * Menghitung DPP, PPN, PPh 21, PPh 22, PPh 23, dan Netto dibayar secara real-time.
 * Pembulatan mengikuti standar perpajakan Indonesia (pembulatan ke bawah / terdekat rupiah penuh).
 */
export function computeTransactionTax(
  items: MaterialItem[],
  taxConfig: TaxConfig,
  isPenerimaan: boolean = false
): TaxBreakdown {
  const subtotalItems = items.reduce(
    (sum, item) => sum + Math.round((Number(item.volume) || 0) * (Number(item.hargaSatuan) || 0)),
    0
  );

  if (isPenerimaan) {
    return {
      subtotalItems,
      dpp: subtotalItems,
      bruto: subtotalItems,
      ppnAmount: 0,
      pph21Amount: 0,
      pph22Amount: 0,
      pph23Amount: 0,
      totalPajak: 0,
      nettoDibayar: subtotalItems,
    };
  }

  const ppnRate = taxConfig.ppnEnabled ? Math.max(0, Number(taxConfig.ppnRate) || 0) : 0;

  let dpp = subtotalItems;
  let bruto = subtotalItems;
  let ppnAmount = 0;

  if (ppnRate > 0) {
    if (taxConfig.priceMode === 'INCLUDING_PPN') {
      bruto = subtotalItems;
      dpp = Math.round(bruto / (1 + ppnRate / 100));
      ppnAmount = bruto - dpp;
    } else {
      dpp = subtotalItems;
      ppnAmount = Math.floor((dpp * ppnRate) / 100);
      bruto = dpp + ppnAmount;
    }
  } else {
    dpp = subtotalItems;
    bruto = subtotalItems;
    ppnAmount = 0;
  }

  const pph21Amount = taxConfig.pph21Enabled
    ? Math.floor((dpp * (Number(taxConfig.pph21Rate) || 0)) / 100)
    : 0;
  const pph22Amount = taxConfig.pph22Enabled
    ? Math.floor((dpp * (Number(taxConfig.pph22Rate) || 0)) / 100)
    : 0;
  const pph23Amount = taxConfig.pph23Enabled
    ? Math.floor((dpp * (Number(taxConfig.pph23Rate) || 0)) / 100)
    : 0;

  const totalPajak = ppnAmount + pph21Amount + pph22Amount + pph23Amount;
  const nettoDibayar = Math.max(0, bruto - totalPajak);

  return {
    subtotalItems,
    dpp,
    bruto,
    ppnAmount,
    pph21Amount,
    pph22Amount,
    pph23Amount,
    totalPajak,
    nettoDibayar,
  };
}

export function getTransactionBreakdown(tx: TransactionRecord): TaxBreakdown {
  return computeTransactionTax(tx.items, tx.taxConfig, tx.direction === 'PENERIMAAN');
}

export function exportToCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (cell: string | number) => {
    const str = String(cell ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function compressImageToDataUrl(
  file: File,
  maxDimension: number = 420,
  preserveTransparency: boolean = true
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Berkas bukan format gambar yang valid.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const mime = preserveTransparency && file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        const dataUrl = canvas.toDataURL(mime, 0.85);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function getRabLabelInfo(
  rabCategories: RabCategory[],
  rabCategoryId: string,
  rabSubItemId?: string
): {
  category?: RabCategory;
  subItem?: RabSubItem;
  kodeLabel: string;
  fullLabel: string;
} {
  const category = rabCategories.find((c) => c.id === rabCategoryId);
  if (!category) {
    return { kodeLabel: '-', fullLabel: '-' };
  }
  const subItem =
    rabSubItemId && category.subPekerjaan
      ? category.subPekerjaan.find((s) => s.id === rabSubItemId)
      : undefined;
  if (subItem) {
    return {
      category,
      subItem,
      kodeLabel: subItem.kode,
      fullLabel: `${category.kode} — ${category.nama} › ${subItem.kode} — ${subItem.nama}`,
    };
  }
  return {
    category,
    kodeLabel: category.kode,
    fullLabel: `${category.kode} — ${category.nama}`,
  };
}

export function getTransactionNotaPhotos(tx: TransactionRecord): GoodsReceiptPhoto[] {
  if (Array.isArray(tx.lampiranNotaList) && tx.lampiranNotaList.length > 0) {
    return tx.lampiranNotaList;
  }
  if (tx.lampiranNotaDataUrl) {
    return [
      {
        id: `nota-primary-${tx.id}`,
        dataUrl: tx.lampiranNotaDataUrl,
        caption: `Foto Nota / Faktur ${tx.noNotaToko || tx.noKwitansi} (${tx.rekananNama})`,
        takenAt: tx.tanggal,
      },
    ];
  }
  return [];
}

const DEFAULT_JENIS_LABELS: Record<TransactionCategoryType, string> = {
  MATERIAL: 'Material Bangunan',
  UPAH: 'Upah Tenaga Kerja',
  JASA_SEWA: 'Sewa Alat / Jasa',
  OPERASIONAL: 'Operasional / ATK',
  PENCAIRAN_DANA: 'Pencairan / Dana Masuk',
};

export function getDefaultJenisLabel(jenisBelanja: TransactionCategoryType): string {
  return DEFAULT_JENIS_LABELS[jenisBelanja] || 'Lainnya';
}

export function getTransactionJenisLabel(
  tx: Pick<TransactionRecord, 'jenisBelanja' | 'jenisTransaksiLabel'>
): string {
  const custom = tx.jenisTransaksiLabel?.trim();
  if (custom) return custom;
  return getDefaultJenisLabel(tx.jenisBelanja);
}

