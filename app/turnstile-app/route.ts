import { NextResponse } from 'next/server';

// Halaman kecil berisi widget Cloudflare Turnstile untuk aplikasi mobile (dimuat di WebView).
export const dynamic = 'force-dynamic';

export function GET() {
  const kunci = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '';
  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>html,body{margin:0;background:transparent;display:flex;justify-content:center;align-items:center;height:100%}</style>
<script>
var KUNCI = ${JSON.stringify(kunci)};
function kirim(p){ try { TurnstileChannel.postMessage(p); } catch (e) {} }
function pasang(){
  if (!KUNCI) { kirim('NOKEY'); return; }
  turnstile.render('#kotak', {
    sitekey: KUNCI, appearance: 'interaction-only',
    language: 'id',
    callback: function(t){ kirim(t); },
    'expired-callback': function(){ kirim('EXPIRED'); },
    'error-callback': function(){ kirim('ERROR'); }
  });
  kirim('READY');
}
</script>
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?onload=pasang&render=explicit" async defer></script>
</head>
<body><div id="kotak"></div></body>
</html>`;
  return new NextResponse(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}