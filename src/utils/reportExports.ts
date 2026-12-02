import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { SchoolSettings, TransactionRecord } from '../types/lpj';
import {
  formatDateID,
  formatDateShortID,
  formatNumber,
  formatRupiah,
  getTransactionBreakdown,
  getTransactionJenisLabel,
  getTransactionNotaPhotos,
} from './formatters';

export interface DailyReportExportRow {
  tx: TransactionRecord;
  debet: number;
  kredit: number;
  ppn: number;
  pph: number;
  saldoBerjalan: number;
}

export interface DailyReportExportPayload {
  settings: SchoolSettings;
  selectedDate: string;
  saldoAwalHari: number;
  todayRows: DailyReportExportRow[];
  totalDebetHari: number;
  totalKreditHari: number;
  totalPpnHari: number;
  totalPphHari: number;
  saldoAkhirHari: number;
  showMaterialDetails: boolean;
}

export interface LaporanNotaExportPayload {
  settings: SchoolSettings;
  periodeLabel: string;
  selectedMonth: string;
  filteredNotas: TransactionRecord[];
  totals: {
    dpp: number;
    ppn: number;
    pph: number;
    bruto: number;
    netto: number;
  };
  docDate: string;
  showItemDetails: boolean;
  showNotaImages: boolean;
}

function getLastTableBottomY(doc: jsPDF, fallbackY: number): number {
  const internal = doc as unknown as { lastAutoTable?: { finalY?: number } };
  return typeof internal.lastAutoTable?.finalY === 'number'
    ? internal.lastAutoTable.finalY
    : fallbackY;
}

function detectImageFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  if (dataUrl.startsWith('data:image/png')) return 'PNG';
  if (dataUrl.startsWith('data:image/webp')) return 'WEBP';
  return 'JPEG';
}

function getImageDimensions(
  dataUrl: string
): Promise<{ width: number; height: number; format: 'PNG' | 'JPEG' | 'WEBP' } | null> {
  return new Promise((resolve) => {
    if (!dataUrl || typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || 1,
        height: img.naturalHeight || 1,
        format: detectImageFormat(dataUrl),
      });
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

async function drawContainedImage(
  doc: jsPDF,
  dataUrl: string | undefined,
  boxX: number,
  boxY: number,
  maxW: number,
  maxH: number
): Promise<boolean> {
  if (!dataUrl) return false;
  const info = await getImageDimensions(dataUrl);
  if (!info) return false;
  try {
    const ratio = Math.min(maxW / info.width, maxH / info.height);
    const drawW = info.width * ratio;
    const drawH = info.height * ratio;
    const offsetX = boxX + (maxW - drawW) / 2;
    const offsetY = boxY + (maxH - drawH) / 2;
    doc.addImage(dataUrl, info.format, offsetX, offsetY, drawW, drawH);
    return true;
  } catch {
    return false;
  }
}

async function drawPdfKopHeader(
  doc: jsPDF,
  settings: SchoolSettings,
  documentTitle: string,
  documentSubtitle: string
): Promise<number> {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const topY = 12;

  await drawContainedImage(doc, settings.logoDinasDataUrl, marginX, topY, 18, 18);
  await drawContainedImage(
    doc,
    settings.logoSekolahDataUrl,
    pageWidth - marginX - 18,
    topY,
    18,
    18
  );

  const centerX = pageWidth / 2;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text((settings.instansiInduk || '').toUpperCase(), centerX, topY + 4, {
    align: 'center',
    maxWidth: pageWidth - marginX * 2 - 42,
  });

  doc.setFontSize(11.5);
  doc.text((settings.namaSekolah || '').toUpperCase(), centerX, topY + 9.5, {
    align: 'center',
    maxWidth: pageWidth - marginX * 2 - 42,
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(settings.alamatSekolah || '', centerX, topY + 14.5, {
    align: 'center',
    maxWidth: pageWidth - marginX * 2 - 42,
  });
  doc.text(settings.teleponEmail || '', centerX, topY + 18.5, {
    align: 'center',
    maxWidth: pageWidth - marginX * 2 - 42,
  });

  const lineY = topY + 21.5;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.7);
  doc.line(marginX, lineY, pageWidth - marginX, lineY);
  doc.setLineWidth(0.25);
  doc.line(marginX, lineY + 1.1, pageWidth - marginX, lineY + 1.1);

  const titleY = lineY + 7;
  doc.setTextColor(2, 6, 23);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(documentTitle.toUpperCase(), centerX, titleY, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(documentSubtitle, centerX, titleY + 4.8, { align: 'center' });
  doc.setFontSize(8);
  doc.text(`${settings.namaProgram} · ${settings.sumberDana}`, centerX, titleY + 9.2, {
    align: 'center',
  });

  return titleY + 13;
}

function drawPdfSignatures(
  doc: jsPDF,
  settings: SchoolSettings,
  tanggalDokumen: string,
  startY: number
): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  let y = startY + 8;

  if (y + 38 > pageHeight - 12) {
    doc.addPage();
    y = 18;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text(
    `${settings.tempatTandaTangan}, ${formatDateID(tanggalDokumen)}`,
    pageWidth - marginX,
    y,
    { align: 'right' }
  );

  y += 5;
  const colWidth = (pageWidth - marginX * 2) / 3;
  const cols = [
    {
      lead: 'Mengetahui / Menyetujui,',
      role: `Kepala ${settings.namaSekolah}`,
      name: settings.kepalaSekolahNama,
      nip: settings.kepalaSekolahNip,
    },
    {
      lead: 'Memeriksa & Memverifikasi,',
      role: 'Ketua Pelaksana / PPK Revit',
      name: settings.ppkNama,
      nip: settings.ppkNip,
    },
    {
      lead: 'Dibuat Oleh,',
      role: 'Bendahara Pengeluaran Revit',
      name: settings.bendaharaNama,
      nip: settings.bendaharaNip,
    },
  ];

  cols.forEach((col, i) => {
    const cx = marginX + colWidth * i + colWidth / 2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(col.lead, cx, y, { align: 'center' });
    doc.setTextColor(71, 85, 105);
    doc.text(col.role, cx, y + 4, { align: 'center', maxWidth: colWidth - 4 });

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(col.name || '-', cx, y + 21, { align: 'center', maxWidth: colWidth - 4 });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`NIP. ${col.nip || '-'}`, cx, y + 25, { align: 'center' });
  });
}

/* ============================================================================
 * 1. BUKU LAPORAN HARIAN -> EXCEL (.xlsx)
 * ========================================================================== */
export function exportDailyReportToExcel(payload: DailyReportExportPayload): void {
  const {
    settings,
    selectedDate,
    saldoAwalHari,
    todayRows,
    totalDebetHari,
    totalKreditHari,
    totalPpnHari,
    totalPphHari,
    saldoAkhirHari,
  } = payload;

  const wb = XLSX.utils.book_new();

  const sheet1Rows: (string | number)[][] = [
    [settings.instansiInduk.toUpperCase()],
    [settings.namaSekolah.toUpperCase()],
    [settings.alamatSekolah],
    [],
    ['BUKU LAPORAN KAS HARIAN & RINCIAN PEMBELIAN MATERIAL'],
    [`Hari / Tanggal: ${formatDateID(selectedDate)}`],
    [`${settings.namaProgram} · ${settings.sumberDana}`],
    [],
    [
      'Saldo Awal Hari',
      saldoAwalHari,
      'Total Penerimaan',
      totalDebetHari,
      'Total Pengeluaran Bruto',
      totalKreditHari,
      'Saldo Akhir Hari',
      saldoAkhirHari,
    ],
    [],
    [
      'No',
      'Tanggal',
      'No. Bukti',
      'No. Kwitansi',
      'No. Nota Toko',
      'Rekanan / Toko',
      'Uraian Transaksi',
      'Rincian Material / Pekerjaan',
      'Debet (Masuk)',
      'Kredit (Bruto)',
      'PPN',
      'PPh 21/22/23',
      'Saldo Berjalan',
    ],
    [
      '-',
      selectedDate,
      '-',
      '-',
      '-',
      '-',
      `Saldo Pindahan Sebelum Tanggal ${formatDateID(selectedDate)}`,
      '',
      0,
      0,
      0,
      0,
      saldoAwalHari,
    ],
  ];

  todayRows.forEach((r, idx) => {
    const itemsSummary = r.tx.items
      .map(
        (it) =>
          `${it.namaBarang} (${formatNumber(it.volume)} ${it.satuan} x ${formatRupiah(
            it.hargaSatuan
          )})`
      )
      .join('; ');
    sheet1Rows.push([
      idx + 1,
      r.tx.tanggal,
      r.tx.noBukti,
      r.tx.noKwitansi,
      r.tx.noNotaToko || '-',
      r.tx.rekananNama,
      r.tx.uraian,
      itemsSummary,
      r.debet,
      r.kredit,
      r.ppn,
      r.pph,
      r.saldoBerjalan,
    ]);
  });

  sheet1Rows.push([
    '',
    '',
    '',
    '',
    '',
    '',
    'JUMLAH MUTASI HARI INI & SALDO AKHIR',
    '',
    totalDebetHari,
    totalKreditHari,
    totalPpnHari,
    totalPphHari,
    saldoAkhirHari,
  ]);

  sheet1Rows.push(
    [],
    [`${settings.tempatTandaTangan}, ${formatDateID(selectedDate)}`],
    ['Kepala Sekolah', '', '', 'Ketua Pelaksana / PPK', '', '', 'Bendahara Pengeluaran'],
    [],
    [],
    [settings.kepalaSekolahNama, '', '', settings.ppkNama, '', '', settings.bendaharaNama],
    [
      `NIP. ${settings.kepalaSekolahNip}`,
      '',
      '',
      `NIP. ${settings.ppkNip}`,
      '',
      '',
      `NIP. ${settings.bendaharaNip}`,
    ]
  );

  const ws1 = XLSX.utils.aoa_to_sheet(sheet1Rows);
  ws1['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 18 },
    { wch: 18 },
    { wch: 16 },
    { wch: 24 },
    { wch: 34 },
    { wch: 44 },
    { wch: 16 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, ws1, 'Laporan Kas Harian');

  // Sheet 2: Rincian Item Material Harian
  const itemRows: (string | number)[][] = [
    [`RINCIAN PEMBELIAN BARANG / MATERIAL — ${formatDateID(selectedDate)}`],
    [],
    [
      'No',
      'No. Bukti',
      'No. Nota Toko',
      'Toko / Rekanan',
      'Nama Barang / Material / Jasa',
      'Volume',
      'Satuan',
      'Harga Satuan (Rp)',
      'Jumlah (Rp)',
    ],
  ];
  let itemIdx = 1;
  todayRows.forEach((r) => {
    r.tx.items.forEach((it) => {
      itemRows.push([
        itemIdx++,
        r.tx.noBukti,
        r.tx.noNotaToko || '-',
        r.tx.rekananNama,
        it.namaBarang,
        it.volume,
        it.satuan,
        it.hargaSatuan,
        Math.round(it.volume * it.hargaSatuan),
      ]);
    });
  });

  const ws2 = XLSX.utils.aoa_to_sheet(itemRows);
  ws2['!cols'] = [
    { wch: 5 },
    { wch: 18 },
    { wch: 16 },
    { wch: 24 },
    { wch: 36 },
    { wch: 10 },
    { wch: 10 },
    { wch: 16 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, ws2, 'Rincian Material');

  XLSX.writeFile(wb, `buku-laporan-harian-${selectedDate}.xlsx`);
}

/* ============================================================================
 * 2. BUKU LAPORAN HARIAN -> PDF (.pdf)
 * ========================================================================== */
export async function exportDailyReportToPdf(
  payload: DailyReportExportPayload
): Promise<void> {
  const {
    settings,
    selectedDate,
    saldoAwalHari,
    todayRows,
    totalDebetHari,
    totalKreditHari,
    totalPpnHari,
    totalPphHari,
    saldoAkhirHari,
    showMaterialDetails,
  } = payload;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const startY = await drawPdfKopHeader(
    doc,
    settings,
    'BUKU LAPORAN KAS HARIAN & RINCIAN PEMBELIAN MATERIAL',
    `Hari / Tanggal: ${formatDateID(selectedDate)}`
  );

  // Summary strip box
  const marginX = 14;
  const pageWidth = doc.internal.pageSize.getWidth();
  const boxW = pageWidth - marginX * 2;
  doc.setDrawColor(30, 41, 59);
  doc.setFillColor(248, 250, 252);
  doc.rect(marginX, startY, boxW, 13, 'FD');

  const summaryCols = [
    { label: 'Saldo Awal Hari', val: formatRupiah(saldoAwalHari) },
    { label: 'Total Penerimaan', val: formatRupiah(totalDebetHari) },
    { label: 'Total Pengeluaran Bruto', val: formatRupiah(totalKreditHari) },
    { label: 'Saldo Akhir Hari', val: formatRupiah(saldoAkhirHari) },
  ];
  const sColW = boxW / 4;
  summaryCols.forEach((sc, i) => {
    const x = marginX + sColW * i + 2.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text(sc.label, x, startY + 4.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(sc.val, x, startY + 10);
  });

  const bodyRows: (string | number)[][] = [
    [
      '-',
      '-',
      `Saldo Pindahan Sebelum Tanggal ${formatDateID(selectedDate)}`,
      '-',
      '-',
      '-',
      '-',
      formatRupiah(saldoAwalHari),
    ],
  ];

  if (todayRows.length === 0) {
    bodyRows.push([
      '-',
      '-',
      `Tidak ada mutasi transaksi tercatat pada tanggal ${formatDateID(selectedDate)}.`,
      '-',
      '-',
      '-',
      '-',
      formatRupiah(saldoAwalHari),
    ]);
  } else {
    todayRows.forEach((row, idx) => {
      const detailLines = [
        row.tx.uraian,
        `Rekanan: ${row.tx.rekananNama}${
          row.tx.noNotaToko ? ` · Nota: ${row.tx.noNotaToko}` : ''
        }`,
      ];
      if (showMaterialDetails && row.tx.items.length > 0) {
        row.tx.items.forEach((it) => {
          detailLines.push(
            `• ${it.namaBarang} (${formatNumber(it.volume)} ${it.satuan} x ${formatRupiah(
              it.hargaSatuan
            )}) = ${formatRupiah(it.volume * it.hargaSatuan)}`
          );
        });
      }
      bodyRows.push([
        idx + 1,
        `${row.tx.noBukti}\n${row.tx.noKwitansi}`,
        detailLines.join('\n'),
        row.debet > 0 ? formatRupiah(row.debet) : '-',
        row.kredit > 0 ? formatRupiah(row.kredit) : '-',
        row.ppn > 0 ? formatRupiah(row.ppn) : '-',
        row.pph > 0 ? formatRupiah(row.pph) : '-',
        formatRupiah(row.saldoBerjalan),
      ]);
    });
  }

  autoTable(doc, {
    startY: startY + 16,
    margin: { left: marginX, right: marginX },
    head: [
      [
        'No',
        'No. Bukti / Kwitansi',
        'Uraian Transaksi & Rincian Material',
        'Debet (Masuk)',
        'Kredit (Bruto)',
        'PPN',
        'PPh 21/22/23',
        'Saldo',
      ],
    ],
    body: bodyRows,
    foot: [
      [
        {
          content: 'JUMLAH MUTASI HARI INI & SALDO AKHIR',
          colSpan: 3,
          styles: { halign: 'right', fontStyle: 'bold' },
        },
        formatRupiah(totalDebetHari),
        formatRupiah(totalKreditHari),
        formatRupiah(totalPpnHari),
        formatRupiah(totalPphHari),
        formatRupiah(saldoAkhirHari),
      ],
    ],
    theme: 'grid',
    styles: {
      fontSize: 7.2,
      cellPadding: 1.8,
      textColor: [15, 23, 42],
      lineColor: [51, 65, 85],
      lineWidth: 0.2,
      valign: 'top',
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      halign: 'center',
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [2, 6, 23],
      fontStyle: 'bold',
      halign: 'right',
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 25 },
      2: { cellWidth: 59 },
      3: { cellWidth: 18, halign: 'right' },
      4: { cellWidth: 18, halign: 'right' },
      5: { cellWidth: 16, halign: 'right' },
      6: { cellWidth: 17, halign: 'right' },
      7: { cellWidth: 21, halign: 'right', fontStyle: 'bold' },
    },
  });

  const finalY = getLastTableBottomY(doc, startY + 40);
  drawPdfSignatures(doc, settings, selectedDate, finalY);

  doc.save(`buku-laporan-harian-${selectedDate}.pdf`);
}

/* ============================================================================
 * 3. LAPORAN NOTA PEMBELIAN -> EXCEL (.xlsx)
 * ========================================================================== */
export function exportLaporanNotaToExcel(payload: LaporanNotaExportPayload): void {
  const { settings, periodeLabel, selectedMonth, filteredNotas, totals, docDate } = payload;
  const wb = XLSX.utils.book_new();

  const sheet1Rows: (string | number)[][] = [
    [settings.instansiInduk.toUpperCase()],
    [settings.namaSekolah.toUpperCase()],
    [settings.alamatSekolah],
    [],
    ['LAPORAN REKAPITULASI NOTA & FAKTUR PEMBELIAN'],
    [`Periode: ${periodeLabel}`],
    [`${settings.namaProgram} · ${settings.sumberDana}`],
    [],
    [
      'No',
      'Tanggal',
      'No. Nota Toko',
      'No. Kwitansi',
      'Jenis Belanja',
      'Nama Toko / Rekanan',
      'Uraian Transaksi',
      'Rincian Barang Nota',
      'DPP (Rp)',
      'PPN (Rp)',
      'PPh 21/22/23 (Rp)',
      'Bruto Nota (Rp)',
      'Netto Bayar (Rp)',
      'Status Pajak',
      'Foto Nota Terlampir',
    ],
  ];

  filteredNotas.forEach((tx, idx) => {
    const bd = getTransactionBreakdown(tx);
    const pphTotal = bd.pph21Amount + bd.pph22Amount + bd.pph23Amount;
    const itemList = tx.items
      .map(
        (it) =>
          `${it.namaBarang} (${formatNumber(it.volume)} ${it.satuan} x ${formatRupiah(
            it.hargaSatuan
          )})`
      )
      .join('; ');

    sheet1Rows.push([
      idx + 1,
      tx.tanggal,
      tx.noNotaToko || '-',
      tx.noKwitansi,
      getTransactionJenisLabel(tx),
      tx.rekananNama,
      tx.uraian,
      itemList,
      bd.dpp,
      bd.ppnAmount,
      pphTotal,
      bd.bruto,
      bd.nettoDibayar,
      tx.taxConfig.statusSetor === 'SUDAH_SETOR' ? 'Sudah Setor' : 'Belum Setor',
      getTransactionNotaPhotos(tx).length > 0
        ? `Ada (${getTransactionNotaPhotos(tx).length} foto)`
        : 'Tidak Ada',
    ]);
  });

  sheet1Rows.push([
    '',
    '',
    '',
    '',
    '',
    '',
    `TOTAL (${filteredNotas.length} NOTA / BUKTI PEMBELIAN)`,
    '',
    totals.dpp,
    totals.ppn,
    totals.pph,
    totals.bruto,
    totals.netto,
    '',
    '',
  ]);

  sheet1Rows.push(
    [],
    [`${settings.tempatTandaTangan}, ${formatDateID(docDate)}`],
    ['Kepala Sekolah', '', '', 'Ketua Pelaksana / PPK', '', '', 'Bendahara Pengeluaran'],
    [],
    [],
    [settings.kepalaSekolahNama, '', '', settings.ppkNama, '', '', settings.bendaharaNama],
    [
      `NIP. ${settings.kepalaSekolahNip}`,
      '',
      '',
      `NIP. ${settings.ppkNip}`,
      '',
      '',
      `NIP. ${settings.bendaharaNip}`,
    ]
  );

  const ws1 = XLSX.utils.aoa_to_sheet(sheet1Rows);
  ws1['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 18 },
    { wch: 18 },
    { wch: 14 },
    { wch: 24 },
    { wch: 30 },
    { wch: 44 },
    { wch: 15 },
    { wch: 14 },
    { wch: 15 },
    { wch: 16 },
    { wch: 16 },
    { wch: 14 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, ws1, 'Rekapitulasi Nota');

  // Sheet 2: Detail Item Nota
  const itemRows: (string | number)[][] = [
    [`RINCIAN BARANG PER NOTA PEMBELIAN — ${periodeLabel}`],
    [],
    [
      'No',
      'Tanggal',
      'No. Nota Toko',
      'No. Kwitansi',
      'Nama Toko / Rekanan',
      'Nama Barang / Material / Jasa',
      'Volume',
      'Satuan',
      'Harga Satuan (Rp)',
      'Jumlah (Rp)',
    ],
  ];
  let itemNo = 1;
  filteredNotas.forEach((tx) => {
    tx.items.forEach((it) => {
      itemRows.push([
        itemNo++,
        tx.tanggal,
        tx.noNotaToko || '-',
        tx.noKwitansi,
        tx.rekananNama,
        it.namaBarang,
        it.volume,
        it.satuan,
        it.hargaSatuan,
        Math.round(it.volume * it.hargaSatuan),
      ]);
    });
  });

  const ws2 = XLSX.utils.aoa_to_sheet(itemRows);
  ws2['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 18 },
    { wch: 18 },
    { wch: 24 },
    { wch: 36 },
    { wch: 10 },
    { wch: 10 },
    { wch: 16 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, ws2, 'Detail Item Nota');

  XLSX.writeFile(wb, `laporan-nota-pembelian-${selectedMonth}-${settings.tahunAnggaran}.xlsx`);
}

/* ============================================================================
 * 4. LAPORAN NOTA PEMBELIAN -> PDF (.pdf)
 * ========================================================================== */
export async function exportLaporanNotaToPdf(
  payload: LaporanNotaExportPayload
): Promise<void> {
  const {
    settings,
    periodeLabel,
    selectedMonth,
    filteredNotas,
    totals,
    docDate,
    showItemDetails,
    showNotaImages,
  } = payload;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const startY = await drawPdfKopHeader(
    doc,
    settings,
    'LAPORAN REKAPITULASI NOTA & FAKTUR PEMBELIAN',
    `Periode: ${periodeLabel}`
  );

  const marginX = 14;
  const bodyRows: (string | number)[][] = [];

  if (filteredNotas.length === 0) {
    bodyRows.push([
      '-',
      '-',
      '-',
      'Tidak ada nota pembelian tercatat pada periode yang dipilih.',
      '-',
      '-',
      '-',
      '-',
      '-',
    ]);
  } else {
    filteredNotas.forEach((tx, idx) => {
      const bd = getTransactionBreakdown(tx);
      const pphTotal = bd.pph21Amount + bd.pph22Amount + bd.pph23Amount;
      const lines = [tx.rekananNama, tx.uraian];
      if (showItemDetails && tx.items.length > 0) {
        tx.items.forEach((it) => {
          lines.push(
            `• ${it.namaBarang} (${formatNumber(it.volume)} ${it.satuan} x ${formatRupiah(
              it.hargaSatuan
            )}) = ${formatRupiah(it.volume * it.hargaSatuan)}`
          );
        });
      }
      bodyRows.push([
        idx + 1,
        formatDateShortID(tx.tanggal),
        `${tx.noNotaToko || '(Tanpa No. Nota)'}\n${tx.noKwitansi}`,
        lines.join('\n'),
        formatRupiah(bd.dpp),
        bd.ppnAmount > 0 ? formatRupiah(bd.ppnAmount) : '-',
        pphTotal > 0 ? formatRupiah(pphTotal) : '-',
        formatRupiah(bd.bruto),
        formatRupiah(bd.nettoDibayar),
      ]);
    });
  }

  autoTable(doc, {
    startY,
    margin: { left: marginX, right: marginX },
    head: [
      [
        'No',
        'Tanggal',
        'No. Nota / Kwitansi',
        'Toko Rekanan & Rincian Barang Nota',
        'DPP',
        'PPN',
        'PPh',
        'Bruto Nota',
        'Netto Bayar',
      ],
    ],
    body: bodyRows,
    foot: [
      [
        {
          content: `TOTAL (${filteredNotas.length} NOTA / BUKTI PEMBELIAN)`,
          colSpan: 4,
          styles: { halign: 'right', fontStyle: 'bold' },
        },
        formatRupiah(totals.dpp),
        formatRupiah(totals.ppn),
        formatRupiah(totals.pph),
        formatRupiah(totals.bruto),
        formatRupiah(totals.netto),
      ],
    ],
    theme: 'grid',
    styles: {
      fontSize: 7,
      cellPadding: 1.7,
      textColor: [15, 23, 42],
      lineColor: [51, 65, 85],
      lineWidth: 0.2,
      valign: 'top',
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      halign: 'center',
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [2, 6, 23],
      fontStyle: 'bold',
      halign: 'right',
    },
    columnStyles: {
      0: { cellWidth: 7, halign: 'center' },
      1: { cellWidth: 16, halign: 'center' },
      2: { cellWidth: 24 },
      3: { cellWidth: 53 },
      4: { cellWidth: 16, halign: 'right' },
      5: { cellWidth: 15, halign: 'right' },
      6: { cellWidth: 15, halign: 'right' },
      7: { cellWidth: 18, halign: 'right', fontStyle: 'bold' },
      8: { cellWidth: 18, halign: 'right', fontStyle: 'bold' },
    },
  });

  const finalY = getLastTableBottomY(doc, startY + 40);
  drawPdfSignatures(doc, settings, docDate, finalY);

  // Embedded Nota Photo Attachments for Physical Archive
  const notaImageCards = filteredNotas.flatMap((tx) => {
    const photos = getTransactionNotaPhotos(tx);
    return photos.map((ph, idx) => ({
      tx,
      photo: ph,
      index: idx,
      total: photos.length,
    }));
  });
  if (showNotaImages && notaImageCards.length > 0) {
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const colGap = 6;
    const cardW = (pageWidth - marginX * 2 - colGap) / 2;
    const cardH = 82;

    doc.addPage();
    let curY = 16;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `LAMPIRAN FOTO / SCAN NOTA ASLI PEMBELIAN (${notaImageCards.length} BERKAS)`,
      marginX,
      curY
    );
    curY += 6;

    for (let i = 0; i < notaImageCards.length; i++) {
      const col = i % 2;
      if (col === 0 && i > 0) {
        curY += cardH + 6;
      }
      if (curY + cardH > pageHeight - 12) {
        doc.addPage();
        curY = 16;
      }
      const x = marginX + col * (cardW + colGap);
      const { tx, photo, index, total } = notaImageCards[i];
      const bd = getTransactionBreakdown(tx);

      doc.setDrawColor(71, 85, 105);
      doc.setFillColor(248, 250, 252);
      doc.rect(x, curY, cardW, cardH, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      const labelSuffix = total > 1 ? ` (${index + 1}/${total})` : '';
      doc.text(
        `${tx.noNotaToko || tx.noKwitansi} — ${tx.rekananNama}${labelSuffix}`,
        x + 3,
        curY + 5,
        {
          maxWidth: cardW - 6,
        }
      );

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(71, 85, 105);
      doc.text(
        `Tanggal: ${formatDateShortID(tx.tanggal)} · Nilai: ${formatRupiah(bd.bruto)}`,
        x + 3,
        curY + 9.5
      );

      await drawContainedImage(
        doc,
        photo.dataUrl,
        x + 3,
        curY + 12,
        cardW - 6,
        cardH - 15
      );
    }
  }

  doc.save(`laporan-nota-pembelian-${selectedMonth}-${settings.tahunAnggaran}.pdf`);
}

/* ============================================================================
 * 5. BUKU KAS UMUM (BKU) LENGKAP -> EXCEL (.xlsx) & PDF (.pdf)
 * ========================================================================== */
export interface BkuExportRow {
  tx: TransactionRecord;
  jenisLabel: string;
  debet: number;
  kredit: number;
  ppn: number;
  pph: number;
  saldoBerjalan: number;
}

export interface BkuExportPayload {
  settings: SchoolSettings;
  periodeLabel: string;
  filenameTag: string;
  saldoAwal: number;
  rows: BkuExportRow[];
  totalDebet: number;
  totalKredit: number;
  totalPpn: number;
  totalPph: number;
  saldoAkhir: number;
  docDate: string;
  showDetails: boolean;
  showAttachments: boolean;
}

export function exportBkuToExcel(payload: BkuExportPayload): void {
  const {
    settings,
    periodeLabel,
    filenameTag,
    saldoAwal,
    rows,
    totalDebet,
    totalKredit,
    totalPpn,
    totalPph,
    saldoAkhir,
    docDate,
  } = payload;

  const wb = XLSX.utils.book_new();

  const sheetRows: (string | number)[][] = [
    [settings.instansiInduk.toUpperCase()],
    [settings.namaSekolah.toUpperCase()],
    [settings.alamatSekolah],
    [],
    ['BUKU KAS UMUM (BKU) — PENERIMAAN & PENGELUARAN DANA'],
    [`Periode: ${periodeLabel}`],
    [`${settings.namaProgram} · ${settings.sumberDana}`],
    [],
    [
      'Saldo Awal Periode',
      saldoAwal,
      'Total Uang Masuk (Debet)',
      totalDebet,
      'Total Uang Keluar (Kredit)',
      totalKredit,
      'Saldo Akhir BKU',
      saldoAkhir,
    ],
    [],
    [
      'No',
      'Tanggal',
      'No. Bukti BKU',
      'No. Kwitansi / Bukti Kas',
      'Jenis / Arah Mutasi',
      'Bank / Rekanan & No. Slip/Nota',
      'Uraian Transaksi',
      'Uang Masuk / Debet (Rp)',
      'Uang Keluar / Kredit (Rp)',
      'PPN (Rp)',
      'PPh (Rp)',
      'Saldo Kas Berjalan (Rp)',
    ],
    [
      '-',
      '-',
      '-',
      '-',
      'SALDO AWAL',
      '-',
      `Saldo Awal Periode (${periodeLabel})`,
      0,
      0,
      0,
      0,
      saldoAwal,
    ],
  ];

  rows.forEach((r, idx) => {
    const sumberInfo =
      r.tx.direction === 'PENERIMAAN'
        ? `${r.tx.danaMasukInfo?.namaBank || r.tx.rekananNama}${
            r.tx.danaMasukInfo?.nomorSlipCek
              ? ` (Slip: ${r.tx.danaMasukInfo.nomorSlipCek})`
              : ''
          }`
        : `${r.tx.rekananNama}${r.tx.noNotaToko ? ` (Nota: ${r.tx.noNotaToko})` : ''}`;

    sheetRows.push([
      idx + 1,
      r.tx.tanggal,
      r.tx.noBukti,
      r.tx.noKwitansi,
      r.jenisLabel,
      sumberInfo,
      r.tx.uraian,
      r.debet,
      r.kredit,
      r.ppn,
      r.pph,
      r.saldoBerjalan,
    ]);
  });

  sheetRows.push([
    '',
    '',
    '',
    '',
    '',
    '',
    `JUMLAH MUTASI (${rows.length} TRANSAKSI) & SALDO AKHIR`,
    totalDebet,
    totalKredit,
    totalPpn,
    totalPph,
    saldoAkhir,
  ]);

  sheetRows.push(
    [],
    [`${settings.tempatTandaTangan}, ${formatDateID(docDate)}`],
    ['Kepala Sekolah', '', '', 'Ketua Pelaksana / PPK', '', '', 'Bendahara Pengeluaran'],
    [],
    [],
    [settings.kepalaSekolahNama, '', '', settings.ppkNama, '', '', settings.bendaharaNama],
    [
      `NIP. ${settings.kepalaSekolahNip}`,
      '',
      '',
      `NIP. ${settings.ppkNip}`,
      '',
      '',
      `NIP. ${settings.bendaharaNip}`,
    ]
  );

  const ws = XLSX.utils.aoa_to_sheet(sheetRows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 18 },
    { wch: 22 },
    { wch: 22 },
    { wch: 28 },
    { wch: 36 },
    { wch: 18 },
    { wch: 18 },
    { wch: 14 },
    { wch: 14 },
    { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Buku Kas Umum');

  XLSX.writeFile(wb, `buku-kas-umum-${filenameTag}.xlsx`);
}

export async function exportBkuToPdf(payload: BkuExportPayload): Promise<void> {
  const {
    settings,
    periodeLabel,
    filenameTag,
    saldoAwal,
    rows,
    totalDebet,
    totalKredit,
    totalPpn,
    totalPph,
    saldoAkhir,
    docDate,
    showDetails,
    showAttachments,
  } = payload;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const startY = await drawPdfKopHeader(
    doc,
    settings,
    'BUKU KAS UMUM (BKU) PENERIMAAN & PENGELUARAN',
    `Periode: ${periodeLabel}`
  );

  const marginX = 14;
  const pageWidth = doc.internal.pageSize.getWidth();
  const boxW = pageWidth - marginX * 2;
  doc.setDrawColor(30, 41, 59);
  doc.setFillColor(248, 250, 252);
  doc.rect(marginX, startY, boxW, 13, 'FD');

  const summaryCols = [
    { label: 'Saldo Awal Periode', val: formatRupiah(saldoAwal) },
    { label: 'Total Uang Masuk (Debet)', val: formatRupiah(totalDebet) },
    { label: 'Total Uang Keluar (Kredit)', val: formatRupiah(totalKredit) },
    { label: 'Saldo Akhir Kas BKU', val: formatRupiah(saldoAkhir) },
  ];
  const sColW = boxW / 4;
  summaryCols.forEach((sc, i) => {
    const x = marginX + sColW * i + 2.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text(sc.label, x, startY + 4.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(sc.val, x, startY + 10);
  });

  const bodyRows: (string | number)[][] = [
    [
      '-',
      '-',
      '-',
      'SALDO AWAL',
      `Saldo Awal Periode (${periodeLabel})`,
      '-',
      '-',
      formatRupiah(saldoAwal),
    ],
  ];

  if (rows.length === 0) {
    bodyRows.push([
      '-',
      '-',
      '-',
      '-',
      'Tidak ada mutasi transaksi tercatat pada periode ini.',
      '-',
      '-',
      formatRupiah(saldoAwal),
    ]);
  } else {
    rows.forEach((r, idx) => {
      const lines: string[] = [r.tx.uraian];
      if (r.tx.direction === 'PENERIMAAN') {
        const dm = r.tx.danaMasukInfo;
        lines.push(
          `Bank/Sumber: ${dm?.namaBank || r.tx.rekananNama}${
            dm?.nomorSlipCek ? ` · No. Slip: ${dm.nomorSlipCek}` : ''
          }`
        );
        if (dm?.namaPengambil) {
          lines.push(`Pengambil: ${dm.namaPengambil}`);
        }
      } else {
        lines.push(
          `Rekanan: ${r.tx.rekananNama}${r.tx.noNotaToko ? ` · Nota: ${r.tx.noNotaToko}` : ''}`
        );
        if (showDetails && r.tx.items.length > 0) {
          r.tx.items.forEach((it) => {
            lines.push(
              `• ${it.namaBarang} (${formatNumber(it.volume)} ${it.satuan} x ${formatRupiah(
                it.hargaSatuan
              )}) = ${formatRupiah(it.volume * it.hargaSatuan)}`
            );
          });
        }
        if (r.ppn > 0 || r.pph > 0) {
          lines.push(`Pajak: PPN ${formatRupiah(r.ppn)} · PPh ${formatRupiah(r.pph)}`);
        }
      }

      bodyRows.push([
        idx + 1,
        formatDateShortID(r.tx.tanggal),
        `${r.tx.noBukti}\n${r.tx.noKwitansi}`,
        r.jenisLabel,
        lines.join('\n'),
        r.debet > 0 ? formatRupiah(r.debet) : '-',
        r.kredit > 0 ? formatRupiah(r.kredit) : '-',
        formatRupiah(r.saldoBerjalan),
      ]);
    });
  }

  autoTable(doc, {
    startY: startY + 16,
    margin: { left: marginX, right: marginX },
    head: [
      [
        'No',
        'Tanggal',
        'No. Bukti / Kwitansi',
        'Jenis Mutasi',
        'Uraian Transaksi & Rincian',
        'Masuk (Debet)',
        'Keluar (Kredit)',
        'Saldo Kas',
      ],
    ],
    body: bodyRows,
    foot: [
      [
        {
          content: `JUMLAH MUTASI (${rows.length} TRANSAKSI · PPN ${formatRupiah(
            totalPpn
          )} · PPh ${formatRupiah(totalPph)})`,
          colSpan: 5,
          styles: { halign: 'right', fontStyle: 'bold' },
        },
        formatRupiah(totalDebet),
        formatRupiah(totalKredit),
        formatRupiah(saldoAkhir),
      ],
    ],
    theme: 'grid',
    styles: {
      fontSize: 6.9,
      cellPadding: 1.6,
      textColor: [15, 23, 42],
      lineColor: [51, 65, 85],
      lineWidth: 0.2,
      valign: 'top',
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      halign: 'center',
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [2, 6, 23],
      fontStyle: 'bold',
      halign: 'right',
    },
    columnStyles: {
      0: { cellWidth: 7, halign: 'center' },
      1: { cellWidth: 16, halign: 'center' },
      2: { cellWidth: 24 },
      3: { cellWidth: 21 },
      4: { cellWidth: 54 },
      5: { cellWidth: 20, halign: 'right' },
      6: { cellWidth: 20, halign: 'right' },
      7: { cellWidth: 20, halign: 'right', fontStyle: 'bold' },
    },
  });

  const finalY = getLastTableBottomY(doc, startY + 40);
  drawPdfSignatures(doc, settings, docDate, finalY);

  if (showAttachments) {
    const attachmentCards = rows.flatMap((r) => {
      const photos = getTransactionNotaPhotos(r.tx);
      return photos.map((ph, idx) => ({
        tx: r.tx,
        photo: ph,
        index: idx,
        total: photos.length,
      }));
    });
    if (attachmentCards.length > 0) {
      const pageHeight = doc.internal.pageSize.getHeight();
      const colGap = 6;
      const cardW = (pageWidth - marginX * 2 - colGap) / 2;
      const cardH = 82;

      doc.addPage();
      let curY = 16;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text(
        `LAMPIRAN BUKTI SLIP BANK & NOTA TRANSAKSI (${attachmentCards.length} BERKAS)`,
        marginX,
        curY
      );
      curY += 6;

      for (let i = 0; i < attachmentCards.length; i++) {
        const col = i % 2;
        if (col === 0 && i > 0) curY += cardH + 6;
        if (curY + cardH > pageHeight - 12) {
          doc.addPage();
          curY = 16;
        }
        const x = marginX + col * (cardW + colGap);
        const { tx, photo, index, total } = attachmentCards[i];
        const bd = getTransactionBreakdown(tx);

        doc.setDrawColor(71, 85, 105);
        doc.setFillColor(248, 250, 252);
        doc.rect(x, curY, cardW, cardH, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(15, 23, 42);
        const suffix = total > 1 ? ` (${index + 1}/${total})` : '';
        doc.text(
          `${tx.noBukti} — ${tx.rekananNama}${suffix}`,
          x + 3,
          curY + 5,
          { maxWidth: cardW - 6 }
        );
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.2);
        doc.setTextColor(71, 85, 105);
        doc.text(
          `${tx.direction === 'PENERIMAAN' ? 'Dana Masuk' : 'Belanja'}: ${formatDateShortID(
            tx.tanggal
          )} · ${formatRupiah(bd.bruto)}`,
          x + 3,
          curY + 9.5
        );
        await drawContainedImage(
          doc,
          photo.dataUrl,
          x + 3,
          curY + 12,
          cardW - 6,
          cardH - 15
        );
      }
    }
  }

  doc.save(`buku-kas-umum-${filenameTag}.pdf`);
}

/* ============================================================================
 * 6. LAPORAN KEUANGAN MINGGUAN (UNTUK PELAPORAN BUKU REKENING) -> EXCEL & PDF
 * ========================================================================== */
export interface WeeklyHonorWorkerRow {
  txId: string;
  tanggal: string;
  noBukti: string;
  uraian: string;
  metodeBayar: 'TUNAI' | 'TRANSFER_BANK';
  nama: string;
  jabatan: string;
  jumlahHari: number;
  upahHarian: number;
  bruto: number;
  pph21: number;
  netto: number;
  keterangan: string;
}

export interface WeeklyReportExportPayload {
  settings: SchoolSettings;
  weekLabel: string;
  startDate: string;
  endDate: string;
  saldoAwalTotal: number;
  saldoAwalBank: number;
  saldoAwalTunai: number;
  saldoAkhirTotal: number;
  saldoAkhirBank: number;
  saldoAkhirTunai: number;
  totalDanaMasuk: number;
  totalAmbilBank: number;
  totalTransferMasuk: number;
  totalBarangBruto: number;
  totalBarangNetto: number;
  totalHonorBruto: number;
  totalHonorPph21: number;
  totalHonorNetto: number;
  totalJasaOperasionalBruto: number;
  totalJasaOperasionalNetto: number;
  totalKeluarBruto: number;
  totalKeluarTransfer: number;
  totalKeluarTunai: number;
  totalPpn: number;
  totalPph: number;
  totalPajakSetor: number;
  totalPajakBelumSetor: number;
  danaMasukTxs: TransactionRecord[];
  barangTxs: TransactionRecord[];
  honorTxs: TransactionRecord[];
  honorWorkers: WeeklyHonorWorkerRow[];
  tambahanTxs: TransactionRecord[];
  allWeekTxs: TransactionRecord[];
  showItemDetails: boolean;
  showAttachments: boolean;
}

export function exportWeeklyReportToExcel(payload: WeeklyReportExportPayload): void {
  const {
    settings,
    weekLabel,
    startDate,
    endDate,
    saldoAwalTotal,
    saldoAwalBank,
    saldoAwalTunai,
    saldoAkhirTotal,
    saldoAkhirBank,
    saldoAkhirTunai,
    totalDanaMasuk,
    totalAmbilBank,
    totalTransferMasuk,
    totalBarangBruto,
    totalHonorBruto,
    totalHonorPph21,
    totalHonorNetto,
    totalJasaOperasionalBruto,
    totalKeluarBruto,
    totalKeluarTransfer,
    totalKeluarTunai,
    totalPpn,
    totalPph,
    totalPajakSetor,
    totalPajakBelumSetor,
    danaMasukTxs,
    barangTxs,
    honorWorkers,
    tambahanTxs,
  } = payload;

  const wb = XLSX.utils.book_new();

  // Sheet 1: Ringkasan Pelaporan Buku Rekening
  const summaryRows: (string | number)[][] = [
    [settings.instansiInduk.toUpperCase()],
    [settings.namaSekolah.toUpperCase()],
    [settings.alamatSekolah],
    [],
    ['LAPORAN KEUANGAN MINGGUAN — PELAPORAN BUKU REKENING'],
    [`Periode Minggu: ${weekLabel} (${formatDateID(startDate)} s.d. ${formatDateID(endDate)})`],
    [`Bank & Rekening Sekolah: ${settings.namaBank} — No. Rek ${settings.nomorRekeningSekolah}`],
    [`Program: ${settings.namaProgram} · Tahun Anggaran ${settings.tahunAnggaran}`],
    [],
    ['REKAPITULASI MUTASI MINGGUAN (REKENING BANK & KAS TUNAI)'],
    ['Pos / Komponen Mutasi', 'Rekening Bank (Rp)', 'Kas Tunai (Rp)', 'Total (Rp)', 'Keterangan'],
    [
      'Saldo Awal Minggu (Sebelum Periode)',
      saldoAwalBank,
      saldoAwalTunai,
      saldoAwalTotal,
      `Per ${formatDateShortID(startDate)}`,
    ],
    [
      'Dana Masuk / Pencairan / Pengambilan Bank (Debet)',
      totalTransferMasuk,
      totalAmbilBank,
      totalDanaMasuk,
      `${danaMasukTxs.length} transaksi masuk`,
    ],
    [
      'Pembelian & Pembelanjaan Barang / Material',
      barangTxs
        .filter((t) => t.metodeBayar === 'TRANSFER_BANK')
        .reduce((s, t) => s + getTransactionBreakdown(t).bruto, 0),
      barangTxs
        .filter((t) => t.metodeBayar === 'TUNAI')
        .reduce((s, t) => s + getTransactionBreakdown(t).bruto, 0),
      totalBarangBruto,
      `${barangTxs.length} nota belanja barang`,
    ],
    [
      'Pembayaran Honor / Upah Tukang',
      payload.honorTxs
        .filter((t) => t.metodeBayar === 'TRANSFER_BANK')
        .reduce((s, t) => s + getTransactionBreakdown(t).bruto, 0),
      payload.honorTxs
        .filter((t) => t.metodeBayar === 'TUNAI')
        .reduce((s, t) => s + getTransactionBreakdown(t).bruto, 0),
      totalHonorBruto,
      `${honorWorkers.length} penerima (PPh 21: ${formatRupiah(totalHonorPph21)}, Netto: ${formatRupiah(totalHonorNetto)})`,
    ],
    [
      'Jasa, Sewa Alat & Tambahan Lain-Lain',
      tambahanTxs
        .filter((t) => t.metodeBayar === 'TRANSFER_BANK')
        .reduce((s, t) => s + getTransactionBreakdown(t).bruto, 0),
      tambahanTxs
        .filter((t) => t.metodeBayar === 'TUNAI')
        .reduce((s, t) => s + getTransactionBreakdown(t).bruto, 0),
      totalJasaOperasionalBruto,
      `${tambahanTxs.length} transaksi jasa/operasional/tambahan`,
    ],
    [
      'Total Pengeluaran Minggu Ini (Kredit Bruto)',
      totalKeluarTransfer,
      totalKeluarTunai,
      totalKeluarBruto,
      `PPN ${formatRupiah(totalPpn)} · PPh ${formatRupiah(totalPph)} (Setor: ${formatRupiah(totalPajakSetor)}, Belum: ${formatRupiah(totalPajakBelumSetor)})`,
    ],
    [
      'Saldo Akhir Minggu (Posisi Buku Rekening & Kas)',
      saldoAkhirBank,
      saldoAkhirTunai,
      saldoAkhirTotal,
      `Per ${formatDateShortID(endDate)}`,
    ],
    [],
    [`${settings.tempatTandaTangan}, ${formatDateID(endDate)}`],
    ['Kepala Sekolah', '', 'Ketua Pelaksana / PPK', '', 'Bendahara Pengeluaran'],
    [],
    [],
    [settings.kepalaSekolahNama, '', settings.ppkNama, '', settings.bendaharaNama],
    [`NIP. ${settings.kepalaSekolahNip}`, '', `NIP. ${settings.ppkNip}`, '', `NIP. ${settings.bendaharaNip}`],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 44 }, { wch: 20 }, { wch: 20 }, { wch: 20 }, { wch: 44 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan Rekening');

  // Sheet 2: Belanja Barang & Material
  const barangRows: (string | number)[][] = [
    ['RINCIAN PEMBELIAN & PEMBELANJAAN BARANG / MATERIAL MINGGUAN'],
    [`Periode: ${weekLabel}`],
    [],
    [
      'No',
      'Tanggal',
      'No. Bukti',
      'No. Nota / Toko',
      'Toko / Rekanan',
      'Metode Bayar',
      'Nama Barang / Material',
      'Spesifikasi',
      'Vol',
      'Satuan',
      'Harga Satuan (Rp)',
      'Jumlah Harga (Rp)',
      'Bruto Nota (Rp)',
      'PPN + PPh (Rp)',
    ],
  ];
  let bIdx = 0;
  barangTxs.forEach((tx) => {
    const bd = getTransactionBreakdown(tx);
    const pajak = bd.totalPajak;
    if (tx.items.length === 0) {
      bIdx += 1;
      barangRows.push([
        bIdx,
        tx.tanggal,
        tx.noBukti,
        tx.noNotaToko || tx.noKwitansi,
        tx.rekananNama,
        tx.metodeBayar === 'TRANSFER_BANK' ? 'Transfer Bank' : 'Tunai',
        tx.uraian,
        '-',
        1,
        'paket',
        bd.bruto,
        bd.bruto,
        bd.bruto,
        pajak,
      ]);
    } else {
      tx.items.forEach((it, itemIdx) => {
        bIdx += 1;
        barangRows.push([
          bIdx,
          tx.tanggal,
          tx.noBukti,
          tx.noNotaToko || tx.noKwitansi,
          tx.rekananNama,
          tx.metodeBayar === 'TRANSFER_BANK' ? 'Transfer Bank' : 'Tunai',
          it.namaBarang,
          it.spesifikasi || '-',
          it.volume,
          it.satuan,
          it.hargaSatuan,
          Math.round((Number(it.volume) || 0) * (Number(it.hargaSatuan) || 0)),
          itemIdx === 0 ? bd.bruto : '',
          itemIdx === 0 ? pajak : '',
        ]);
      });
    }
  });
  barangRows.push(['', '', '', '', '', '', 'TOTAL PEMBELIAN BARANG MINGGU INI', '', '', '', '', '', totalBarangBruto, '']);
  const wsBarang = XLSX.utils.aoa_to_sheet(barangRows);
  wsBarang['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 16 },
    { wch: 18 },
    { wch: 24 },
    { wch: 14 },
    { wch: 28 },
    { wch: 20 },
    { wch: 8 },
    { wch: 10 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, wsBarang, 'Belanja Barang');

  // Sheet 3: Honor Tukang
  const honorRows: (string | number)[][] = [
    ['RINCIAN PEMBAYARAN HONOR / UPAH TUKANG MINGGUAN'],
    [`Periode: ${weekLabel}`],
    [],
    [
      'No',
      'Tanggal',
      'No. Bukti',
      'Kegiatan / Pekerjaan',
      'Metode Bayar',
      'Nama Pekerja / Tukang',
      'Jabatan',
      'HOK (Hari)',
      'Upah Harian (Rp)',
      'Bruto (Rp)',
      'Potongan PPh 21 (Rp)',
      'Netto Diterima (Rp)',
      'Keterangan',
    ],
    ...honorWorkers.map((w, idx) => [
      idx + 1,
      w.tanggal,
      w.noBukti,
      w.uraian,
      w.metodeBayar === 'TRANSFER_BANK' ? 'Transfer Bank' : 'Tunai',
      w.nama,
      w.jabatan,
      w.jumlahHari,
      w.upahHarian,
      w.bruto,
      w.pph21,
      w.netto,
      w.keterangan,
    ]),
    ['', '', '', 'TOTAL HONOR TUKANG MINGGU INI', '', '', '', '', '', totalHonorBruto, totalHonorPph21, totalHonorNetto, ''],
  ];
  const wsHonor = XLSX.utils.aoa_to_sheet(honorRows);
  wsHonor['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 16 },
    { wch: 28 },
    { wch: 14 },
    { wch: 22 },
    { wch: 18 },
    { wch: 10 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsHonor, 'Honor Tukang');

  // Sheet 4: Tambahan Lain & Dana Masuk Bank
  const extraRows: (string | number)[][] = [
    ['RINCIAN DANA MASUK BANK, JASA/SEWA & TAMBAHAN LAINNYA MINGGUAN'],
    [`Periode: ${weekLabel}`],
    [],
    [
      'No',
      'Tanggal',
      'No. Bukti',
      'Kategori',
      'Bank / Rekanan & No. Slip/Nota',
      'Metode Bayar',
      'Uraian / Tambahan',
      'Debet / Masuk (Rp)',
      'Kredit / Keluar (Rp)',
      'Pajak (Rp)',
    ],
  ];
  let eIdx = 0;
  danaMasukTxs.forEach((tx) => {
    eIdx += 1;
    const bd = getTransactionBreakdown(tx);
    extraRows.push([
      eIdx,
      tx.tanggal,
      tx.noBukti,
      tx.danaMasukInfo?.jenisDanaMasuk === 'PENGAMBILAN_BANK' ? 'Pengambilan Bank' : 'Dana Masuk Bank',
      `${tx.danaMasukInfo?.namaBank || tx.rekananNama}${tx.danaMasukInfo?.nomorSlipCek ? ` (Slip: ${tx.danaMasukInfo.nomorSlipCek})` : ''}`,
      tx.metodeBayar === 'TRANSFER_BANK' ? 'Rekening Bank' : 'Tunai Kas',
      tx.uraian,
      bd.bruto,
      0,
      0,
    ]);
  });
  tambahanTxs.forEach((tx) => {
    eIdx += 1;
    const bd = getTransactionBreakdown(tx);
    extraRows.push([
      eIdx,
      tx.tanggal,
      tx.noBukti,
      getTransactionJenisLabel(tx),
      `${tx.rekananNama}${tx.noNotaToko ? ` (Nota: ${tx.noNotaToko})` : ''}`,
      tx.metodeBayar === 'TRANSFER_BANK' ? 'Transfer Bank' : 'Tunai',
      tx.uraian,
      0,
      bd.bruto,
      bd.totalPajak,
    ]);
  });
  const wsExtra = XLSX.utils.aoa_to_sheet(extraRows);
  wsExtra['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 16 },
    { wch: 24 },
    { wch: 28 },
    { wch: 14 },
    { wch: 36 },
    { wch: 18 },
    { wch: 18 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, wsExtra, 'Dana Masuk & Tambahan');

  XLSX.writeFile(wb, `laporan-keuangan-mingguan-${startDate}-sd-${endDate}.xlsx`);
}

export async function exportWeeklyReportToPdf(payload: WeeklyReportExportPayload): Promise<void> {
  const {
    settings,
    weekLabel,
    startDate,
    endDate,
    saldoAwalTotal,
    saldoAwalBank,
    saldoAwalTunai,
    saldoAkhirTotal,
    saldoAkhirBank,
    saldoAkhirTunai,
    totalDanaMasuk,
    totalAmbilBank,
    totalTransferMasuk,
    totalBarangBruto,
    totalHonorBruto,
    totalHonorPph21,
    totalHonorNetto,
    totalJasaOperasionalBruto,
    totalKeluarBruto,
    totalKeluarTransfer,
    totalKeluarTunai,
    totalPpn,
    totalPph,
    danaMasukTxs,
    barangTxs,
    honorTxs,
    honorWorkers,
    tambahanTxs,
    allWeekTxs,
    showItemDetails,
    showAttachments,
  } = payload;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const marginX = 14;
  const pageWidth = doc.internal.pageSize.getWidth();

  const startY = await drawPdfKopHeader(
    doc,
    settings,
    'LAPORAN KEUANGAN MINGGUAN — PELAPORAN BUKU REKENING',
    `Periode: ${weekLabel} (${formatDateID(startDate)} s.d. ${formatDateID(endDate)}) · ${settings.namaBank} (${settings.nomorRekeningSekolah})`
  );

  // A. Tabel Ringkasan Pelaporan Buku Rekening
  autoTable(doc, {
    startY,
    margin: { left: marginX, right: marginX },
    head: [['Pos Mutasi Keuangan Mingguan (Buku Rekening)', 'Rekening Bank', 'Kas Tunai', 'Total']],
    body: [
      ['Saldo Awal Minggu', formatRupiah(saldoAwalBank), formatRupiah(saldoAwalTunai), formatRupiah(saldoAwalTotal)],
      ['(+) Dana Masuk / Pengambilan Bank', formatRupiah(totalTransferMasuk), formatRupiah(totalAmbilBank), formatRupiah(totalDanaMasuk)],
      [
        '(-) Pembelian & Pembelanjaan Barang',
        formatRupiah(barangTxs.filter((t) => t.metodeBayar === 'TRANSFER_BANK').reduce((s, t) => s + getTransactionBreakdown(t).bruto, 0)),
        formatRupiah(barangTxs.filter((t) => t.metodeBayar === 'TUNAI').reduce((s, t) => s + getTransactionBreakdown(t).bruto, 0)),
        formatRupiah(totalBarangBruto),
      ],
      [
        '(-) Honor / Upah Tukang',
        formatRupiah(honorTxs.filter((t) => t.metodeBayar === 'TRANSFER_BANK').reduce((s, t) => s + getTransactionBreakdown(t).bruto, 0)),
        formatRupiah(honorTxs.filter((t) => t.metodeBayar === 'TUNAI').reduce((s, t) => s + getTransactionBreakdown(t).bruto, 0)),
        formatRupiah(totalHonorBruto),
      ],
      [
        '(-) Jasa, Sewa & Tambahan Lain-Lain',
        formatRupiah(tambahanTxs.filter((t) => t.metodeBayar === 'TRANSFER_BANK').reduce((s, t) => s + getTransactionBreakdown(t).bruto, 0)),
        formatRupiah(tambahanTxs.filter((t) => t.metodeBayar === 'TUNAI').reduce((s, t) => s + getTransactionBreakdown(t).bruto, 0)),
        formatRupiah(totalJasaOperasionalBruto),
      ],
      ['Total Pengeluaran Mingguan (Kredit)', formatRupiah(totalKeluarTransfer), formatRupiah(totalKeluarTunai), formatRupiah(totalKeluarBruto)],
    ],
    foot: [
      [
        `SALDO AKHIR MINGGU (PPN ${formatRupiah(totalPpn)} · PPh ${formatRupiah(totalPph)})`,
        formatRupiah(saldoAkhirBank),
        formatRupiah(saldoAkhirTunai),
        formatRupiah(saldoAkhirTotal),
      ],
    ],
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 1.8, textColor: [15, 23, 42], lineColor: [51, 65, 85], lineWidth: 0.2 },
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    footStyles: { fillColor: [241, 245, 249], textColor: [2, 6, 23], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 88 },
      1: { cellWidth: 31, halign: 'right' },
      2: { cellWidth: 31, halign: 'right' },
      3: { cellWidth: 32, halign: 'right', fontStyle: 'bold' },
    },
  });

  let curY = getLastTableBottomY(doc, startY + 45) + 6;

  // B. Dana Masuk / Pengambilan Bank (jika ada)
  if (danaMasukTxs.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(`A. DANA MASUK & PENGAMBILAN BANK (${danaMasukTxs.length} TRANSAKSI)`, marginX, curY);
    autoTable(doc, {
      startY: curY + 2,
      margin: { left: marginX, right: marginX },
      head: [['No', 'Tanggal', 'No. Bukti', 'Bank / Slip / Pengambil', 'Masuk Ke', 'Nominal (Rp)']],
      body: danaMasukTxs.map((tx, idx) => {
        const bd = getTransactionBreakdown(tx);
        const dm = tx.danaMasukInfo;
        return [
          idx + 1,
          formatDateShortID(tx.tanggal),
          tx.noBukti,
          `${dm?.namaBank || tx.rekananNama}${dm?.nomorSlipCek ? ` · Slip ${dm.nomorSlipCek}` : ''}${dm?.namaPengambil ? ` · ${dm.namaPengambil}` : ''}`,
          tx.metodeBayar === 'TUNAI' ? 'Kas Tunai' : 'Rekening Bank',
          formatRupiah(bd.bruto),
        ];
      }),
      theme: 'grid',
      styles: { fontSize: 7, cellPadding: 1.5, textColor: [15, 23, 42], lineColor: [51, 65, 85], lineWidth: 0.2 },
      headStyles: { fillColor: [236, 253, 245], textColor: [6, 78, 59], fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 8, halign: 'center' },
        1: { cellWidth: 18, halign: 'center' },
        2: { cellWidth: 26 },
        3: { cellWidth: 74 },
        4: { cellWidth: 24 },
        5: { cellWidth: 32, halign: 'right', fontStyle: 'bold' },
      },
    });
    curY = getLastTableBottomY(doc, curY + 20) + 6;
  }

  // C. Pembelian & Pembelanjaan Barang
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(`B. PEMBELIAN & PEMBELANJAAN BARANG / MATERIAL (${barangTxs.length} TRANSAKSI)`, marginX, curY);
  autoTable(doc, {
    startY: curY + 2,
    margin: { left: marginX, right: marginX },
    head: [['No', 'Tanggal', 'No. Bukti / Nota', 'Toko & Rincian Barang', 'Metode', 'Pajak', 'Bruto (Rp)']],
    body:
      barangTxs.length === 0
        ? [['-', '-', '-', 'Tidak ada transaksi pembelian barang pada minggu ini.', '-', '-', '-']]
        : barangTxs.map((tx, idx) => {
            const bd = getTransactionBreakdown(tx);
            const lines = [`${tx.uraian} — ${tx.rekananNama}`];
            if (showItemDetails && tx.items.length > 0) {
              tx.items.forEach((it) => {
                lines.push(`• ${it.namaBarang} (${formatNumber(it.volume)} ${it.satuan} x ${formatRupiah(it.hargaSatuan)}) = ${formatRupiah(it.volume * it.hargaSatuan)}`);
              });
            }
            return [
              idx + 1,
              formatDateShortID(tx.tanggal),
              `${tx.noBukti}\n${tx.noNotaToko || tx.noKwitansi}`,
              lines.join('\n'),
              tx.metodeBayar === 'TRANSFER_BANK' ? 'Bank' : 'Tunai',
              bd.totalPajak > 0 ? formatRupiah(bd.totalPajak) : '-',
              formatRupiah(bd.bruto),
            ];
          }),
    foot: [[{ content: 'TOTAL PEMBELIAN BARANG MINGGU INI', colSpan: 6, styles: { halign: 'right', fontStyle: 'bold' } }, formatRupiah(totalBarangBruto)]],
    theme: 'grid',
    styles: { fontSize: 6.9, cellPadding: 1.5, textColor: [15, 23, 42], lineColor: [51, 65, 85], lineWidth: 0.2, valign: 'top' },
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    footStyles: { fillColor: [241, 245, 249], textColor: [2, 6, 23], fontStyle: 'bold', halign: 'right' },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 17, halign: 'center' },
      2: { cellWidth: 26 },
      3: { cellWidth: 71 },
      4: { cellWidth: 14, halign: 'center' },
      5: { cellWidth: 20, halign: 'right' },
      6: { cellWidth: 26, halign: 'right', fontStyle: 'bold' },
    },
  });

  curY = getLastTableBottomY(doc, curY + 25) + 6;

  // D. Honor / Upah Tukang
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(`C. PEMBAYARAN HONOR / UPAH TUKANG (${honorWorkers.length} PENERIMA)`, marginX, curY);
  autoTable(doc, {
    startY: curY + 2,
    margin: { left: marginX, right: marginX },
    head: [['No', 'Tanggal', 'Nama Tukang & Jabatan', 'HOK', 'Upah/Hari', 'Bruto', 'PPh 21', 'Netto (Rp)']],
    body:
      honorWorkers.length === 0
        ? [['-', '-', 'Tidak ada pembayaran honor tukang pada minggu ini.', '-', '-', '-', '-', '-']]
        : honorWorkers.map((w, idx) => [
            idx + 1,
            formatDateShortID(w.tanggal),
            `${w.nama} (${w.jabatan})\n${w.noBukti} · ${w.uraian}`,
            formatNumber(w.jumlahHari),
            formatRupiah(w.upahHarian),
            formatRupiah(w.bruto),
            w.pph21 > 0 ? formatRupiah(w.pph21) : '-',
            formatRupiah(w.netto),
          ]),
    foot: [
      [
        { content: 'TOTAL HONOR TUKANG', colSpan: 5, styles: { halign: 'right', fontStyle: 'bold' } },
        formatRupiah(totalHonorBruto),
        formatRupiah(totalHonorPph21),
        formatRupiah(totalHonorNetto),
      ],
    ],
    theme: 'grid',
    styles: { fontSize: 6.9, cellPadding: 1.5, textColor: [15, 23, 42], lineColor: [51, 65, 85], lineWidth: 0.2, valign: 'top' },
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    footStyles: { fillColor: [241, 245, 249], textColor: [2, 6, 23], fontStyle: 'bold', halign: 'right' },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 17, halign: 'center' },
      2: { cellWidth: 63 },
      3: { cellWidth: 12, halign: 'right' },
      4: { cellWidth: 20, halign: 'right' },
      5: { cellWidth: 22, halign: 'right' },
      6: { cellWidth: 18, halign: 'right' },
      7: { cellWidth: 22, halign: 'right', fontStyle: 'bold' },
    },
  });

  curY = getLastTableBottomY(doc, curY + 25) + 6;

  // E. Jasa, Sewa & Tambahan Lain-Lain
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(`D. JASA, SEWA ALAT & TAMBAHAN LAIN-LAIN (${tambahanTxs.length} TRANSAKSI)`, marginX, curY);
  autoTable(doc, {
    startY: curY + 2,
    margin: { left: marginX, right: marginX },
    head: [['No', 'Tanggal', 'No. Bukti', 'Jenis & Uraian Tambahan', 'Metode', 'Pajak', 'Bruto (Rp)']],
    body:
      tambahanTxs.length === 0
        ? [['-', '-', '-', 'Tidak ada biaya jasa/sewa atau tambahan lainnya pada minggu ini.', '-', '-', '-']]
        : tambahanTxs.map((tx, idx) => {
            const bd = getTransactionBreakdown(tx);
            const jenis = getTransactionJenisLabel(tx);
            const lines = [`[${jenis}] ${tx.uraian} — ${tx.rekananNama}`];
            if (showItemDetails && tx.items.length > 0) {
              tx.items.forEach((it) => {
                lines.push(`• ${it.namaBarang} (${formatNumber(it.volume)} ${it.satuan} x ${formatRupiah(it.hargaSatuan)})`);
              });
            }
            return [
              idx + 1,
              formatDateShortID(tx.tanggal),
              tx.noBukti,
              lines.join('\n'),
              tx.metodeBayar === 'TRANSFER_BANK' ? 'Bank' : 'Tunai',
              bd.totalPajak > 0 ? formatRupiah(bd.totalPajak) : '-',
              formatRupiah(bd.bruto),
            ];
          }),
    foot: [[{ content: 'TOTAL JASA & TAMBAHAN LAINNYA', colSpan: 6, styles: { halign: 'right', fontStyle: 'bold' } }, formatRupiah(totalJasaOperasionalBruto)]],
    theme: 'grid',
    styles: { fontSize: 6.9, cellPadding: 1.5, textColor: [15, 23, 42], lineColor: [51, 65, 85], lineWidth: 0.2, valign: 'top' },
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    footStyles: { fillColor: [241, 245, 249], textColor: [2, 6, 23], fontStyle: 'bold', halign: 'right' },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 17, halign: 'center' },
      2: { cellWidth: 26 },
      3: { cellWidth: 71 },
      4: { cellWidth: 14, halign: 'center' },
      5: { cellWidth: 20, halign: 'right' },
      6: { cellWidth: 26, halign: 'right', fontStyle: 'bold' },
    },
  });

  const finalY = getLastTableBottomY(doc, curY + 35);
  drawPdfSignatures(doc, settings, endDate, finalY);

  if (showAttachments) {
    const attachmentCards = allWeekTxs.flatMap((tx) => {
      const photos = getTransactionNotaPhotos(tx);
      return photos.map((ph, idx) => ({ tx, photo: ph, index: idx, total: photos.length }));
    });
    if (attachmentCards.length > 0) {
      const pageHeight = doc.internal.pageSize.getHeight();
      const colGap = 6;
      const cardW = (pageWidth - marginX * 2 - colGap) / 2;
      const cardH = 82;

      doc.addPage();
      let pY = 16;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(`LAMPIRAN BUKTI NOTA & SLIP BANK MINGGUAN (${attachmentCards.length} BERKAS)`, marginX, pY);
      pY += 6;

      for (let i = 0; i < attachmentCards.length; i++) {
        const col = i % 2;
        if (col === 0 && i > 0) pY += cardH + 6;
        if (pY + cardH > pageHeight - 12) {
          doc.addPage();
          pY = 16;
        }
        const x = marginX + col * (cardW + colGap);
        const { tx, photo, index, total } = attachmentCards[i];
        const bd = getTransactionBreakdown(tx);
        doc.setDrawColor(71, 85, 105);
        doc.setFillColor(248, 250, 252);
        doc.rect(x, pY, cardW, cardH, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.text(
          `${tx.noBukti} — ${tx.rekananNama}${total > 1 ? ` (${index + 1}/${total})` : ''}`,
          x + 3,
          pY + 5,
          { maxWidth: cardW - 6 }
        );
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.2);
        doc.text(`${formatDateShortID(tx.tanggal)} · ${formatRupiah(bd.bruto)}`, x + 3, pY + 9.5);
        await drawContainedImage(doc, photo.dataUrl, x + 3, pY + 12, cardW - 6, cardH - 15);
      }
    }
  }

  doc.save(`laporan-keuangan-mingguan-${startDate}-sd-${endDate}.pdf`);
}
