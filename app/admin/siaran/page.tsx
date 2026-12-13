'use client';

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

const SASARAN = [
  { v: 'semua', t: 'Semua pengguna' },
  { v: 'pembeli', t: 'Pembeli' },
  { v: 'penjual', t: 'Penjual' },
  { v: 'pencari_kerja', t: 'Pencari kerja' },
  { v: 'pemberi_kerja', t: 'Pemberi kerja' },
  { v: 'kecamatan', t: 'Per kecamatan' },
];

const TUJUAN = [
  { v: '', t: 'Tanpa tujuan khusus' },
  { v: '/', t: 'Beranda' },
  { v: '/saldo', t: 'Saldo' },
  { v: '/pesanan', t: 'Pesanan' },
  { v: '/toko-saya', t: 'Toko saya' },
  { v: '/notifikasi', t: 'Daftar notifikasi' },
];

type Kec = { id: string; nama: string };
type Riwayat = {
  id: string;
  judul: string;
  isi: string;
  sasaran: string;
  jumlah_penerima: number;
  created_at: string;
};

const input = 'w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-700';

export default function SiaranPage() {
  const supabase = createClient();
  const [judul, setJudul] = useState('');
  const [isi, setIsi] = useState('');
  const [href, setHref] = useState('');
  const [sasaran, setSasaran] = useState('semua');
  const [kecId, setKecId] = useState('');
  const [kecList, setKecList] = useState<Kec[]>([]);
  const [jumlah, setJumlah] = useState<number | null>(null);
  const [konfirmasi, setKonfirmasi] = useState(false);
  const [kirim, setKirim] = useState(false);
  const [pesan, setPesan] = useState<{ jenis: 'ok' | 'err'; teks: string } | null>(null);
  const [riwayat, setRiwayat] = useState<Riwayat[]>([]);

  const muatRiwayat = useCallback(async () => {
    const { data } = await supabase
      .from('siaran')
      .select('id, judul, isi, sasaran, jumlah_penerima, created_at')
      .order('created_at', { ascending: false })
      .limit(20);
    setRiwayat((data as Riwayat[]) ?? []);
  }, [supabase]);

  useEffect(() => {
    muatRiwayat();
    supabase
      .from('kecamatan')
      .select('id, nama')
      .order('nama')
      .then(({ data }) => setKecList((data as Kec[]) ?? []));
  }, [muatRiwayat, supabase]);

  useEffect(() => {
    setJumlah(null);
    setKonfirmasi(false);
    if (sasaran === 'kecamatan' && !kecId) return;
    supabase
      .rpc('admin_hitung_penerima_siaran', {
        p_sasaran: sasaran,
        p_kecamatan_id: sasaran === 'kecamatan' ? kecId : null,
      })
      .then(({ data, error }) => setJumlah(error ? null : (data as number)));
  }, [sasaran, kecId, supabase]);

  const valid =
    judul.trim().length >= 3 &&
    isi.trim().length >= 3 &&
    (sasaran !== 'kecamatan' || !!kecId) &&
    (jumlah ?? 0) > 0;

  async function kirimSiaran() {
    setKirim(true);
    setPesan(null);
    const { data, error } = await supabase.rpc('admin_kirim_siaran', {
      p_judul: judul,
      p_isi: isi,
      p_href: href,
      p_sasaran: sasaran,
      p_kecamatan_id: sasaran === 'kecamatan' ? kecId : null,
    });
    setKirim(false);
    setKonfirmasi(false);
    if (error) {
      setPesan({ jenis: 'err', teks: error.message });
      return;
    }
    setPesan({ jenis: 'ok', teks: `Siaran terkirim ke ${data} pengguna.` });
    setJudul('');
    setIsi('');
    muatRiwayat();
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold">Siaran notifikasi</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Pesan masuk ke daftar notifikasi di aplikasi dan dikirim sebagai push ke HP. Kirim hanya untuk informasi
          yang perlu diketahui pengguna.
        </p>
      </div>

      <div className="space-y-4 rounded-xl border border-neutral-200 bg-white p-5">
        <div>
          <label className="mb-1 block text-sm font-semibold">Judul</label>
          <input className={input} maxLength={60} value={judul} onChange={(e) => setJudul(e.target.value)} />
          <p className="mt-1 text-xs text-neutral-500">{judul.length}/60</p>
        </div>
        <div>
          <label className="mb-1 block text-sm font-semibold">Isi pesan</label>
          <textarea className={input} rows={3} maxLength={200} value={isi} onChange={(e) => setIsi(e.target.value)} />
          <p className="mt-1 text-xs text-neutral-500">{isi.length}/200</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-semibold">Halaman yang dibuka saat diketuk</label>
            <select className={input} value={href} onChange={(e) => setHref(e.target.value)}>
              {TUJUAN.map((t) => (
                <option key={t.v} value={t.v}>
                  {t.t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold">Sasaran</label>
            <select className={input} value={sasaran} onChange={(e) => setSasaran(e.target.value)}>
              {SASARAN.map((s) => (
                <option key={s.v} value={s.v}>
                  {s.t}
                </option>
              ))}
            </select>
          </div>
        </div>
        {sasaran === 'kecamatan' && (
          <div>
            <label className="mb-1 block text-sm font-semibold">Kecamatan</label>
            <select className={input} value={kecId} onChange={(e) => setKecId(e.target.value)}>
              <option value="">Pilih kecamatan</option>
              {kecList.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.nama}
                </option>
              ))}
            </select>
          </div>
        )}

        <p className="text-sm text-neutral-700">
          Perkiraan penerima: <b>{jumlah === null ? '-' : jumlah.toLocaleString('id-ID')}</b> pengguna
        </p>

        {pesan && (
          <p
            role="alert"
            className={`rounded-lg px-3 py-2 text-sm font-medium ${
              pesan.jenis === 'ok' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'
            }`}
          >
            {pesan.teks}
          </p>
        )}

        {!konfirmasi ? (
          <button
            disabled={!valid}
            onClick={() => setKonfirmasi(true)}
            className="rounded-full bg-neutral-900 px-5 py-2 text-sm font-semibold text-white disabled:opacity-40"
          >
            Kirim siaran
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-3 rounded-lg bg-amber-50 p-3 text-sm">
            <span>
              Kirim ke <b>{jumlah?.toLocaleString('id-ID')}</b> pengguna? Siaran tidak bisa ditarik kembali.
            </span>
            <button
              disabled={kirim}
              onClick={kirimSiaran}
              className="rounded-full bg-neutral-900 px-4 py-1.5 font-semibold text-white disabled:opacity-40"
            >
              {kirim ? 'Mengirim...' : 'Ya, kirim'}
            </button>
            <button disabled={kirim} onClick={() => setKonfirmasi(false)} className="font-semibold underline">
              Batal
            </button>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-neutral-200 bg-white p-5">
        <h2 className="mb-3 text-lg font-bold">Riwayat siaran</h2>
        {riwayat.length === 0 ? (
          <p className="text-sm text-neutral-500">Belum ada siaran.</p>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {riwayat.map((r) => (
              <li key={r.id} className="py-3 text-sm">
                <div className="font-semibold">{r.judul}</div>
                <div className="text-neutral-600">{r.isi}</div>
                <div className="mt-1 text-xs text-neutral-500">
                  {new Date(r.created_at).toLocaleString('id-ID')} · {r.sasaran} · {r.jumlah_penerima} penerima
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}