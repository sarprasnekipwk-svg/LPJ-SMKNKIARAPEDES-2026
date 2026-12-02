import React from 'react';
import { SchoolSettings } from '../types/lpj';
import { formatDateID } from '../utils/formatters';

interface PrintHeaderProps {
  settings: SchoolSettings;
  documentTitle: string;
  documentSubtitle?: string;
}

export const PrintHeader: React.FC<PrintHeaderProps> = ({
  settings,
  documentTitle,
  documentSubtitle,
}) => {
  return (
    <div className="mb-5">
      <div className="flex items-center justify-between border-b-[3px] border-double border-slate-900 pb-3 gap-4">
        {/* Logo Kiri: Logo Dinas / Pemda */}
        <div className="w-20 h-20 flex items-center justify-center shrink-0">
          {settings.logoDinasDataUrl ? (
            <img
              src={settings.logoDinasDataUrl}
              alt="Logo Dinas Pendidikan"
              className="w-full h-full object-contain"
            />
          ) : (
            <div className="w-16 h-16 border border-slate-300 flex flex-col items-center justify-center text-center text-[8px] text-slate-500 p-1">
              <span className="font-semibold uppercase">Logo Dinas</span>
              <span>Belum Diunggah</span>
            </div>
          )}
        </div>

        <div className="flex-1 text-center px-2">
          <p className="text-[11px] font-semibold tracking-wide text-slate-800 uppercase">
            {settings.instansiInduk}
          </p>
          <h2 className="text-base font-bold tracking-tight text-slate-950 uppercase mt-0.5">
            {settings.namaSekolah}
          </h2>
          <p className="text-[11px] text-slate-700 mt-0.5">{settings.alamatSekolah}</p>
          <p className="text-[10px] text-slate-600">{settings.teleponEmail}</p>
        </div>

        {/* Logo Kanan: Logo Sekolah */}
        <div className="w-20 h-20 flex items-center justify-center shrink-0">
          {settings.logoSekolahDataUrl ? (
            <img
              src={settings.logoSekolahDataUrl}
              alt={`Logo ${settings.namaSekolah}`}
              className="w-full h-full object-contain"
            />
          ) : (
            <div className="w-16 h-16 border border-slate-900 flex flex-col items-center justify-center text-center">
              <span className="text-[9px] font-bold leading-tight uppercase tracking-wider">SMKN</span>
              <span className="text-[10px] font-extrabold leading-tight">KIARAPEDES</span>
              <span className="text-[8px] font-mono-num mt-0.5">{settings.npsn}</span>
            </div>
          )}
        </div>
      </div>

      <div className="text-center mt-4 mb-3">
        <h3 className="text-sm font-bold uppercase tracking-wide text-slate-950 underline underline-offset-4">
          {documentTitle}
        </h3>
        {documentSubtitle && (
          <p className="text-xs text-slate-700 mt-1">{documentSubtitle}</p>
        )}
        <p className="text-[11px] text-slate-600 mt-0.5">
          {settings.namaProgram} · {settings.sumberDana}
        </p>
      </div>
    </div>
  );
};

interface PrintSignatureBlockProps {
  settings: SchoolSettings;
  tanggalDokumen: string;
  includePpk?: boolean;
}

export const PrintSignatureBlock: React.FC<PrintSignatureBlockProps> = ({
  settings,
  tanggalDokumen,
  includePpk = true,
}) => {
  return (
    <div className="mt-8 pt-2 print-break-inside-avoid">
      <div className="flex justify-end mb-2">
        <p className="text-xs text-slate-800">
          {settings.tempatTandaTangan}, {formatDateID(tanggalDokumen)}
        </p>
      </div>
      <div className={`grid gap-6 text-center text-xs text-slate-900 ${includePpk ? 'grid-cols-3' : 'grid-cols-2'}`}>
        <div>
          <p className="font-medium">Mengetahui / Menyetujui,</p>
          <p className="text-slate-700">Kepala {settings.namaSekolah}</p>
          <div className="h-16" />
          <p className="font-bold underline underline-offset-2">{settings.kepalaSekolahNama}</p>
          <p className="text-[11px] font-mono-num text-slate-700">NIP. {settings.kepalaSekolahNip}</p>
        </div>

        {includePpk && (
          <div>
            <p className="font-medium">Memeriksa & Memverifikasi,</p>
            <p className="text-slate-700">Ketua Pelaksana / PPK Revit</p>
            <div className="h-16" />
            <p className="font-bold underline underline-offset-2">{settings.ppkNama}</p>
            <p className="text-[11px] font-mono-num text-slate-700">NIP. {settings.ppkNip}</p>
          </div>
        )}

        <div>
          <p className="font-medium">Dibuat Oleh,</p>
          <p className="text-slate-700">Bendahara Pengeluaran Revit</p>
          <div className="h-16" />
          <p className="font-bold underline underline-offset-2">{settings.bendaharaNama}</p>
          <p className="text-[11px] font-mono-num text-slate-700">NIP. {settings.bendaharaNip}</p>
        </div>
      </div>
    </div>
  );
};
