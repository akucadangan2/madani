'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';

function kembali(taskId: string, kunci: 'ok' | 'error', pesan: string): never {
  redirect(`/kerja/${taskId}?${kunci}=${encodeURIComponent(pesan)}`);
}

/** Pekerja menandai pekerjaan selesai. Dana baru cair setelah pemberi kerja menyetujui. */
export async function pekerjaTandaiSelesai(taskId: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc('rpc_pekerja_tandai_selesai', { p_task_id: taskId });
  revalidatePath(`/kerja/${taskId}`);
  if (error) kembali(taskId, 'error', error.message);
  kembali(taskId, 'ok', 'Pekerjaan ditandai selesai. Menunggu persetujuan pemberi kerja.');
}

/** Membatalkan pekerjaan yang berjalan. Dana yang ditahan dikembalikan ke saldo pemberi kerja. */
export async function batalkanTaskRefund(taskId: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc('rpc_batalkan_task_refund', { p_task_id: taskId });
  revalidatePath(`/kerja/${taskId}`);
  if (error) kembali(taskId, 'error', error.message);
  kembali(taskId, 'ok', 'Pekerjaan dibatalkan. Dana dikembalikan ke saldo pemberi kerja.');
}