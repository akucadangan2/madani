import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { kirimPesan, hapusRiwayat } from '@/lib/actions/chat';
import AutoRefresh from '../_components/auto-refresh';
import ScrollBawah from '../_components/scroll-bawah';
import KirimForm from '../_components/kirim-form';
import PesanPekerja from '@/app/app/cari-pekerja/pesan-pekerja';

export const dynamic = 'force-dynamic';

type Info = {
  lawan_id: string;
  lawan_nama: string;
  konteks_label: string | null;
  konteks_href: string | null;
};
type Pesan = {
  id: string;
  pengirim_id: string;
  isi: string;
  created_at: string;
  dibaca_at: string | null;
};

function jam(iso: string) {
  return new Date(iso).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  });
}

export default async function ChatRoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: infoData } = await supabase.rpc('rpc_info_chat', { p_percakapan_id: id });
  const lawan = ((infoData ?? []) as Info[])[0];
  if (!lawan) notFound();

  await supabase.rpc('rpc_tandai_dibaca', { p_percakapan_id: id });

  const { data: pData } = await supabase.rpc('app_pesan_chat', { p_percakapan_id: id });
  const pesan = (pData ?? []) as Pesan[];

  return (
    <div className="mx-auto max-w-xl px-4 pb-4 pt-4">
      <AutoRefresh ms={5000} />
      <ScrollBawah n={pesan.length} />

      <div className="sticky top-0 z-10 -mx-4 border-b border-neutral-100 bg-white/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <Link href="/chat" aria-label="Kembali" className="text-neutral-600 hover:text-neutral-900">
            <ChevronLeft className="h-5 w-5" />
          </Link>
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary-50 text-sm font-semibold text-secondary-700">
            {(lawan.lawan_nama || '?').charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-neutral-900">{lawan.lawan_nama}</div>
            {lawan.konteks_label &&
              (lawan.konteks_href ? (
                <Link href={lawan.konteks_href} className="block truncate text-xs text-secondary-700 underline">
                  Tentang: {lawan.konteks_label}
                </Link>
              ) : (
                <span className="block truncate text-xs text-neutral-500">Tentang: {lawan.konteks_label}</span>
              ))}
          </div>
        </div>
      </div>

      <div className="mt-3">
        <PesanPekerja pekerjaId={lawan.lawan_id} label="Pesan jasa pekerja ini" />
      </div>

      <details className="mt-3 rounded-xl border border-neutral-200 bg-neutral-50 p-3">
        <summary className="cursor-pointer text-xs font-medium text-neutral-600">Hapus riwayat chat</summary>
        <form action={hapusRiwayat.bind(null, id)} className="mt-2 space-y-2">
          <p className="text-xs text-neutral-500">
            Semua pesan di percakapan ini dihapus dari tampilanmu. Pesan lawan bicara tidak ikut terhapus, dan percakapan muncul lagi bila ada pesan baru.
          </p>
          <button className="rounded-full border border-red-300 bg-white px-4 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50">
            Ya, hapus riwayat
          </button>
        </form>
      </details>

      <div className="mt-4 space-y-2">
        {pesan.length === 0 && (
          <p className="py-10 text-center text-sm text-neutral-400">Belum ada pesan. Mulai percakapan di bawah.</p>
        )}

        {pesan.map((m) => {
          const saya = m.pengirim_id === user.id;
          return (
            <div key={m.id} className={`flex ${saya ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm ${
                  saya ? 'rounded-br-md bg-ink-900 text-white' : 'rounded-bl-md bg-neutral-100 text-neutral-900'
                }`}
              >
                <p className="whitespace-pre-wrap break-words">{m.isi}</p>
                <p className={`mt-0.5 text-right text-[10px] ${saya ? 'text-white/60' : 'text-neutral-400'}`}>
                  {jam(m.created_at)}
                  {saya && m.dibaca_at ? ' - Dibaca' : ''}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <KirimForm kirim={kirimPesan.bind(null, id)} />
    </div>
  );
}