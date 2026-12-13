// Kirim kode OTP lewat email memakai Resend.
export async function sendEmailOtp(email: string, code: string) {
  const kunci = process.env.RESEND_API_KEY;
  const dari = process.env.EMAIL_DARI;
  if (!kunci || !dari) throw new Error('RESEND_API_KEY atau EMAIL_DARI belum diatur');

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${kunci}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: dari,
      to: [email],
      subject: `Kode OTP MADANI: ${code}`,
      text: `Kode OTP MADANI kamu: ${code}\n\nJangan berikan kode ini ke siapa pun. Berlaku 5 menit.\n\nAbaikan email ini jika kamu tidak meminta kode.`,
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Gagal mengirim email OTP (${res.status}) ${detail}`);
  }
}