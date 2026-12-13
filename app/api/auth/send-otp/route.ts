import { randomInt } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendWhatsAppOtp } from '@/lib/fonnte';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';

// Email: kode dibuat dan dikirim oleh Supabase Auth (SMTP diatur di dashboard Supabase).
async function kirimEmailSupabase(email: string, nama: string) {
  const anon = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
  const { error } = await anon.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true, data: nama ? { full_name: nama } : undefined },
  });
  if (error) throw error;
}
import { periksaTurnstile } from '@/lib/turnstile';

const BATAS_PER_TUJUAN = 3; // maks kode per nomor/email per 10 menit
const JEDA_DETIK = 60; // jarak minimal antar permintaan per nomor/email
const BATAS_PER_IP = 10; // maks kode per IP per jam
const BATAS_HARIAN = Number(process.env.OTP_MAKS_HARIAN ?? 500); // pagar total per 24 jam
const POLA_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function normalizePhone(phone: string) {
  const digits = phone.replace(/\D/g, '');
  return digits.startsWith('62') ? `+${digits}` : `+62${digits.replace(/^0/, '')}`;
}

function ambilIp(request: NextRequest) {
  const xff = request.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  return request.headers.get('x-real-ip') ?? 'unknown';
}

function tolak(pesan: string, status: number, retryDetik?: number) {
  return NextResponse.json(
    { error: pesan },
    { status, headers: retryDetik ? { 'Retry-After': String(retryDetik) } : undefined }
  );
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const phone = typeof body?.phone === 'string' ? body.phone : '';
  const emailMentah = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const token = typeof body?.turnstileToken === 'string' ? body.turnstileToken : '';
  const namaLengkap = typeof body?.fullName === 'string' ? body.fullName.trim().slice(0, 100) : '';
  if (!phone && !emailMentah) return tolak('Nomor HP atau email wajib diisi', 400);

  const ip = ambilIp(request);

  // Cloudflare Turnstile: cek sebelum kode dikirim supaya bot tidak memicu WhatsApp/email.
  // Langkah tautkan kontak kedua: pengguna sudah login, jadi Turnstile tidak diminta lagi.
  let sudahLogin = false;
  const authHdr = request.headers.get('authorization') ?? '';
  if (authHdr.startsWith('Bearer ')) {
    const { data: u } = await createAdminClient().auth.getUser(authHdr.slice(7));
    sudahLogin = !!u?.user;
  }
  // Akun demo (untuk reviewer Apple/Google) dikecualikan dari Turnstile.
  const demoHp = process.env.DEMO_PHONE ? normalizePhone(process.env.DEMO_PHONE) : null;
  const akunDemo = !!demoHp && !!phone && normalizePhone(phone) === demoHp;
  const ts = sudahLogin || akunDemo ? { ok: true } : await periksaTurnstile(token, ip);
  if (!ts.ok) {
    return tolak('Verifikasi keamanan gagal. Perbarui aplikasi MADANI ke versi terbaru, atau muat ulang halaman ini lalu coba lagi.', 403);
  }

  const pakaiEmail = !!emailMentah && !phone;
  const kolom: 'phone' | 'email' = pakaiEmail ? 'email' : 'phone';
  let tujuan: string;
  if (pakaiEmail) {
    if (emailMentah.length > 254 || !POLA_EMAIL.test(emailMentah)) {
      return tolak('Email tidak valid', 400);
    }
    tujuan = emailMentah;
  } else {
    tujuan = normalizePhone(phone);
    if (!/^\+628\d{8,11}$/.test(tujuan)) {
      return tolak('Nomor HP tidak valid. Gunakan nomor Indonesia, contoh 0812xxxxxxxx', 400);
    }
  }

  const supabase = createAdminClient();

  // Saat daftar: kedua kontak (yang dipakai untuk kode dan kontak cadangan) harus belum terdaftar.
  if (body?.daftar === true) {
    const kedua = typeof body?.kedua === 'string' ? body.kedua.trim() : '';
    const daftarHp: string[] = [];
    const daftarEmail: string[] = [];
    (pakaiEmail ? daftarEmail : daftarHp).push(tujuan);
    if (kedua) {
      if (kedua.includes('@')) daftarEmail.push(kedua.toLowerCase());
      else daftarHp.push(normalizePhone(kedua));
    }
    let terdaftar = false;
    for (const hp of daftarHp) {
      const { data: idHp, error: errHp } = await supabase.rpc('cari_user_id_hp', {
        p_hp: hp.replace(/^\+/, ''),
      });
      if (errHp) return tolak('Terjadi kesalahan di server', 500);
      if (typeof idHp === 'string' && idHp) terdaftar = true;
    }
    for (const em of daftarEmail) {
      const { data } = await supabase.rpc('cari_user_id_email', { p_email: em });
      if (typeof data === 'string' && data) terdaftar = true;
    }
    if (terdaftar) {
      return tolak('Nomor HP atau email sudah terdaftar. Silakan masuk.', 409);
    }
  }

  // Akun demo untuk reviewer Apple/Google: kode tetap, tanpa kirim WhatsApp.
  const demoPhone = process.env.DEMO_PHONE ? normalizePhone(process.env.DEMO_PHONE) : null;
  const demoOtp = process.env.DEMO_OTP ?? '';
  const isDemo = !pakaiEmail && !!demoPhone && !!demoOtp && tujuan === demoPhone;

  if (!isDemo) {
    const sekarang = Date.now();
    const sepuluhMenit = new Date(sekarang - 10 * 60 * 1000).toISOString();
    const satuJam = new Date(sekarang - 60 * 60 * 1000).toISOString();
    const sehari = new Date(sekarang - 24 * 60 * 60 * 1000).toISOString();

    const { data: terbaru, error: errTujuan } = await supabase
      .from('otp_codes')
      .select('created_at')
      .eq(kolom, tujuan)
      .gte('created_at', sepuluhMenit)
      .order('created_at', { ascending: false });
    if (errTujuan) return tolak('Terjadi kesalahan di server', 500);

    if ((terbaru?.length ?? 0) >= BATAS_PER_TUJUAN) {
      return tolak('Terlalu banyak permintaan kode. Coba lagi dalam 10 menit.', 429, 600);
    }
    const terakhir = terbaru?.[0]?.created_at;
    if (terakhir) {
      const lewat = (sekarang - new Date(terakhir).getTime()) / 1000;
      if (lewat < JEDA_DETIK) {
        const sisa = Math.ceil(JEDA_DETIK - lewat);
        return tolak(`Tunggu ${sisa} detik sebelum meminta kode lagi.`, 429, sisa);
      }
    }

    const { count: jumlahIp } = await supabase
      .from('otp_codes')
      .select('id', { count: 'exact', head: true })
      .eq('ip', ip)
      .gte('created_at', satuJam);
    if ((jumlahIp ?? 0) >= BATAS_PER_IP) {
      return tolak('Terlalu banyak permintaan dari perangkat ini. Coba lagi nanti.', 429, 3600);
    }

    const { count: jumlahHarian } = await supabase
      .from('otp_codes')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', sehari);
    if ((jumlahHarian ?? 0) >= BATAS_HARIAN) {
      return tolak('Layanan OTP sedang padat. Coba lagi beberapa jam lagi.', 503, 3600);
    }
  }

  const code = isDemo ? demoOtp : randomInt(100000, 1000000).toString();

  const { data: baris, error } = await supabase
    .from('otp_codes')
    .insert({
      phone: pakaiEmail ? null : tujuan,
      email: pakaiEmail ? tujuan : null,
      code,
      ip,
      expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    })
    .select('id')
    .single();
  if (error || !baris) return tolak('Terjadi kesalahan di server', 500);

  if (!isDemo) {
    try {
      if (pakaiEmail) await kirimEmailSupabase(tujuan, namaLengkap);
      else await sendWhatsAppOtp(tujuan, code);
    } catch (e) {
      console.error('[send-otp] gagal kirim kode:', e);
      // Jangan hitung permintaan yang gagal terkirim.
      await supabase.from('otp_codes').delete().eq('id', baris.id);
      return tolak('Gagal mengirim kode OTP. Coba lagi sebentar lagi.', 502);
    }
  }

  return NextResponse.json(pakaiEmail ? { success: true, email: tujuan } : { success: true, phone: tujuan });
}