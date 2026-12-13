'use client';

import { Suspense, useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Loader2, MessageCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

type Tahap = 'utama' | 'kedua';

function VerifyOtpForm() {
  const params = useSearchParams();
  const phone = params.get('phone') || '';
  const email = params.get('email') || '';
  const tujuan = email || phone;
  const fullName = params.get('fullName') || '';
  const kedua = params.get('kedua') || '';
  const keduaEmail = kedua.includes('@');

  const [tahap, setTahap] = useState<Tahap>('utama');
  const [akses, setAkses] = useState('');
  const [target, setTarget] = useState('/pilih-peran');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Kirim kode ke kontak kedua (cadangan). Dipanggil setelah verifikasi pertama berhasil.
  async function kirimKodeKedua(tokenAkses: string) {
    if (keduaEmail) {
      const supabase = createClient();
      const { error: err } = await supabase.auth.updateUser({ email: kedua.trim().toLowerCase() });
      if (err) {
        throw new Error(
          /already|registered/i.test(err.message)
            ? 'Email ini sudah dipakai akun lain.'
            : 'Gagal mengirim kode ke email. Coba lagi.'
        );
      }
    } else {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAkses}` },
        body: JSON.stringify({ phone: kedua }),
      });
      const d = await res.json().catch(() => null);
      if (!res.ok) throw new Error(d?.error ?? 'Gagal mengirim kode ke WhatsApp.');
    }
  }

  async function handleUtama(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(email ? { email, code, fullName } : { phone, code, fullName }),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok || !data?.access_token) {
        setError(data?.error ?? 'Verifikasi gagal, coba lagi');
        setLoading(false);
        return;
      }

      const supabase = createClient();
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token,
      });
      if (sessionError) {
        setError(sessionError.message);
        setLoading(false);
        return;
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();
      let tujuanAkhir = '/pilih-peran';
      if (user) {
        const { data: roles } = await supabase.from('user_roles').select('role').eq('user_id', user.id);
        if (roles && roles.length > 0) tujuanAkhir = '/beranda';
      }

      if (kedua) {
        // Langkah 2: verifikasi kontak kedua (bisa dilewati).
        setAkses(data.access_token);
        setTarget(tujuanAkhir);
        setCode('');
        try {
          await kirimKodeKedua(data.access_token);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Gagal mengirim kode.');
        }
        setTahap('kedua');
        setLoading(false);
        return;
      }

      // Navigasi penuh supaya cookie session terbaca server dan cache router lama tidak dipakai.
      window.location.assign(tujuanAkhir);
    } catch {
      setError('Tidak bisa terhubung ke server');
      setLoading(false);
    }
  }

  async function handleKedua(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      if (keduaEmail) {
        const supabase = createClient();
        const { error: err } = await supabase.auth.verifyOtp({
          email: kedua.trim().toLowerCase(),
          token: code,
          type: 'email_change',
        });
        if (err) {
          setError('Kode salah atau sudah kedaluwarsa');
          setLoading(false);
          return;
        }
      } else {
        const res = await fetch('/api/auth/verify-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${akses}` },
          body: JSON.stringify({ phone: kedua, code, tautkan: true }),
        });
        const d = await res.json().catch(() => null);
        if (!res.ok) {
          setError(d?.error ?? 'Verifikasi gagal, coba lagi');
          setLoading(false);
          return;
        }
      }
      window.location.assign(target);
    } catch {
      setError('Tidak bisa terhubung ke server');
      setLoading(false);
    }
  }

  async function kirimUlangKedua() {
    setLoading(true);
    setError('');
    try {
      await kirimKodeKedua(akses);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim kode.');
    }
    setLoading(false);
  }

  const duaTahap = tahap === 'kedua';

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-20">
      <form onSubmit={duaTahap ? handleKedua : handleUtama} className="w-full max-w-sm">
        <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-100 text-primary-700">
          <MessageCircle className="h-6 w-6" />
        </div>

        {!duaTahap ? (
          <>
            <h1 className="text-3xl font-extrabold text-ink-700">Masukkan kode OTP</h1>
            <p className="mt-2 text-neutral-600">
              Kode 6 digit sudah dikirim lewat {email ? 'email' : 'WhatsApp'} ke{' '}
              <span className="font-semibold text-ink-700">{tujuan}</span>.
            </p>
            {fullName && (
              <p className="mt-1 text-sm text-neutral-500">
                Mendaftar sebagai <span className="font-semibold text-neutral-700">{fullName}</span>
              </p>
            )}
          </>
        ) : (
          <>
            <h1 className="text-3xl font-extrabold text-ink-700">
              Tambah {keduaEmail ? 'email' : 'WhatsApp'} cadangan
            </h1>
            <p className="mt-2 text-neutral-600">
              Kode 6 digit dikirim ke <span className="font-semibold text-ink-700">{kedua}</span>. Dengan kontak
              ini kamu tetap bisa masuk jika {keduaEmail ? 'WhatsApp' : 'email'} sedang bermasalah.
            </p>
            <p className="mt-1 text-sm text-neutral-500">
              Jika dilewati, kontak ini belum bisa dipakai untuk masuk.
            </p>
          </>
        )}

        <input
          value={code}
          onChange={(e) => {
            setCode(e.target.value.replace(/\D/g, ''));
            if (error) setError('');
          }}
          required
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="000000"
          aria-label="Kode OTP"
          className="mt-8 w-full rounded-2xl border-2 border-neutral-200 bg-white px-4 py-4 text-center font-display text-3xl font-bold tracking-[0.5em] text-ink-700 placeholder:text-neutral-300 focus:border-ink-700 focus:outline-none"
        />

        {error && (
          <p role="alert" className="mt-3 text-sm font-medium text-red-600">
            {error}
          </p>
        )}

        <button
          disabled={loading || code.length < 6}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-ink-700 py-3.5 font-semibold text-white hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {loading ? 'Memverifikasi...' : 'Verifikasi'}
        </button>

        {duaTahap ? (
          <div className="mt-5 flex items-center justify-between text-sm">
            <button
              type="button"
              onClick={kirimUlangKedua}
              disabled={loading}
              className="font-semibold text-ink-700 underline underline-offset-4 disabled:opacity-40"
            >
              Kirim ulang kode
            </button>
            <button
              type="button"
              onClick={() => window.location.assign(target)}
              className="font-semibold text-neutral-500 underline underline-offset-4"
            >
              Lewati
            </button>
          </div>
        ) : (
          <p className="mt-5 text-center text-sm text-neutral-500">
            {email ? 'Salah email?' : 'Salah nomor?'}{' '}
            <Link href="/login" className="font-semibold text-ink-700 underline underline-offset-4">
              {email ? 'Ganti email' : 'Ganti nomor'}
            </Link>
          </p>
        )}
      </form>
    </div>
  );
}

export default function VerifyOtpPage() {
  return (
    <Suspense>
      <VerifyOtpForm />
    </Suspense>
  );
}