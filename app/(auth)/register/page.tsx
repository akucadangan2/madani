'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Loader2, Mail, MessageCircle, Phone, ShieldCheck, User } from 'lucide-react';
import Turnstile from '@/components/turnstile';

type Metode = 'wa' | 'email';

const PERLU_TOKEN = !!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const POLA_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const inputCls =
  'h-14 w-full rounded-2xl border-2 border-neutral-200 bg-white pl-12 pr-4 text-[15px] font-medium text-neutral-900 outline-none transition placeholder:font-normal placeholder:text-neutral-400 focus:border-ink-700';

const tabCls = (aktif: boolean) =>
  `flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition ${
    aktif ? 'bg-white text-ink-700 shadow-sm' : 'text-neutral-500 hover:text-neutral-700'
  }`;

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [metode, setMetode] = useState<Metode>('wa');
  const [token, setToken] = useState('');
  const [reset, setReset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const nama = fullName.trim();
    const hp = phone.trim();
    const mail = email.trim().toLowerCase();
    if (nama.length < 3) return setError('Nama lengkap minimal 3 karakter');
    if (hp.replace(/\D/g, '').length < 9) return setError('Nomor HP tidak valid');
    if (!POLA_EMAIL.test(mail)) return setError('Email tidak valid');

    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          metode === 'email'
            ? { email: mail, fullName: nama, daftar: true, kedua: hp, turnstileToken: token }
            : { phone: hp, daftar: true, kedua: mail, turnstileToken: token }
        ),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        setError(data?.error ?? 'Gagal mengirim OTP, coba lagi');
        setLoading(false);
        setReset((n) => n + 1);
        return;
      }

      const utama =
        metode === 'email'
          ? `email=${encodeURIComponent(data?.email ?? mail)}`
          : `phone=${encodeURIComponent(data?.phone ?? hp)}`;
      const kedua = metode === 'email' ? hp : mail;
      router.push(
        `/verify-otp?${utama}&fullName=${encodeURIComponent(nama)}&kedua=${encodeURIComponent(kedua)}`
      );
    } catch {
      setError('Tidak bisa terhubung ke server');
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-20">
      <form onSubmit={handleSubmit} className="w-full max-w-sm">
        <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-100 text-primary-700">
          <User className="h-6 w-6" />
        </div>

        <h1 className="text-3xl font-extrabold text-ink-700">Buat akun baru</h1>
        <p className="mt-2 text-neutral-600">
          Isi nomor HP dan email. Salah satunya dipakai untuk kode pertama, yang lain jadi cadangan untuk masuk.
        </p>

        <div className="mt-8 space-y-4">
          <div>
            <label htmlFor="nama" className="mb-1.5 block text-sm font-semibold text-neutral-800">
              Nama lengkap
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-neutral-400" />
              <input
                id="nama"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (error) setError('');
                }}
                required
                autoComplete="name"
                placeholder="Sesuai KTP"
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label htmlFor="phone" className="mb-1.5 block text-sm font-semibold text-neutral-800">
              Nomor HP (WhatsApp)
            </label>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-neutral-400" />
              <input
                id="phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (error) setError('');
                }}
                required
                placeholder="0812 3456 7890"
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label htmlFor="email" className="mb-1.5 block text-sm font-semibold text-neutral-800">
              Alamat email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-neutral-400" />
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError('');
                }}
                required
                placeholder="nama@email.com"
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-sm font-semibold text-neutral-800">Kirim kode pertama lewat</p>
            <div className="grid grid-cols-2 gap-1 rounded-2xl bg-neutral-100 p-1">
              <button type="button" onClick={() => setMetode('wa')} className={tabCls(metode === 'wa')}>
                <MessageCircle className="h-4 w-4" />
                WhatsApp
              </button>
              <button type="button" onClick={() => setMetode('email')} className={tabCls(metode === 'email')}>
                <Mail className="h-4 w-4" />
                Email
              </button>
            </div>
          </div>

          <Turnstile onToken={setToken} resetKey={reset} />
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-600">
            {error}
          </p>
        )}

        <button
          disabled={loading || (PERLU_TOKEN && !token)}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-ink-700 py-3.5 font-semibold text-white hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Mengirim OTP...
            </>
          ) : (
            <>
              {metode === 'email' ? 'Kirim OTP via Email' : 'Kirim OTP via WhatsApp'}
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>

        <div className="mt-6 flex items-start gap-3 rounded-xl bg-neutral-50 p-3.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" />
          <p className="text-xs leading-5 text-neutral-500">
            Kode OTP hanya dipakai untuk masuk. Jangan berikan kode ini kepada siapa pun.
          </p>
        </div>

        <p className="mt-5 text-center text-sm text-neutral-500">
          Sudah punya akun?{' '}
          <Link href="/login" className="font-semibold text-ink-700 underline underline-offset-4">
            Masuk
          </Link>
        </p>
      </form>
    </div>
  );
}