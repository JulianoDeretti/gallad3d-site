// ══════════════════════════════════════════════════════════════
// ENTRAR COM GOOGLE — confere o "ID token" que o botão do Google entrega
// Só precisa do Client ID (público). Nenhuma senha ou segredo é usado.
// ══════════════════════════════════════════════════════════════

const crypto = require('crypto');

const CLIENT_ID = (process.env.GOOGLE_CLIENT_ID || '').trim();
const CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const EMISSORES = ['accounts.google.com', 'https://accounts.google.com'];

let cache = { chaves: null, ate: 0 };

async function chavesGoogle(forcar) {
    if (!forcar && cache.chaves && Date.now() < cache.ate) return cache.chaves;
    const r = await fetch(CERTS_URL, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw new Error('Não foi possível falar com o Google');
    const j = await r.json();
    const idade = /max-age=(\d+)/.exec(r.headers.get('cache-control') || '');
    cache = { chaves: j.keys || [], ate: Date.now() + Math.min(Number(idade ? idade[1] : 3600), 86400) * 1000 };
    return cache.chaves;
}

const b64 = (s) => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');

// Devolve os dados do usuário se o token for válido; senão, null
async function conferirTokenGoogle(token) {
    if (!CLIENT_ID || typeof token !== 'string' || token.length > 4096) return null;
    const partes = token.split('.');
    if (partes.length !== 3) return null;
    let cab, dados;
    try { cab = JSON.parse(b64(partes[0]).toString('utf8')); dados = JSON.parse(b64(partes[1]).toString('utf8')); } catch { return null; }
    if (cab.alg !== 'RS256' || !cab.kid) return null;

    let chave = (await chavesGoogle(false)).find(k => k.kid === cab.kid);
    if (!chave) chave = (await chavesGoogle(true)).find(k => k.kid === cab.kid);
    if (!chave) return null;

    const ok = crypto.verify('RSA-SHA256', Buffer.from(partes[0] + '.' + partes[1]),
        crypto.createPublicKey({ key: chave, format: 'jwk' }), b64(partes[2]));
    if (!ok) return null;

    const agora = Math.floor(Date.now() / 1000);
    if (!EMISSORES.includes(dados.iss)) return null;
    if (dados.aud !== CLIENT_ID) return null;
    if (!dados.exp || dados.exp < agora - 30) return null;
    if (dados.iat && dados.iat > agora + 300) return null;
    if (dados.email_verified !== true && dados.email_verified !== 'true') return null;
    if (!dados.email || !dados.sub) return null;

    return {
        sub: String(dados.sub),
        email: String(dados.email).toLowerCase(),
        nome: String(dados.name || '').slice(0, 80)
    };
}

module.exports = { GOOGLE_CLIENT_ID: CLIENT_ID, conferirTokenGoogle };
