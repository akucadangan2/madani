'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

type Skill = {
  skill: string;
  pengalaman_tahun: number | null;
  tarif: number;
  satuan_tarif: string;
};

const rupiah = (n: number) => 'Rp ' + Math.round(n).toLocaleString('id-ID');

function hariIni() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

export default function PesanPekerja({
  pekerjaId,
  skillAwal = '',
  label = 'Pilih Pekerja',
}: {
  pekerjaId: string;
  skillAwal?: string;
  label?: string;
}) {
  const supabase = createClient();
  const router = useRouter();
  const [tampil, setTampil] = useState(true);
  const [buka, setBuka] = useState(false);
  const [skill, setSkill] = useState<Skill[]>([]);
  const [pilih, setPilih] = useState('');
  const [bolehGanti, setBolehGanti] = useState(false);
  const [durasi, setDurasi] = useState(1);
  const [tanggal, setTanggal] = useState(hariIni());
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState('');

  useEffect(() => {
    let batal = false;
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user || u.user.id === pekerjaId) {
        if (!batal) setTampil(false);
        return;
      }
      const { data } = await supabase.rpc('app_keahlian_pekerja', { p_user: pekerjaId });
      if (batal) return;
      const daftar = ((data ?? []) as Skill[]).filter((x) => Number(x.tarif) > 0);
      setSkill(daftar);
      if (daftar.length > 0) {
        const kunci = skillAwal.trim().toLowerCase();
        let cocok = kunci ? daftar.find((x) => x.skill.toLowerCase().includes(kunci)) : undefined;
        if (!cocok && kunci) {
          const kata = kunci.split(/\s+/).filter((k) => k.length >= 3);
          const sebagian = daftar.filter((x) => kata.some((k) => x.skill.toLowerCase().includes(k)));
          if (sebagian.length === 1) cocok = sebagian[0];
        }
        setPilih((cocok ?? daftar[0]).skill);
        setBolehGanti(!cocok && daftar.length > 1);
      }
    })();
    return () => {
      batal = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pekerjaId]);

  if (!tampil || skill.length === 0) return null;

  const aktif = skill.find((x) => x.skill === pilih) ?? skill[0];
  const paket = aktif.satuan_tarif === 'paket';
  const jumlah = paket ? 1 : durasi;
  const total = Number(aktif.tarif) * jumlah;

  async function kirim() {
    setSibuk(true);
    setGalat('');
    const { data, error } = await supabase.rpc('app_pesan_pekerja', {
      p_pekerja: pekerjaId,
      p_skill: aktif.skill,
      p_durasi: jumlah,
      p_tanggal: tanggal,
    });
    if (error) {
      setGalat(error.message);
      setSibuk(false);
      return;
    }
    router.push('/kerja/' + String(data));
  }

  return (
    <div className="mb-3">
      {!buka ? (
        <button
          type="button"
          onClick={() => setBuka(true)}
          className="w-full rounded-xl bg-primary-600 px-4 py-3 text-sm font-semibold text-white hover:opacity-90"
        >
          {label}
        </button>
      ) : (
        <div className="space-y-3 rounded-2xl border border-neutral-200 bg-white p-4">
          <h3 className="text-base font-bold">Konfirmasi Pemesanan</h3>
          {bolehGanti ? (
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Jenis pekerjaan</span>
              <select
                value={aktif.skill}
                onChange={(e) => {
                  setPilih(e.target.value);
                  setDurasi(1);
                }}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2"
              >
                {skill.map((x) => (
                  <option key={x.skill} value={x.skill}>
                    {`${x.skill} - ${rupiah(Number(x.tarif))}/${x.satuan_tarif}`}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="text-sm">
              <span className="mb-1 block font-medium">Jenis pekerjaan</span>
              <div className="flex items-center justify-between rounded-lg border border-neutral-200 px-3 py-2">
                <span className="font-semibold">{aktif.skill}</span>
                <span className="text-neutral-600">{`${rupiah(Number(aktif.tarif))}/${aktif.satuan_tarif}`}</span>
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Tanggal mulai</span>
              <input
                type="date"
                min={hariIni()}
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">{`Durasi (${paket ? 'paket' : aktif.satuan_tarif})`}</span>
              <input
                type="number"
                min={1}
                max={365}
                value={jumlah}
                disabled={paket}
                onChange={(e) => setDurasi(Math.max(1, Math.min(365, Number(e.target.value) || 1)))}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 disabled:bg-neutral-100"
              />
            </label>
          </div>
          <div className="flex items-center justify-between rounded-xl bg-amber-50 p-3 text-sm">
            <span className="font-medium">Total Pembayaran</span>
            <span className="text-lg font-extrabold">{rupiah(total)}</span>
          </div>
          <p className="text-xs text-neutral-500">
            Dana ditahan aman di MADANI dan dicairkan ke pekerja setelah pekerja menandai pekerjaan selesai dan kamu menyetujuinya. Jika batal, dana dikembalikan ke saldo kamu.
            Pembayaran dilakukan di langkah berikutnya.
          </p>
          {galat && <p className="text-sm text-red-600">{galat}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={kirim}
              disabled={sibuk}
              className="flex-1 rounded-xl bg-primary-600 px-4 py-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
            >
              {sibuk ? 'Memproses...' : 'Lanjut ke pembayaran'}
            </button>
            <button
              type="button"
              onClick={() => setBuka(false)}
              className="rounded-xl border border-neutral-300 px-4 py-3 text-sm font-medium"
            >
              Batal
            </button>
          </div>
        </div>
      )}
    </div>
  );
}