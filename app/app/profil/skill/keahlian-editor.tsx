'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Plus, Trash2, Upload } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

const BUCKET = 'dokumen-pekerja';
const MAKS_SKILL = 5;
const MAKS_BYTE = 5 * 1024 * 1024;
const TIPE_OK = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const SATUAN = ['jam', 'hari', 'minggu', 'bulan', 'pertemuan', 'paket'];
const JENIS: Record<string, string> = {
  sertifikat: 'Sertifikat',
  keahlian: 'Bukti keahlian',
  sim: 'SIM',
  lainnya: 'Lainnya',
};

export type DokItem = { id: string; jenis: string; judul: string; skill: string | null };
export type SkillAwal = {
  skill: string;
  pengalaman_tahun: number | null;
  tarif: number | string | null;
  satuan_tarif: string | null;
  tanpa_sertifikat: boolean | null;
};

type Baru = { judul: string; file: File; publik: boolean };
type Item = {
  skill: string;
  pengalaman: string;
  tarif: string;
  satuan: string;
  tanpa: boolean;
  dokIds: string[];
  baru: Baru[];
};

const inputCls =
  'w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-sm text-neutral-900 focus:border-primary-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-100';

function angka(v: string) {
  return v.replace(/\D/g, '');
}
function tampilTarif(v: string) {
  return v ? Number(v).toLocaleString('id-ID') : '';
}
function lengkap(it: Item) {
  const p = it.pengalaman === '' ? NaN : Number(it.pengalaman);
  const t = it.tarif === '' ? 0 : Number(it.tarif);
  const ada = it.dokIds.length > 0 || it.baru.length > 0;
  return Number.isInteger(p) && p >= 0 && p <= 60 && t > 0 && t <= 100000000 && (ada || it.tanpa);
}

function FormSertBaru({ onTambah }: { onTambah: (b: Baru) => void }) {
  const [judul, setJudul] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [publik, setPublik] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [kunci, setKunci] = useState(0);

  function tambah() {
    const j = judul.trim();
    if (j.length < 2) return setErr('Isi nama sertifikat.');
    if (!file) return setErr('Pilih berkas dulu.');
    if (!TIPE_OK.includes(file.type)) return setErr('Berkas harus JPG, PNG, WEBP, atau PDF.');
    if (file.size > MAKS_BYTE) return setErr('Ukuran berkas maksimal 5 MB.');
    onTambah({ judul: j, file, publik });
    setJudul('');
    setFile(null);
    setErr(null);
    setKunci((k) => k + 1);
  }

  return (
    <div className="mt-2 space-y-2 rounded-xl border border-dashed border-neutral-300 p-3">
      <p className="text-xs font-semibold text-neutral-600">Tambah sertifikat baru</p>
      <input
        value={judul}
        onChange={(e) => setJudul(e.target.value)}
        maxLength={80}
        placeholder="Nama sertifikat, mis. Sertifikat tukang listrik"
        className={inputCls}
      />
      <input
        key={kunci}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        className={inputCls}
      />
      <label className="flex items-center gap-2 text-sm text-neutral-700">
        <input type="checkbox" checked={publik} onChange={(e) => setPublik(e.target.checked)} />
        Tampilkan ke pemberi kerja
      </label>
      {err && <p className="text-sm text-red-600">{err}</p>}
      <button
        type="button"
        onClick={tambah}
        className="inline-flex items-center gap-1.5 rounded-full border border-neutral-300 px-4 py-2 text-sm font-semibold text-neutral-700 hover:bg-neutral-50"
      >
        <Upload className="h-4 w-4" /> Tambahkan
      </button>
    </div>
  );
}

export default function KeahlianEditor({
  userId,
  skillList,
  awal,
  dokumen: dokAwal,
  saran,
}: {
  userId: string;
  skillList: string[];
  awal: SkillAwal[];
  dokumen: DokItem[];
  saran: string[];
}) {
  const router = useRouter();
  const [dokumen, setDokumen] = useState<DokItem[]>(dokAwal);
  const [items, setItems] = useState<Item[]>(() =>
    skillList.map((s) => {
      const a = awal.find((x) => x.skill === s);
      const t = Number(a?.tarif ?? 0);
      return {
        skill: s,
        pengalaman: a?.pengalaman_tahun != null ? String(a.pengalaman_tahun) : '',
        tarif: t > 0 ? String(t) : '',
        satuan: a?.satuan_tarif && SATUAN.includes(a.satuan_tarif) ? a.satuan_tarif : 'hari',
        tanpa: a?.tanpa_sertifikat === true,
        dokIds: dokAwal.filter((d) => d.skill === s).map((d) => d.id),
        baru: [],
      };
    })
  );
  const [namaBaru, setNamaBaru] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const ubah = (i: number, patch: Partial<Item>) =>
    setItems((arr) => arr.map((it, n) => (n === i ? { ...it, ...patch } : it)));

  function tambahSkill() {
    setError(null);
    setOk(null);
    const nama = namaBaru.trim();
    if (nama.length < 2 || nama.length > 100) return setError('Tulis nama keahlian (2 sampai 100 huruf).');
    if (items.length >= MAKS_SKILL) return setError(`Maksimal ${MAKS_SKILL} keahlian.`);
    if (items.some((it) => it.skill.toLowerCase() === nama.toLowerCase())) return setError('Keahlian itu sudah ada.');
    setItems((arr) => [
      ...arr,
      { skill: nama, pengalaman: '', tarif: '', satuan: 'hari', tanpa: false, dokIds: [], baru: [] },
    ]);
    setNamaBaru('');
  }

  async function simpan() {
    setError(null);
    setOk(null);
    for (const it of items) {
      if (!lengkap(it)) {
        return setError(`Lengkapi pengalaman, tarif, dan sertifikat untuk "${it.skill}" dulu.`);
      }
    }
    setSibuk(true);
    const salinan: Item[] = items.map((it) => ({ ...it, dokIds: [...it.dokIds], baru: [...it.baru] }));
    const docs: DokItem[] = [...dokumen];
    try {
      const supabase = createClient();
      for (const it of salinan) {
        while (it.baru.length > 0) {
          const b = it.baru[0];
          const ext =
            b.file.type === 'application/pdf' ? 'pdf' : b.file.type.split('/')[1].replace('jpeg', 'jpg');
          const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
          const { error: up } = await supabase.storage
            .from(BUCKET)
            .upload(path, b.file, { contentType: b.file.type });
          if (up) throw new Error(up.message);
          const { data, error: ins } = await supabase
            .from('dokumen_pekerja')
            .insert({
              user_id: userId,
              jenis: 'sertifikat',
              judul: b.judul,
              path,
              tampil_publik: b.publik,
              skill: it.skill,
            })
            .select('id, jenis, judul, skill')
            .single();
          if (ins || !data) {
            await supabase.storage.from(BUCKET).remove([path]);
            throw new Error(ins?.message ?? 'Gagal menyimpan sertifikat.');
          }
          const d = data as DokItem;
          docs.push(d);
          it.dokIds.push(d.id);
          it.baru.shift();
        }
      }

      const tujuan = new Map<string, string>();
      for (const it of salinan) for (const id of it.dokIds) tujuan.set(id, it.skill);
      const docsBaru: DokItem[] = [];
      for (const d of docs) {
        const target = tujuan.get(d.id) ?? null;
        if ((d.skill ?? null) !== target) {
          const { error: e1 } = await supabase
            .from('dokumen_pekerja')
            .update({ skill: target })
            .eq('id', d.id)
            .eq('user_id', userId);
          if (e1) throw new Error(e1.message);
        }
        docsBaru.push({ ...d, skill: target });
      }

      const { error: rp } = await supabase.rpc('app_simpan_keahlian', {
        p_items: salinan.map((it) => ({
          skill: it.skill,
          pengalaman_tahun: Number(it.pengalaman),
          tarif: Number(it.tarif),
          satuan_tarif: it.satuan,
          tanpa_sertifikat: it.tanpa && it.dokIds.length === 0,
        })),
      });
      if (rp) throw new Error(rp.message);

      setItems(salinan);
      setDokumen(docsBaru);
      setOk('Keahlian disimpan.');
      router.refresh();
    } catch (err) {
      setItems(salinan);
      setDokumen(docs);
      setError(err instanceof Error ? err.message : 'Gagal menyimpan keahlian.');
    } finally {
      setSibuk(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-secondary-50 p-3 text-sm text-neutral-700">
        Pilih keahlianmu (maksimal {MAKS_SKILL}). Untuk setiap keahlian, isi pengalaman, tarif, dan sertifikat yang kamu
        punya. Pemberi kerja mencari pekerja berdasarkan data ini.
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {ok && <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">{ok}</div>}

      {items.length === 0 && <p className="text-sm text-neutral-400">Belum ada keahlian ditambahkan.</p>}

      {items.map((it, i) => {
        const tersedia = dokumen.filter(
          (d) => d.jenis !== 'sim' && !items.some((o, n) => n !== i && o.dokIds.includes(d.id))
        );
        const ada = it.dokIds.length > 0 || it.baru.length > 0;
        const siap = lengkap(it);
        return (
          <div
            key={it.skill}
            className={`rounded-2xl border bg-white p-4 ${siap ? 'border-neutral-200' : 'border-red-300'}`}
          >
            <div className="flex items-center gap-2">
              <p className="min-w-0 flex-1 truncate font-semibold text-neutral-900">{it.skill}</p>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                  siap ? 'bg-primary-50 text-primary-700' : 'bg-red-50 text-red-600'
                }`}
              >
                {siap ? 'Lengkap' : 'Belum lengkap'}
              </span>
              <button
                type="button"
                onClick={() => setItems((arr) => arr.filter((_, n) => n !== i))}
                className="rounded-full p-1.5 text-red-600 hover:bg-red-50"
                aria-label="Hapus keahlian"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-neutral-600">Pengalaman (tahun)</label>
                <input
                  inputMode="numeric"
                  maxLength={2}
                  value={it.pengalaman}
                  onChange={(e) => ubah(i, { pengalaman: angka(e.target.value) })}
                  placeholder="0 bila baru mulai"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-neutral-600">Tarif (Rp)</label>
                <input
                  inputMode="numeric"
                  value={tampilTarif(it.tarif)}
                  onChange={(e) => ubah(i, { tarif: angka(e.target.value) })}
                  placeholder="150.000"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-neutral-600">Per</label>
                <select
                  value={it.satuan}
                  onChange={(e) => ubah(i, { satuan: e.target.value })}
                  className={inputCls}
                >
                  {SATUAN.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <p className="mt-4 text-sm font-semibold text-neutral-900">Sertifikat yang kamu punya</p>
            {tersedia.length > 0 && (
              <p className="text-xs text-neutral-500">Pilih dari dokumen yang sudah kamu unggah:</p>
            )}
            <div className="mt-1 space-y-1">
              {tersedia.map((d) => (
                <label key={d.id} className="flex items-start gap-2 text-sm text-neutral-700">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={it.dokIds.includes(d.id)}
                    onChange={(e) =>
                      ubah(i, {
                        dokIds: e.target.checked ? [...it.dokIds, d.id] : it.dokIds.filter((x) => x !== d.id),
                        tanpa: e.target.checked ? false : it.tanpa,
                      })
                    }
                  />
                  <span>
                    {d.judul}
                    <span className="block text-xs text-neutral-500">{JENIS[d.jenis] ?? d.jenis}</span>
                  </span>
                </label>
              ))}
              {it.baru.map((b, n) => (
                <div key={n} className="flex items-center gap-2 rounded-lg bg-primary-50 px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">
                    {b.judul} <span className="text-xs text-neutral-500">(baru, disimpan saat menekan Simpan)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => ubah(i, { baru: it.baru.filter((_, m) => m !== n) })}
                    className="text-red-600"
                    aria-label="Hapus"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <FormSertBaru onTambah={(b) => ubah(i, { baru: [...it.baru, b], tanpa: false })} />

            <label className={`mt-3 flex items-center gap-2 text-sm ${ada ? 'text-neutral-400' : 'text-neutral-700'}`}>
              <input
                type="checkbox"
                disabled={ada}
                checked={it.tanpa && !ada}
                onChange={(e) => ubah(i, { tanpa: e.target.checked })}
              />
              Belum punya sertifikat
            </label>
          </div>
        );
      })}

      <div className="rounded-2xl border border-neutral-200 bg-white p-4">
        <p className="mb-2 text-sm font-semibold text-neutral-900">Tambah keahlian</p>
        <div className="flex gap-2">
          <input
            list="saran-keahlian"
            value={namaBaru}
            onChange={(e) => setNamaBaru(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                tambahSkill();
              }
            }}
            placeholder="Tulis atau pilih keahlian, mis. Tukang Kayu"
            className={inputCls}
          />
          <datalist id="saran-keahlian">
            {saran.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          <button
            type="button"
            onClick={tambahSkill}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary-500 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-600"
          >
            <Plus className="h-4 w-4" /> Tambah
          </button>
        </div>
        <p className="mt-1 text-xs text-neutral-500">
          {items.length}/{MAKS_SKILL} keahlian
        </p>
      </div>

      <button
        type="button"
        onClick={simpan}
        disabled={sibuk}
        className="inline-flex items-center gap-2 rounded-full bg-primary-500 px-6 py-3 text-sm font-semibold text-white hover:bg-primary-600 disabled:opacity-60"
      >
        {sibuk && <Loader2 className="h-4 w-4 animate-spin" />}
        {sibuk ? 'Menyimpan...' : 'Simpan keahlian'}
      </button>
    </div>
  );
}