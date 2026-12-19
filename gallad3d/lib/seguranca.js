// ══════════════════════════════════════════════════════════════
// SEGURANÇA — sessão, CSRF, verificação em duas etapas, cabeçalhos
// ══════════════════════════════════════════════════════════════

const crypto = require('crypto');

// ─── Cabeçalhos de segurança (também configurados no vercel.json) ───
const CSP = [
    "default-src 'self'",
    "script-src 'self' https://accounts.google.com/gsi/client",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com/gsi/style",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    "connect-src 'self' https://viacep.com.br https://accounts.google.com/gsi/",
    "media-src 'self' blob:",
    "frame-src https://accounts.google.com/gsi/",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "manifest-src 'self'"
].join('; ');

const CABECALHOS = {
    'Content-Security-Policy': CSP,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()',
    'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    'Strict-Transport-Security': 'max-age=63072000; includeSubDomains'
};

function aplicarCabecalhos(req, res, next) {
    for (const [k, v] of Object.entries(CABECALHOS)) res.setHeader(k, v);
    next();
}

// ─── IP do visitante (na Vercel, x-real-ip é definido pela própria plataforma) ───
function ipDe(req) {
    return String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'desconhecido')
        .split(',')[0].trim().slice(0, 64);
}

const ehHttps = (req) => req.secure || String(req.headers['x-forwarded-proto'] || '').startsWith('https') || Boolean(process.env.VERCEL);

// ─── Cookies ───
function lerCookies(req) {
    const out = {};
    String(req.headers.cookie || '').split(';').forEach(par => {
        const i = par.indexOf('=');
        if (i > 0) out[par.slice(0, i).trim()] = decodeURIComponent(par.slice(i + 1).trim());
    });
    return out;
}
const nomeCookie = (req) => ehHttps(req) ? '__Host-gallad_s' : 'gallad_s';

function definirSessao(req, res, valor, maxAgeSeg) {
    const partes = [`${nomeCookie(req)}=${encodeURIComponent(valor)}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAgeSeg}`];
    if (ehHttps(req)) partes.push('Secure');
    res.setHeader('Set-Cookie', partes.join('; '));
}
function apagarSessao(req, res) { definirSessao(req, res, '', 0); }
function lerSessao(req) {
    const c = lerCookies(req);
    return c['__Host-gallad_s'] || c['gallad_s'] || '';
}

// ─── Assinatura (HMAC) ───
function criarAssinador(segredo) {
    return {
        assinar(dados) {
            const corpo = Buffer.from(JSON.stringify(dados)).toString('base64url');
            return `${corpo}.${crypto.createHmac('sha256', segredo).update(corpo).digest('base64url')}`;
        },
        verificar(token) {
            if (!token || typeof token !== 'string' || token.length > 600 || !token.includes('.')) return null;
            const [corpo, sig] = token.split('.');
            const esperado = crypto.createHmac('sha256', segredo).update(corpo).digest('base64url');
            const a = Buffer.from(sig || ''), b = Buffer.from(esperado);
            if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
            try {
                const d = JSON.parse(Buffer.from(corpo, 'base64url').toString());
                return d && d.exp > Date.now() ? d : null;
            } catch { return null; }
        }
    };
}

// ─── Senhas: scrypt com sal aleatório (padrão recomendado; nunca guardamos a senha) ───
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
function hashSenha(senha) {
    return new Promise((ok, falha) => {
        const sal = crypto.randomBytes(16);
        crypto.scrypt(String(senha).normalize('NFKC'), sal, 64, SCRYPT, (e, chave) => e ? falha(e) : ok(`scrypt$${SCRYPT.N}$${sal.toString('base64')}$${chave.toString('base64')}`));
    });
}
function conferirSenha(senha, guardado) {
    return new Promise((ok) => {
        const partes = String(guardado || '').split('$');
        // Mesmo sem conta, faz o cálculo (evita descobrir e-mails pelo tempo de resposta)
        const sal = partes.length === 4 ? Buffer.from(partes[2], 'base64') : crypto.randomBytes(16);
        const alvo = partes.length === 4 ? Buffer.from(partes[3], 'base64') : crypto.randomBytes(64);
        crypto.scrypt(String(senha || '').normalize('NFKC'), sal, 64, { ...SCRYPT, N: Number(partes[1]) || SCRYPT.N }, (e, chave) => {
            ok(!e && partes.length === 4 && chave.length === alvo.length && crypto.timingSafeEqual(chave, alvo));
        });
    });
}

const SENHAS_COMUNS = new Set(['12345678', '123456789', '1234567890', 'senha123', 'senha1234', 'password', 'password1', 'qwerty123', '11111111', '00000000', '12341234', 'abcd1234', 'gallad3d', 'gallad123', 'iloveyou', 'brasil123', 'admin123', 'mudar123', 'senhasenha', 'abc12345', '87654321', '123mudar']);
function problemaSenha(senha, { email = '', nome = '' } = {}) {
    const s = String(senha || '');
    if (s.length < 8) return 'A senha precisa ter pelo menos 8 caracteres';
    if (s.length > 128) return 'Senha longa demais';
    if (SENHAS_COMUNS.has(s.toLowerCase())) return 'Essa senha é muito comum. Escolha outra';
    if (/^(.)\1+$/.test(s)) return 'Senha fraca demais';
    if (!/[A-Za-z]/.test(s) || !/[0-9]/.test(s)) return 'Use letras e números na senha';
    const usuario = String(email).split('@')[0].toLowerCase();
    if (usuario.length >= 4 && s.toLowerCase().includes(usuario)) return 'A senha não pode conter seu e-mail';
    const primeiro = String(nome).split(' ')[0].toLowerCase();
    if (primeiro.length >= 4 && s.toLowerCase().includes(primeiro)) return 'A senha não pode conter seu nome';
    return null;
}

const novoToken = () => crypto.randomBytes(32).toString('base64url');
const hashToken = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');

function compararSenha(digitada, correta) {
    const a = crypto.createHash('sha256').update(String(digitada)).digest();
    const b = crypto.createHash('sha256').update(String(correta)).digest();
    return crypto.timingSafeEqual(a, b);
}

// ─── Proteção CSRF: pedidos do painel precisam vir do próprio site ───
function mesmaOrigem(req) {
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
    const origem = req.headers.origin || req.headers.referer || '';
    if (!origem) return false;
    try { return new URL(origem).host.toLowerCase() === host; } catch { return false; }
}

// ─── Verificação em duas etapas (TOTP — Google Authenticator, Authy etc.) ───
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32(buf) {
    let bits = 0, valor = 0, out = '';
    for (const b of buf) {
        valor = (valor << 8) | b; bits += 8;
        while (bits >= 5) { out += B32[(valor >>> (bits - 5)) & 31]; bits -= 5; }
    }
    if (bits > 0) out += B32[(valor << (5 - bits)) & 31];
    return out;
}
function deBase32(txt) {
    const limpo = String(txt).toUpperCase().replace(/[^A-Z2-7]/g, '');
    let bits = 0, valor = 0;
    const out = [];
    for (const ch of limpo) {
        valor = (valor << 5) | B32.indexOf(ch); bits += 5;
        if (bits >= 8) { out.push((valor >>> (bits - 8)) & 255); bits -= 8; }
    }
    return Buffer.from(out);
}
function codigoTotp(segredoB32, contador) {
    const buf = Buffer.alloc(8);
    buf.writeBigUInt64BE(BigInt(contador));
    const h = crypto.createHmac('sha1', deBase32(segredoB32)).update(buf).digest();
    const o = h[h.length - 1] & 15;
    const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
    return String(n % 1e6).padStart(6, '0');
}
// Devolve o contador usado (para impedir reuso do mesmo código) ou null
function conferirTotp(segredoB32, codigo, ultimoUsado = 0) {
    const c = String(codigo || '').replace(/\D/g, '');
    if (c.length !== 6 || !segredoB32) return null;
    const agora = Math.floor(Date.now() / 30000);
    for (const d of [0, -1, 1]) {
        const cont = agora + d;
        if (cont <= ultimoUsado) continue;
        const esperado = codigoTotp(segredoB32, cont);
        if (crypto.timingSafeEqual(Buffer.from(esperado), Buffer.from(c))) return cont;
    }
    return null;
}
const novoSegredoTotp = () => base32(crypto.randomBytes(20));

// ─── Imagens: confere os bytes de verdade, não só o que o arquivo diz ser ───
function imagemReal(dataUrl, limiteBytes) {
    if (typeof dataUrl !== 'string' || dataUrl.length > limiteBytes * 1.4) return null;
    const m = dataUrl.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
    if (!m) return null;
    const bytes = Buffer.from(m[2], 'base64');
    if (bytes.length < 32 || bytes.length > limiteBytes) return null;
    const ehJpeg = bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF;
    const ehPng = bytes.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]));
    const ehWebp = bytes.slice(0, 4).toString('ascii') === 'RIFF' && bytes.slice(8, 12).toString('ascii') === 'WEBP';
    const tipo = ehJpeg ? 'jpeg' : ehPng ? 'png' : ehWebp ? 'webp' : null;
    if (!tipo) return null;
    return `data:image/${tipo};base64,${m[2]}`;
}

module.exports = {
    CABECALHOS, aplicarCabecalhos, ipDe, definirSessao, apagarSessao, lerSessao, criarAssinador,
    compararSenha, mesmaOrigem, conferirTotp, novoSegredoTotp, imagemReal,
    hashSenha, conferirSenha, problemaSenha, novoToken, hashToken
};
