'use client';

import { Mail, MessageCircle, Phone } from 'lucide-react';
import Turnstile from '@/components/turnstile';

export type Metode = 'wa' | 'email';

const inputCls =
  'h-14 w-full rounded-2xl border-2 border-neutral-200 bg-white pl-12 pr-4 text-[15px] font-medium text-neutral-900 outline-none transition placeholder:font-normal placeholder:text-neutral-400 focus:border-ink-700';

const tabCls = (aktif: boolean) =>
  `flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition ${
    aktif ? 'bg-white text-ink-700 shadow-sm' : 'text-neutral-500 hover:text-neutral-700'
  }`;

export default function AuthIdentitas({
  metode,
  onMetode,
  phone,
  onPhone,
  email,
  onEmail,
  onToken,
  resetKey,
  onUbah,
}: {
  metode: Metode;
  onMetode: (m: Metode) => void;
  phone: string;
  onPhone: (v: string) => void;
  email: string;
  onEmail: (v: string) => void;
  onToken: (t: string) => void;
  resetKey: number;
  onUbah?: () => void;
}) {
  return (
    <div>
      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-neutral-100 p-1">
        <button type="button" onClick={() => onMetode('wa')} className={tabCls(metode === 'wa')}>
          <MessageCircle className="h-4 w-4" />
          WhatsApp
        </button>
        <button type="button" onClick={() => onMetode('email')} className={tabCls(metode === 'email')}>
          <Mail className="h-4 w-4" />
          Email
        </button>
      </div>

      <div className="mt-4">
        {metode === 'wa' ? (
          <>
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
                  onPhone(e.target.value);
                  onUbah?.();
                }}
                required
                placeholder="0812 3456 7890"
                className={inputCls}
              />
            </div>
            <p className="mt-1.5 text-xs text-neutral-500">Kode OTP dikirim ke nomor ini lewat WhatsApp.</p>
          </>
        ) : (
          <>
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
                  onEmail(e.target.value);
                  onUbah?.();
                }}
                required
                placeholder="nama@email.com"
                className={inputCls}
              />
            </div>
            <p className="mt-1.5 text-xs text-neutral-500">Kode OTP dikirim ke email ini.</p>
          </>
        )}
      </div>

      <Turnstile onToken={onToken} resetKey={resetKey} />
    </div>
  );
}