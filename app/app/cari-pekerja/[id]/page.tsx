import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, FileText } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import PesanPekerja from '../pesan-pekerja';

export const dynamic = 'force-dynamic';

const JENIS: Record<string, string> = {
  sertifikat: 'Sertifikat',
  keahlian: 'Bukti keahlian',
  sim: 'SIM',
  lainnya: 'Lainnya',
};

type Dok = { id: string; jenis: string; judul: string; path: string; skill: string | null };
type Rincian = {
  skill: string;
  pengalaman_tahun: number | null;
  tarif: number | string | null;
  satuan_tarif: string | null;
  jumlah_sertifikat: number | null;
};

function infoSkill(r: Rincian): string {
  const bagian: string[] = [];
  if (r.pengalaman_tahun != null) {
    bagian.push(r.pengalaman_tahun === 0 ? 'Baru mulai' : 'Pengalaman ' + r.pengalaman_tahun + ' tahun');
  }
  const t = Number(r.tarif ?? 0);
  if (t > 0) bagian.push('Rp ' + t.toLocaleString('id-ID') + (r.satuan_tarif ? ' / ' + r.satuan_tarif : ''));
  return bagian.join(' - ');
}

export default async function DokumenPekerjaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ n?: string; q?: string }>;
}) {
  const { id } = await params;
  const { n, q } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const [{ data: rinData }, { data }] = await Promise.all([
    supabase.rpc('app_keahlian_pekerja', { p_user: id }),
    supabase
      .from('dokumen_pekerja')
      .select('id, jenis, judul, path, skill')
      .eq('user_id', id)
      .eq('tampil_publik', true)
      .order('created_at', { ascending: false }),
  ]);
  const semuaRincian = (rinData ?? []) as Rincian[];
  const kunci = (q ?? '').trim().toLowerCase();
  let rincian = semuaRincian;
  if (kunci) {
    const penuh = semuaRincian.filter((r) => r.skill.toLowerCase().includes(kunci));
    const kata = kunci.split(/\s+/).filter((k) => k.length >= 3);
    const sebagian = semuaRincian.filter((r) => kata.some((k) => r.skill.toLowerCase().includes(k)));
    rincian = penuh.length > 0 ? penuh : sebagian.length > 0 ? sebagian : semuaRincian;
  }
  const dokumen = (data ?? []) as Dok[];

  const urlMap = new Map<string, string>();
  if (dokumen.length > 0) {
    const { data: signed } = await supabase.storage.from('dokumen-pekerja').createSignedUrls(
      dokumen.map((d) => d.path),
      600
    );
    for (const s of signed ?? []) {
      if (s.path && s.signedUrl) urlMap.set(s.path, s.signedUrl);
    }
  }

  const namaSkill = new Set(semuaRincian.map((r) => r.skill));
  const lainnya = dokumen.filter((d) => !d.skill || !namaSkill.has(d.skill));

  const kartuDok = (d: Dok) => {
    const url = urlMap.get(d.path);
    const pdf = d.path.toLowerCase().endsWith('.pdf');
    return (
      <div key={d.id} className="rounded-2xl border border-neutral-200 bg-white p-3">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-primary-600" />
          <p className="text-sm font-semibold text-neutral-900">{d.judul}</p>
          <span className="ml-auto text-xs text-neutral-500">{JENIS[d.jenis] ?? d.jenis}</span>
        </div>
        {url && !pdf && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={d.judul} className="mt-3 w-full rounded-xl border border-neutral-100" />
        )}
        {url && pdf && (
          <a href={url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm font-semibold text-primary-600 hover:underline">
            Buka PDF
          </a>
        )}
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-xl px-4 pb-10 pt-6">
      <Link href="/cari-pekerja" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-600 hover:underline">
        <ArrowLeft className="h-4 w-4" /> Cari pekerja
      </Link>
      <h1 className="mb-1 mt-3 font-display text-2xl font-bold">Keahlian & sertifikat</h1>
      <p className="mb-4 text-sm text-neutral-500">{n ? 'Milik ' + n : 'Data pekerja'}</p>
      <PesanPekerja pekerjaId={id} skillAwal={q ?? ''} />

      {rincian.length < semuaRincian.length && (
        <p className="mb-3 text-sm">
          <Link
            href={'/cari-pekerja/' + id + (n ? '?n=' + encodeURIComponent(n) : '')}
            className="font-semibold text-primary-600 hover:underline"
          >
            Lihat semua keahlian
          </Link>
        </p>
      )}

      {rincian.length === 0 && dokumen.length === 0 && (
        <div className="rounded-2xl border border-dashed border-neutral-300 bg-white p-10 text-center text-sm text-neutral-500">
          Pekerja ini belum mengisi rincian keahlian.
        </div>
      )}

      <div className="space-y-5">
        {rincian.map((r) => {
          const dok = dokumen.filter((d) => d.skill === r.skill);
          const info = infoSkill(r);
          return (
            <section key={r.skill}>
              <div className="rounded-2xl bg-primary-50 p-4">
                <p className="font-semibold text-neutral-900">{r.skill}</p>
                {info && <p className="mt-0.5 text-sm text-neutral-700">{info}</p>}
                {dok.length === 0 && <p className="mt-1 text-xs text-neutral-500">Belum ada sertifikat yang dibuka untuk umum.</p>}
              </div>
              {dok.length > 0 && <div className="mt-2 space-y-3">{dok.map(kartuDok)}</div>}
            </section>
          );
        })}

        {lainnya.length > 0 && (
          <section>
            <h2 className="mb-2 text-sm font-semibold text-neutral-700">Dokumen lainnya</h2>
            <div className="space-y-3">{lainnya.map(kartuDok)}</div>
          </section>
        )}
      </div>
    </div>
  );
}