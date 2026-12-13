// Verifikasi token Cloudflare Turnstile di server.
// TURNSTILE_MODE=ketat: token wajib. Selain itu (longgar): permintaan tanpa token tetap diterima
// supaya aplikasi versi lama yang belum punya Turnstile masih bisa masuk.
export async function periksaTurnstile(token: string, ip: string): Promise<{ ok: boolean }> {
  const rahasia = process.env.TURNSTILE_SECRET_KEY;
  if (!rahasia) return { ok: true };
  if (!token) return { ok: process.env.TURNSTILE_MODE !== 'ketat' };

  try {
    const form = new URLSearchParams({ secret: rahasia, response: token });
    if (ip && ip !== 'unknown') form.set('remoteip', ip);
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form,
    });
    const data = await res.json().catch(() => null);
    return { ok: data?.success === true };
  } catch (e) {
    console.error('[turnstile] gagal verifikasi:', e);
    return { ok: false };
  }
}