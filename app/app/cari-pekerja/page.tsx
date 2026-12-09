import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  ArrowLeft, Search, MapPin, Plus, ChevronRight, ChevronDown, Users, FileText,
  Star, BadgeCheck, Clock,
  Home, Sprout, PawPrint, Hammer, Truck, HeartHandshake, Store, PartyPopper, Laptop, Wrench,
  TreePine, GraduationCap, ShieldCheck, Umbrella, Sparkles, MoreHorizontal,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import KontakButton from './kontak-button';

export const dynamic = 'force-dynamic';

type SP = { q?: string; k?: string; kec?: string; ready?: string; error?: string };
type DetailSkill = {
  skill: string;
  tahun: number | null;
  tarif: number | null;
  satuan: string | null;
};
type Pekerja = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  kecamatan: string | null;
  skills: string[] | null;
  online: boolean | null;
  tarif: number | string | null;
  satuan_tarif: string | null;
  jumlah_dokumen: number | null;
  rating_rata: number | string | null;
  rating_n: number | null;
  ktp_terverifikasi: boolean | null;
  detail_skill: DetailSkill[] | null;
  sudah_kontak: boolean | null;
};

function pilihIkon(nama: string): LucideIcon {
  const n = nama.toLowerCase();
  if (n.includes('pertanian') || n.includes('perkebunan')) return Sprout;
  if (n.includes('peternakan') || n.includes('perikanan')) return PawPrint;
  if (n.includes('rumah tangga') || n.includes('hunian')) return Home;
  if (n.includes('bangunan')) return Hammer;
  if (n.includes('transportasi')) return Truck;
  if (n.includes('pendidikan') || n.includes('belajar')) return GraduationCap;
  if (n.includes('sosial') || n.includes('pendampingan')) return HeartHandshake;
  if (n.includes('perdagang') || n.includes('umkm')) return Store;
  if (n.includes('event') || n.includes('komunitas')) return PartyPopper;
  if (n.includes('teknologi') || n.includes('digital')) return Laptop;
  if (n.includes('kendaraan') || n.includes('peralatan')) return Wrench;
  if (n.includes('lingkungan') || n.includes('fasilitas umum')) return TreePine;
  if (n.includes('administrasi') || n.includes('layanan publik')) return FileText;
  if (n.includes('keamanan')) return ShieldCheck;
  if (n.includes('pariwisata') || n.includes('hospitality')) return Umbrella;
  if (n.includes('kecantikan') || n.includes('perawatan diri')) return Sparkles;
  if (n.includes('lainnya')) return MoreHorizontal;
  return Users;
}

function IkonKategori({ nama, className }: { nama: string; className?: string }) {
  const Ikon = pilihIkon(nama);
  return <Ikon className={className} />;
}

function buatHref(sp: SP, o: Partial<SP>) {
  const m = { ...sp, ...o };
  const p = new URLSearchParams();
  if (m.q) p.set('q', m.q);
  if (m.k) p.set('k', m.k);
  if (m.kec) p.set('kec', m.kec);
  if (m.ready) p.set('ready', m.ready);
  const s = p.toString();
  return s ? '/cari-pekerja?' + s : '/cari-pekerja';
}

export default async function CariPekerjaPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const q = sp.q?.trim() ?? '';
  const k = sp.k?.trim() ?? '';

  const [{ data: kecList }, { data }] = await Promise.all([
    supabase.from('kecamatan').select('id, nama').order('nama'),
    supabase.rpc('app_cari_pekerja', { p_q: q || null, p_kecamatan: sp.kec || null, p_online: sp.ready === '1' }),
  ]);
  const semua = (data ?? []) as Pekerja[];
  const { data: biayaRow } = await supabase
    .from('pengaturan_biaya')
    .select('nilai')
    .eq('kunci', 'biaya_kontak_pekerja')
    .maybeSingle();
  const biaya = Number(biayaRow?.nilai ?? 0);

  // Kategori mengikuti tabel kategori yang diatur admin. Keahlian pekerja dicocokkan ke sub kategorinya;
  // keahlian yang tidak cocok masuk ke "Lainnya".
  const [{ data: katData }, { data: subData }] = await Promise.all([
    supabase.from('kategori').select('id, nama').eq('tipe', 'kerja').order('urutan').order('nama'),
    supabase.from('kategori_sub').select('kategori_id, nama'),
  ]);
  const subKeKategori = new Map<string, string>();
  for (const s of (subData ?? []) as { kategori_id: string; nama: string }[]) {
    subKeKategori.set(s.nama.trim().toLowerCase(), s.kategori_id);
  }
  const LAINNYA = 'lainnya';
  const grupPekerja = (p: Pekerja): Set<string> => {
    const g = new Set<string>();
    for (const s of p.skills ?? []) {
      const key = s.trim().toLowerCase();
      if (key) g.add(subKeKategori.get(key) ?? LAINNYA);
    }
    return g;
  };
  const hitung = new Map<string, number>();
  for (const p of semua) {
    for (const id of grupPekerja(p)) hitung.set(id, (hitung.get(id) ?? 0) + 1);
  }
  const kategori = [
    ...((katData ?? []) as { id: string; nama: string }[])
      .filter((c) => c.nama.trim().toLowerCase() !== 'lainnya')
      .map((c) => ({ id: c.id, nama: c.nama, n: hitung.get(c.id) ?? 0 })),
    { id: LAINNYA, nama: 'Lainnya', n: hitung.get(LAINNYA) ?? 0 },
  ].filter((c) => c.n > 0);

  // Rincian keahlian yang paling relevan: yang dicari, lalu yang ada di kategori terpilih, lalu yang pertama
  const detailUntuk = (p: Pekerja): DetailSkill | null => {
    const d = p.detail_skill ?? [];
    if (q) {
      const kt = q.toLowerCase();
      const c = d.find((x) => x.skill.toLowerCase().includes(kt));
      if (c) return c;
    }
    if (k) {
      const c = d.find((x) => (subKeKategori.get(x.skill.trim().toLowerCase()) ?? LAINNYA) === k);
      if (c) return c;
    }
    return d[0] ?? null;
  };

  const modeDaftar = q !== '' || k !== '';
  const daftar = q
    ? semua
    : k
      ? semua.filter((p) => grupPekerja(p).has(k))
      : [];
  type Rin = {
    user_id: string;
    skill: string;
    pengalaman_tahun: number | null;
    tarif: number | string | null;
    satuan_tarif: string | null;
    jumlah_sertifikat: number | null;
  };
  const { data: rinData } =
    daftar.length > 0
      ? await supabase.rpc('app_keahlian_banyak', { p_ids: daftar.map((p) => p.id) })
      : { data: null };
  const rinMap = new Map<string, Rin[]>();
  for (const r of (rinData ?? []) as Rin[]) {
    rinMap.set(r.user_id, [...(rinMap.get(r.user_id) ?? []), r]);
  }
  const qLower = q.toLowerCase();
  const skillCocok = (p: Pekerja): Rin[] => {
    const semuaRin = rinMap.get(p.id) ?? [];
    if (q) {
      const cocok = semuaRin.filter((r) => r.skill.toLowerCase().includes(qLower));
      return cocok.length > 0 ? cocok : semuaRin;
    }
    if (k) return semuaRin.filter((r) => (subKeKategori.get(r.skill.trim().toLowerCase()) ?? LAINNYA) === k);
    return [];
  };
  const infoRin = (r: Rin): string => {
    const bagian: string[] = [];
    if (r.pengalaman_tahun != null) {
      bagian.push(r.pengalaman_tahun === 0 ? 'Baru mulai' : 'Pengalaman ' + r.pengalaman_tahun + ' tahun');
    } else {
      bagian.push('Pengalaman belum diisi');
    }
    const t = Number(r.tarif ?? 0);
    bagian.push(t > 0 ? 'Rp ' + t.toLocaleString('id-ID') + (r.satuan_tarif ? ' / ' + r.satuan_tarif : '') : 'Tarif belum diisi');
    const j = Number(r.jumlah_sertifikat ?? 0);
    if (j > 0) bagian.push(j + ' sertifikat');
    return bagian.join(' - ');
  };

  return (
    <div className="min-h-screen bg-neutral-50 pb-16">
      <header className="sticky top-0 z-20 border-b border-neutral-100 bg-white/90 backdrop-blur">
        <div className="mx-auto max-w-5xl px-4 py-4 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Link
                href="/beranda"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100"
                aria-label="Kembali"
              >
                <ArrowLeft className="h-5 w-5" />
              </Link>
              <div>
                <h1 className="text-xl font-bold text-neutral-900 sm:text-2xl">Cari Pekerja</h1>
                <p className="text-sm text-neutral-500">Pilih kategori, lalu hubungi pekerja lewat chat</p>
              </div>
            </div>
            <Link
              href="/kerja/posting"
              className="hidden items-center gap-2 rounded-lg bg-primary-500 px-4 py-2.5 text-sm font-medium text-white hover:bg-primary-600 sm:inline-flex"
            >
              <Plus className="h-4 w-4" /> Pasang lowongan
            </Link>
          </div>

          <form method="GET" className="mt-4 flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                name="q"
                defaultValue={q}
                placeholder="Cari nama atau keahlian, mis. tukang cat"
                className="w-full rounded-lg border border-neutral-200 bg-neutral-50 py-2.5 pl-10 pr-4 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-primary-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-100"
              />
            </div>
            <div className="flex gap-2.5">
              <div className="relative flex-1 sm:w-48 sm:flex-none">
                <select
                  name="kec"
                  defaultValue={sp.kec ?? ''}
                  className="w-full appearance-none rounded-lg border border-neutral-200 bg-neutral-50 py-2.5 pl-3 pr-9 text-sm text-neutral-700 focus:border-primary-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-100"
                >
                  <option value="">Semua kecamatan</option>
                  {(kecList ?? []).map((c: { id: string; nama: string }) => (
                    <option key={c.id} value={c.id}>
                      {c.nama}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              </div>
              <label className="flex items-center gap-1.5 whitespace-nowrap text-sm text-neutral-700">
                <input type="checkbox" name="ready" value="1" defaultChecked={sp.ready === '1'} />
                Hanya yang ready
              </label>
              <button type="submit" className="rounded-lg bg-neutral-900 px-5 text-sm font-medium text-white hover:bg-neutral-700">
                Cari
              </button>
            </div>
          </form>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        {sp.error && (
          <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{sp.error}</div>
        )}
        {!modeDaftar ? (
          kategori.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-neutral-200 bg-white px-6 py-16 text-center">
              <Users className="mx-auto h-8 w-8 text-neutral-300" />
              <p className="mt-3 font-semibold text-neutral-900">Belum ada pekerja yang cocok</p>
              <p className="mt-1 text-sm text-neutral-500">
                {sp.ready === '1'
                  ? 'Belum ada pekerja yang sedang ready. Matikan filter "Hanya yang ready" untuk melihat semua.'
                  : 'Pekerja muncul di sini setelah mengisi keahlian di profilnya. Coba ganti kecamatan, atau pasang lowongan.'}
              </p>
              <Link href="/kerja/posting" className="mt-4 inline-flex rounded-lg bg-primary-500 px-4 py-2.5 text-sm font-medium text-white hover:bg-primary-600">
                Pasang lowongan
              </Link>
            </div>
          ) : (
            <>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-neutral-400">Pilih kategori</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {kategori.map((c) => (
                  <Link
                    key={c.nama}
                    href={buatHref(sp, { k: c.id, q: undefined })}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white p-4 transition hover:border-primary-300 hover:shadow-md hover:shadow-primary-500/5"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
                        <IkonKategori nama={c.nama} className="h-5 w-5" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-neutral-900">{c.nama}</span>
                        <span className="block text-sm text-neutral-500">{c.n} pekerja</span>
                      </span>
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-neutral-300" />
                  </Link>
                ))}
              </div>
            </>
          )
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <Link
                href={buatHref(sp, { k: undefined, q: undefined })}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-600 hover:underline"
              >
                <ArrowLeft className="h-4 w-4" /> Semua kategori
              </Link>
              <p className="text-sm text-neutral-500">
                {q ? 'Hasil untuk "' + q + '"' : 'Kategori: ' + (kategori.find((c) => c.id === k)?.nama ?? k)} - {daftar.length} pekerja
              </p>
            </div>

            {daftar.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-neutral-200 bg-white px-6 py-16 text-center">
                <p className="font-semibold text-neutral-900">Belum ada pekerja yang cocok</p>
                <p className="mt-1 text-sm text-neutral-500">Coba kata kunci atau kecamatan lain.</p>
              </div>
            ) : (
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {daftar.map((p) => {
                  const nama = p.full_name?.trim() || 'Pekerja';
                  return (
                    <li key={p.id} className="rounded-2xl border border-neutral-200 bg-white p-4">
                      <div className="flex items-start gap-3">
                        {p.avatar_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.avatar_url} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover" />
                        ) : (
                          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary-50 text-lg font-bold text-primary-700">
                            {nama.charAt(0).toUpperCase()}
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-2 truncate font-semibold text-neutral-900">
                            <span className="truncate">{nama}</span>
                            {p.online && (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary-50 px-2 py-0.5 text-xs font-bold text-primary-700">
                                <span className="h-1.5 w-1.5 rounded-full bg-primary-500" /> Ready
                              </span>
                            )}
                          </p>
                          {Number(p.tarif ?? 0) > 0 && (
                            <p className="mt-0.5 text-sm font-semibold text-primary-700">
                              Rp {Number(p.tarif).toLocaleString('id-ID')}
                              {p.satuan_tarif ? ' / ' + p.satuan_tarif : ''}
                            </p>
                          )}
                          {p.kecamatan && (
                            <p className="mt-0.5 flex items-center gap-1 text-sm text-neutral-500">
                              <MapPin className="h-3.5 w-3.5 shrink-0" />
                              {p.kecamatan}
                            </p>
                          )}
                        </div>
                      </div>
                      {(() => {
                        const dt = detailUntuk(p);
                        const adaRating = Number(p.rating_n ?? 0) > 0;
                        if (!dt && !adaRating && !p.ktp_terverifikasi) return null;
                        return (
                          <div className="mt-3 flex flex-wrap gap-1.5 text-xs font-semibold">
                            {dt && dt.tahun != null && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-neutral-100 px-2.5 py-1 capitalize text-neutral-700">
                                <Clock className="h-3 w-3" />
                                {dt.skill}: {dt.tahun === 0 ? 'baru mulai' : dt.tahun + ' th pengalaman'}
                              </span>
                            )}
                            {dt && Number(dt.tarif ?? 0) > 0 && (
                              <span className="rounded-full bg-primary-50 px-2.5 py-1 capitalize text-primary-700">
                                {dt.skill}: Rp {Number(dt.tarif).toLocaleString('id-ID')}
                                {dt.satuan ? ' / ' + dt.satuan : ''}
                              </span>
                            )}
                            {adaRating && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-amber-700">
                                <Star className="h-3 w-3" /> {p.rating_rata} ({p.rating_n})
                              </span>
                            )}
                            {p.ktp_terverifikasi && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">
                                <BadgeCheck className="h-3 w-3" /> KTP terverifikasi
                              </span>
                            )}
                          </div>
                        );
                      })()}
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {(p.skills ?? []).slice(0, 6).map((s) => (
                          <span key={s} className="rounded-full bg-primary-50 px-2.5 py-1 text-xs font-medium capitalize text-primary-700">
                            {s}
                          </span>
                        ))}
                      </div>
                      {skillCocok(p).slice(0, 3).map((r) => (
<div key={r.skill} className="mt-2 rounded-xl bg-primary-50 px-3 py-2 text-sm">
<p className="font-semibold capitalize text-neutral-900">{r.skill}</p>
<p className="text-neutral-700">{infoRin(r)}</p>
</div>
))}<Link
href={'/cari-pekerja/' + p.id + '?n=' + encodeURIComponent(nama) + (q ? '&q=' + encodeURIComponent(q) : '')}
className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary-600 hover:underline"
>
<FileText className="h-4 w-4" /> Lihat keahlian & sertifikat{Number(p.jumlah_dokumen ?? 0) > 0 ? ' (' + p.jumlah_dokumen + ')' : ''}
</Link>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <KontakButton pekerjaId={p.id} nama={nama} biaya={biaya} gratis={!!p.sudah_kontak} />
                        <Link
                          href="/kerja/posting"
                          className="inline-flex items-center justify-center rounded-full border border-neutral-300 px-4 py-2 text-sm font-semibold text-neutral-700 hover:bg-neutral-50"
                        >
                          Pasang lowongan
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}