import { NextResponse, type NextRequest } from 'next/server';
import { createHmac } from 'crypto';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';

type AdminClient = ReturnType<typeof createAdminClient>;

const MAKS_PERCOBAAN = 5;
const POLA_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function normalizePhone(phone: string) {
  const digits = phone.replace(/\D/g, '');
  return digits.startsWith('62') ? `+${digits}` : `+62${digits.replace(/^0/, '')}`;
}

// Fallback: cari user di auth.users berdasarkan nomor HP (tanpa "+").
async function findUserIdByPhone(supabase: AdminClient, normalizedPhone: string) {
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error || !data?.users?.length) return null;
    const found = data.users.find((u) => (u.phone ?? '').replace(/^\+/, '') === normalizedPhone);
    if (found) return found.id;
    if (data.users.length < 1000) return null;
  }
  return null;
}

async function cariUserIdEmail(supabase: AdminClient, email: string) {
  const { data } = await supabase.rpc('cari_user_id_email', { p_email: email });
  return typeof data === 'string' ? data : null;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const phoneRaw = typeof body?.phone === 'string' ? body.phone : '';
    const emailRaw = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const kode =
      typeof body?.code === 'string' || typeof body?.code === 'number' ? String(body.code).trim() : '';
    const fullName = typeof body?.fullName === 'string' ? body.fullName.trim().slice(0, 100) : '';
    if ((!phoneRaw && !emailRaw) || !kode) {
      return NextResponse.json({ error: 'Nomor HP atau email dan kode wajib diisi' }, { status: 400 });
    }

    const pakaiEmail = !!emailRaw && !phoneRaw;
    if (pakaiEmail && !POLA_EMAIL.test(emailRaw)) {
      return NextResponse.json({ error: 'Email tidak valid' }, { status: 400 });
    }

    const phone = pakaiEmail ? '' : normalizePhone(phoneRaw);
    const supabase = createAdminClient();

    if (pakaiEmail) {
      // Email: kode diperiksa oleh Supabase Auth.
      const anonEmail = createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        { auth: { persistSession: false, autoRefreshToken: false } }
      );
      const { data: hasil, error: errEmail } = await anonEmail.auth.verifyOtp({
        email: emailRaw,
        token: kode,
        type: 'email',
      });
      if (errEmail || !hasil.session) {
        return NextResponse.json({ error: 'Kode OTP salah atau sudah kedaluwarsa' }, { status: 400 });
      }
      return NextResponse.json({
        access_token: hasil.session.access_token,
        refresh_token: hasil.session.refresh_token,
      });
    }

    // Ambil OTP terbaru yang masih berlaku untuk tujuan ini (bukan dicari berdasarkan kode).
    const { data: otpRow } = await supabase
      .from('otp_codes')
      .select('id, code')
      .eq(pakaiEmail ? 'email' : 'phone', pakaiEmail ? emailRaw : phone)
      .gte('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!otpRow) {
      return NextResponse.json({ error: 'Kode OTP salah atau sudah kedaluwarsa' }, { status: 400 });
    }

    // Catat percobaan secara atomik SEBELUM membandingkan kode, supaya tebakan paralel ikut terhitung.
    const { data: percobaan, error: errCoba } = await supabase.rpc('otp_catat_percobaan', {
      p_id: otpRow.id,
    });
    if (errCoba) {
      return NextResponse.json({ error: 'Terjadi kesalahan di server' }, { status: 500 });
    }
    const ke = typeof percobaan === 'number' ? percobaan : 1;
    if (ke > MAKS_PERCOBAAN) {
      await supabase.from('otp_codes').delete().eq('id', otpRow.id);
      return NextResponse.json(
        { error: 'Terlalu banyak percobaan. Minta kode OTP baru.' },
        { status: 429 }
      );
    }
    if (otpRow.code !== kode) {
      const sisa = Math.max(MAKS_PERCOBAAN - ke, 0);
      return NextResponse.json(
        { error: `Kode OTP salah. Sisa percobaan: ${sisa}.` },
        { status: 400 }
      );
    }

    if (body?.tautkan === true) {
      // Menautkan nomor HP ke akun yang sedang login (kontak cadangan).
      const authHdr = request.headers.get('authorization') ?? '';
      const tokenUser = authHdr.startsWith('Bearer ') ? authHdr.slice(7) : '';
      let uidLogin: string | null = null;
      if (tokenUser) {
        const { data: pengguna } = await supabase.auth.getUser(tokenUser);
        uidLogin = pengguna?.user?.id ?? null;
      }
      if (!uidLogin) {
        return NextResponse.json({ error: 'Sesi login tidak valid' }, { status: 401 });
      }
      const nomorTanpaPlus = phone.replace(/^\+/, '');
      const { data: idHp, error: errHp } = await supabase.rpc('cari_user_id_hp', {
        p_hp: nomorTanpaPlus,
        p_kecuali: uidLogin,
      });
      if (errHp) {
        return NextResponse.json({ error: 'Terjadi kesalahan di server' }, { status: 500 });
      }
      if (typeof idHp === 'string' && idHp) {
        return NextResponse.json({ error: 'Nomor ini sudah dipakai akun lain.' }, { status: 409 });
      }
      const { data: dipakai } = await supabase
        .from('profiles')
        .select('id')
        .eq('phone', nomorTanpaPlus)
        .neq('id', uidLogin)
        .maybeSingle();
      if (dipakai) {
        return NextResponse.json({ error: 'Nomor ini sudah dipakai akun lain.' }, { status: 409 });
      }
      const { error: errTaut } = await supabase.auth.admin.updateUserById(uidLogin, {
        phone,
        phone_confirm: true,
      });
      if (errTaut) {
        return NextResponse.json({ error: 'Nomor ini tidak bisa ditautkan ke akun.' }, { status: 409 });
      }
      await supabase.from('profiles').update({ phone: nomorTanpaPlus }).eq('id', uidLogin);
      await supabase.from('otp_codes').delete().eq('id', otpRow.id);
      return NextResponse.json({ success: true });
    }

    let userId: string | null | undefined;

    if (pakaiEmail) {
      userId = await cariUserIdEmail(supabase, emailRaw);
      if (!userId) {
        const { data: created, error: createError } = await supabase.auth.admin.createUser({
          email: emailRaw,
          email_confirm: true,
          user_metadata: { full_name: fullName },
        });
        if (createError) {
          userId = await cariUserIdEmail(supabase, emailRaw);
          if (!userId) {
            return NextResponse.json({ error: createError.message }, { status: 500 });
          }
        } else {
          userId = created.user.id;
        }
      }
    } else {
      // Supabase menyimpan auth.users.phone tanpa tanda "+", jadi samakan formatnya.
      const normalizedPhone = phone.replace(/^\+/, '');

      const { data: existingProfile } = await supabase
        .from('profiles')
        .select('id')
        .eq('phone', normalizedPhone)
        .maybeSingle();

      userId = existingProfile?.id;

      if (!userId) {
        const { data: created, error: createError } = await supabase.auth.admin.createUser({
          phone,
          phone_confirm: true,
          user_metadata: { full_name: fullName },
        });

        if (createError) {
          // User sudah ada di auth.users tapi belum punya baris profiles.
          userId = await findUserIdByPhone(supabase, normalizedPhone);
          if (!userId) {
            return NextResponse.json({ error: createError.message }, { status: 500 });
          }
        } else {
          userId = created.user.id;
        }
      }
    }

    if (!userId) {
      return NextResponse.json({ error: 'Akun tidak ditemukan' }, { status: 500 });
    }

    // Password tetap per user (turunan ID user + rahasia server). Tidak diganti tiap login,
    // karena mengganti password mencabut semua sesi lain milik user itu.
    const rahasia = process.env.AUTH_PASS_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
    if (!rahasia) {
      console.error('[verify-otp] AUTH_PASS_SECRET belum diatur');
      return NextResponse.json({ error: 'Konfigurasi server belum lengkap' }, { status: 500 });
    }
    const kataSandi = createHmac('sha256', rahasia).update(`madani-login:${userId}`).digest('hex');
    const kredensial = pakaiEmail
      ? { email: emailRaw, password: kataSandi }
      : { phone, password: kataSandi };

    // Sign-in memakai client anon TERPISAH, supaya client admin tidak berubah jadi sesi user.
    const anon = createSupabaseClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );
    let masuk = await anon.auth.signInWithPassword(kredensial);
    if (masuk.error || !masuk.data.session) {
      // Login pertama: pasang password tetap sekali saja.
      const { error: updateError } = await supabase.auth.admin.updateUserById(userId, {
        password: kataSandi,
      });
      if (updateError) {
        return NextResponse.json({ error: updateError.message }, { status: 500 });
      }
      masuk = await anon.auth.signInWithPassword(kredensial);
    }
    const signInData = masuk.data;
    const signInError = masuk.error;
    if (signInError || !signInData.session) {
      return NextResponse.json(
        { error: signInError?.message ?? 'Gagal membuat sesi login' },
        { status: 500 }
      );
    }

    // OTP dihapus setelah sesi berhasil dibuat (sekali pakai).
    await supabase.from('otp_codes').delete().eq('id', otpRow.id);

    return NextResponse.json({
      access_token: signInData.session.access_token,
      refresh_token: signInData.session.refresh_token,
    });
  } catch (e) {
    console.error('[verify-otp] exception:', e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Terjadi kesalahan di server' },
      { status: 500 }
    );
  }
}