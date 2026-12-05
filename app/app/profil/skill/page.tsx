import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/auth/current-user';
import KeahlianEditor, { type DokItem, type SkillAwal } from './keahlian-editor';

export const dynamic = 'force-dynamic';

export default async function ProfilSkillPage() {
  const current = await getCurrentUser();
  if (!current) return <div className="p-6">Silakan login</div>;

  const supabase = await createClient();
  const { data: profil } = await supabase.from('profiles').select('skills').eq('id', current.id).single();
  const skills: string[] = profil?.skills ?? [];

  const { data: ks } = await supabase
    .from('keahlian_pekerja')
    .select('skill, pengalaman_tahun, tarif, satuan_tarif, tanpa_sertifikat')
    .eq('user_id', current.id);
  const { data: dok } = await supabase
    .from('dokumen_pekerja')
    .select('id, jenis, judul, skill')
    .eq('user_id', current.id)
    .order('created_at', { ascending: false });
  const { data: sub } = await supabase.from('kategori_sub').select('nama').order('nama');
  const saran = Array.from(new Set(((sub ?? []) as { nama: string }[]).map((s) => s.nama)));

  const { data: ratingList } = await supabase
    .from('rating').select('rating, komentar').eq('untuk_user_id', current.id);

  const jumlahRating = ratingList?.length ?? 0;
  const rataRata = ratingList && ratingList.length > 0
    ? (ratingList.reduce((a, r) => a + r.rating, 0) / ratingList.length).toFixed(1)
    : null;

  return (
    <div className="p-6 max-w-2xl space-y-6">
      <h1 className="text-xl font-semibold text-neutral-900">Profil & Skill</h1>

      <Link
        href="/profil/tarif-dokumen"
        className="block rounded-lg border border-neutral-200 p-4 text-sm hover:bg-neutral-50"
      >
        <span className="font-medium text-neutral-900">Dokumen</span>
        <span className="mt-0.5 block text-neutral-500">Kelola sertifikat, bukti keahlian, atau SIM</span>
      </Link>

      <div className="rounded-lg border border-neutral-200 p-4">
        <h2 className="font-medium text-neutral-900 mb-1">Rating</h2>
        {rataRata ? (
          <p className="text-sm text-neutral-600">
            <span className="text-primary-700 font-semibold">{rataRata} ★</span> dari {jumlahRating} ulasan
          </p>
        ) : (
          <p className="text-sm text-neutral-400">Belum ada rating</p>
        )}
      </div>

      <div>
        <h2 className="font-medium text-neutral-900 mb-2">Skill Saya</h2>
        <KeahlianEditor
          userId={current.id}
          skillList={skills}
          awal={(ks ?? []) as SkillAwal[]}
          dokumen={(dok ?? []) as DokItem[]}
          saran={saran}
        />
      </div>

      {jumlahRating > 0 && (
        <div>
          <h2 className="font-medium text-neutral-900 mb-2">Ulasan</h2>
          <div className="space-y-2">
            {ratingList?.filter((r) => r.komentar).map((r, i) => (
              <div key={i} className="rounded-lg border border-neutral-200 p-3 text-sm">
                <span className="text-primary-700 font-semibold">{r.rating} ★</span>
                <p className="text-neutral-600 mt-1">{r.komentar}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}