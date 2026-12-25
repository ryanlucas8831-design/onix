#!/usr/bin/env python3
"""Gera www/index.html a partir de fonte/index.html, trocando o que vem da internet por arquivos do próprio app."""
import re, pathlib, hashlib
r = pathlib.Path(__file__).parent; h = (r/'fonte/index.html').read_text()
h, n = re.subn(r'<link rel="stylesheet" href="https://fonts\.googleapis[^>]*>', '''<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icones/icone.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="icones/icone-180.png">
<meta name="theme-color" content="#0c0c0e"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="Ônix">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' https://apis.google.com; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self' blob: data: https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com; frame-src https://*.firebaseapp.com; object-src 'none'; base-uri 'none'">
<style>@font-face{font-family:"Schibsted Grotesk";src:url(libs/fonte.woff2) format("woff2");font-weight:400 900;font-display:swap}</style>''', h); assert n == 1
h, n = re.subn(r'<script src="nucleo\.js"></script>', '<script src="libs/capacitor.js"></script>\n<script src="base.js"></script>\n<script src="firebase-config.js"></script>\n<script src="nuvem.js"></script>\n<script src="nucleo.js"></script>', h); assert n == 1
h = re.sub(r'env\((safe-area-inset-\w+)\)', r'var(--\1, env(\1, 0px))', h)  # áreas seguras no Android
if re.search(r'^window\.ONIX_IA = \{', (r/'www/firebase-config.js').read_text(), re.M):  # a IA e o reCAPTCHA só entram na lista de endereços se estiverem ligados
    for x, y in (('script-src', 'https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/'), ('connect-src', 'https://firebasevertexai.googleapis.com https://content-firebaseappcheck.googleapis.com https://www.google.com/recaptcha/'), ('frame-src', 'https://www.google.com/recaptcha/')): h, n = re.subn(x + ' ', f'{x} {y} ', h, count=1); assert n == 1
(r/'www/index.html').write_text(h)
for f in ('app.js', 'nucleo.js', 'voz.js'): (r/'www'/f).write_text((r/'fonte'/f).read_text())
v = hashlib.sha256(b''.join((r/'www'/f).read_bytes() for f in ('index.html', 'app.js', 'nucleo.js', 'voz.js', 'base.js', 'nuvem.js', 'firebase-config.js', 'privacidade.html', 'termos.html', 'libs/firebase.js'))).hexdigest()[:10]
s = (r/'www/sw.js').read_text(); (r/'www/sw.js').write_text(re.sub(r"const V = '[^']*'", f"const V = 'onix-{v}'", s)); print('versão', v)
