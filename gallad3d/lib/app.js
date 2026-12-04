// ══════════════════════════════════════════════════════════════
// API — GALLAD 3D
//
// Público:  GET /api/site · GET /api/imagens/:id[/m] · POST /api/orcamentos
//           GET /p/:id (link com prévia) · /sitemap.xml · /robots.txt
// Painel:   /api/admin/...  (sessão em cookie HttpOnly + proteção CSRF
//           + limite de tentativas + verificação em duas etapas opcional)
// ══════════════════════════════════════════════════════════════

const express = require('express');
const crypto = require('crypto');
const { motor, erroConfiguracao } = require('./storage');
const S = require('./seguranca');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(S.aplicarCabecalhos);
app.use(express.json({ limit: '3mb', strict: true }));

const ADMIN_SENHA = (process.env.ADMIN_SENHA || '').trim();
const SENHA_MINIMA = 10;
const SEGREDO = process.env.ADMIN_SEGREDO || crypto.createHash('sha256').update('gallad3d|sessao|' + ADMIN_SENHA).digest('hex');
const assinador = S.criarAssinador(SEGREDO);
const DESATIVAR_2FA = process.env.GALLAD_DESATIVAR_2FA === '1'; // emergência: perdeu o celular
const SESSAO_DIAS = 7;
const MAX_IMG = 1100 * 1024;      // foto da peça (bytes reais)
const MAX_MINI = 220 * 1024;      // miniatura
const MAX_IMG_CLIENTE = 900 * 1024;
const COLECOES = ['pecas', 'cores', 'categorias', 'depoimentos', 'faq'];
const DISPONIBILIDADE = ['', 'pronta', 'encomenda'];

// ──────────────────────────────────────
// Utilitários
// ──────────────────────────────────────

const assinc = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const novoId = () => crypto.randomBytes(9).toString('base64url');
const agora = () => new Date().toISOString();
const erro = (status, msg, extra = {}) => Object.assign(new Error(msg), { status, extra });
const idValido = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{6,40}$/.test(v);

function txt(v, max = 200) {
    if (v === undefined || v === null) return '';
    // remove caracteres de controle (menos quebra de linha e tab)
    return String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}
function num(v, { min = 0, max = 1e7 } = {}) {
    if (v === undefined || v === null || v === '') return null;
    const n = Number(String(v).replace(',', '.'));
    if (!Number.isFinite(n) || n < min || n > max) return undefined;
    return Math.round(n * 100) / 100;
}
const hexValido = (v) => { const s = txt(v, 9); return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : null; };
const soDigitos = (v, max = 15) => txt(v, 40).replace(/\D/g, '').slice(0, max);
const listaIds = (v, max = 30) => Array.isArray(v) ? [...new Set(v.filter(idValido))].slice(0, max) : [];
function urlSegura(v) {
    const s = txt(v, 500);
    if (!s) return '';
    try { const u = new URL(s); return ['http:', 'https:'].includes(u.protocol) ? u.toString() : ''; } catch { return ''; }
}
function escHtml(v) {
    return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
const origemDe = (req) => `${req.headers['x-forwarded-proto'] === 'http' ? 'http' : (req.secure || process.env.VERCEL ? 'https' : 'http')}://${req.headers['x-forwarded-host'] || req.headers.host}`;

async function limitar(chave, max, janelaSeg, msg) {
    const n = await motor.contar(chave, janelaSeg);
    if (n > max) throw erro(429, msg || 'Muitas tentativas seguidas. Espere um pouco e tente de novo.');
}

// ──────────────────────────────────────
// Conteúdo inicial (só na primeira vez)
// ──────────────────────────────────────

const CONFIG_PADRAO = {
    nomeEmpresa: 'Gallad 3D',
    slogan: 'A nobreza de materializar ideias.',
    whatsapp: '5547996211147',
    instagram: 'gallad3d.oficial',
    email: '',
    cidade: 'Jaraguá do Sul — SC',
    heroTitulo: 'Transformamos ideias em peças reais.',
    heroTexto: 'Impressão 3D com acabamento de verdade: peças prontas, presentes personalizados, decoração, projetos sob medida e protótipos.',
    sobreTitulo: 'Por trás dessa marca, existem pessoas e um sonho.',
    sobreTexto: 'Toda grande ideia começa com a imaginação — e algumas podem ganhar forma com a impressão 3D.\n\nSomos a Gallad 3D, de Jaraguá do Sul (SC). Transformamos ideias em produtos, soluções e possibilidades: produtos criativos e funcionais, peças personalizadas para presentear ou surpreender, e projetos sob medida e protótipos.\n\nAcreditamos que a impressão 3D vai muito além de fabricar objetos: ela abre espaço para criar, personalizar e encontrar novas soluções.',
    mensagemWhatsapp: 'Olá, Gallad 3D! Vim pelo site e gostaria de fazer um orçamento.',
    passos: [
        { titulo: 'Conte sua ideia', texto: 'Escolha uma peça do portfólio ou mande sua ideia, foto de referência ou arquivo 3D.' },
        { titulo: 'Orçamento', texto: 'Conversamos pelo WhatsApp sobre tamanho, cores, quantidade e prazo.' },
        { titulo: 'Impressão', texto: 'Sua peça é impressa camada por camada e recebe acabamento com cuidado.' },
        { titulo: 'Entrega', texto: 'Embalamos com carinho e combinamos a retirada ou o envio.' }
    ],
    privacidadeContato: '',
    logoId: null,
    semeado: false
};

const CATEGORIAS_INICIAIS = ['Decoração', 'Presentes personalizados', 'Geek e games', 'Utilidades', 'Natal', 'Projetos e protótipos'];
const CORES_INICIAIS = [
    ['Branco', '#f4f4f2'], ['Preto', '#1b1b1d'], ['Cinza', '#8a8d93'], ['Vermelho', '#d42a2a'],
    ['Rosa pink', '#e3337f'], ['Rosa bebê', '#f4b6c8'], ['Lilás', '#b79ae0'], ['Roxo', '#6b3fa0'],
    ['Azul', '#2563c9'], ['Azul bebê', '#9cc9ef'], ['Verde', '#2f9e55'], ['Amarelo', '#f2c81f'],
    ['Laranja', '#f07a1a'], ['Dourado seda', '#d4a646'], ['Prata seda', '#c8ccd2'], ['Madeira', '#a8794b']
];
const FAQ_INICIAL = [
    ['Como faço um pedido?', 'Escolha uma peça aqui no site e toque em “Pedir pelo WhatsApp”, ou envie sua ideia pelo formulário de orçamento. A conversa continua pelo WhatsApp.'],
    ['Vocês fazem peças personalizadas?', 'Sim! Nomes, cores, tamanhos e projetos totalmente novos. Conte sua ideia que a gente avalia com você.'],
    ['Posso enviar meu próprio arquivo 3D?', 'Pode sim. Arquivos STL, 3MF ou OBJ — envie pelo WhatsApp depois de pedir o orçamento.'],
    ['Qual o prazo de produção?', 'Depende do tamanho, da quantidade e do acabamento. O prazo é combinado no orçamento, antes de começar.'],
    ['Como recebo minha peça?', 'Retirada em Jaraguá do Sul ou envio — combinamos a melhor opção pelo WhatsApp.']
];
const PECAS_EXEMPLO = [
    { nome: 'Boneco de neve tricô', cat: 'Natal', desc: 'Bonequinho de neve com textura de tricô, gorro e cachecol. Um charme para a decoração de Natal.', mat: 'PLA', dim: '8,6 cm de altura', preco: 36, cores: ['Rosa bebê', 'Branco', 'Preto', 'Laranja'], dest: true },
    { nome: 'Gnomos Pequenos Encantos', cat: 'Natal', desc: 'Gnomos natalinos em cores vibrantes, perfeitos para enfeitar a casa ou presentear.', mat: 'PLA seda', dim: '12 cm de altura', preco: 20, cores: ['Rosa pink', 'Laranja', 'Amarelo', 'Roxo'], dest: true },
    { nome: 'Caneca Monster', cat: 'Geek e games', desc: 'Caneca inspirada no clássico energético, com as garras em relevo. Várias cores.', mat: 'PETG', dim: '', preco: null, cores: ['Rosa pink', 'Lilás', 'Preto', 'Vermelho'], dest: true },
    { nome: 'Chaveiro com nome', cat: 'Presentes personalizados', desc: 'Chaveiro personalizado com o nome que você quiser, em duas cores.', mat: 'PLA', dim: '', preco: null, cores: ['Branco', 'Rosa bebê', 'Vermelho'], pers: true, dest: true },
    { nome: 'Suporte para cartas de baralho', cat: 'Utilidades', desc: 'Suporte para segurar as cartas durante o jogo. Suas cartas, seu estilo.', mat: 'PLA', dim: '', preco: null, cores: ['Preto'] },
    { nome: 'Porta-cápsulas', cat: 'Utilidades', desc: 'Porta-cápsulas em formato de remédio — divertido e funcional.', mat: 'PLA', dim: '', preco: null, cores: ['Vermelho', 'Azul', 'Branco'] },
    { nome: 'Presépio luminoso', cat: 'Natal', desc: 'Sagrada família com anjo, iluminada por dentro. O verdadeiro significado do Natal em cada detalhe.', mat: 'PLA', dim: '', preco: null, cores: ['Branco'], dest: true },
    { nome: 'Microfone personalizado', cat: 'Presentes personalizados', desc: 'Microfone decorativo com logo ou iniciais personalizadas.', mat: 'PLA seda', dim: '', preco: null, cores: ['Dourado seda', 'Vermelho'], pers: true },
    { nome: 'Laço decorativo', cat: 'Decoração', desc: 'Laço com brilho acetinado, ideal para decoração e presentes.', mat: 'PLA seda', dim: '', preco: null, cores: ['Rosa pink'] },
    { nome: 'Peças técnicas e protótipos', cat: 'Projetos e protótipos', desc: 'Peças funcionais, reposições e protótipos sob medida a partir da sua ideia ou do seu arquivo.', mat: 'PLA / PETG', dim: 'Sob medida', preco: null, cores: [], pers: true, disp: 'encomenda' }
];

async function garantirConteudoInicial() {
    let cfg = await motor.obterConfig();
    if (cfg && cfg.semeado) return { ...CONFIG_PADRAO, ...cfg };
    cfg = { ...CONFIG_PADRAO, ...(cfg || {}), semeado: true };
    const t = agora();
    const cats = CATEGORIAS_INICIAIS.map((nome, i) => ({ id: novoId(), nome, ordem: i }));
    const cores = CORES_INICIAIS.map(([nome, hex], i) => ({ id: novoId(), nome, hex, disponivel: true, ordem: i }));
    const faq = FAQ_INICIAL.map(([pergunta, resposta], i) => ({ id: novoId(), pergunta, resposta, ordem: i }));
    const catId = (n) => (cats.find(c => c.nome === n) || {}).id || null;
    const corIds = (ns) => ns.map(n => (cores.find(c => c.nome === n) || {}).id).filter(Boolean);
    const pecas = PECAS_EXEMPLO.map((p, i) => ({
        id: novoId(), nome: p.nome, descricao: p.desc, categoriaId: catId(p.cat), material: p.mat, dimensoes: p.dim,
        preco: p.preco, precoAPartir: false, cores: corIds(p.cores), fotos: [], destaque: Boolean(p.dest),
        personalizavel: Boolean(p.pers), disponibilidade: p.disp || '', prazo: '', publicada: true, exemplo: true, ordem: i, criadoEm: t, atualizadoEm: t
    }));
    await motor.salvarVarios('categorias', cats);
    await motor.salvarVarios('cores', cores);
    await motor.salvarVarios('faq', faq);
    await motor.salvarVarios('pecas', pecas);
    await motor.salvarConfig(cfg);
    return cfg;
}

const porOrdem = (a, b) => (a.ordem ?? 999) - (b.ordem ?? 999) || String(a.criadoEm || '').localeCompare(String(b.criadoEm || ''));

// ──────────────────────────────────────
// Validação de cada coleção
// ──────────────────────────────────────

const VALIDAR = {
    pecas(c, antigo = {}) {
        const nome = txt(c.nome, 120);
        if (!nome) throw erro(400, 'Dê um nome para a peça');
        const preco = num(c.preco, { max: 1e6 });
        if (preco === undefined) throw erro(400, 'Preço inválido');
        const disp = DISPONIBILIDADE.includes(c.disponibilidade) ? c.disponibilidade : '';
        return {
            ...antigo,
            nome,
            descricao: txt(c.descricao, 3000),
            categoriaId: idValido(c.categoriaId) ? c.categoriaId : null,
            material: txt(c.material, 80),
            dimensoes: txt(c.dimensoes, 120),
            preco,
            precoAPartir: Boolean(c.precoAPartir),
            disponibilidade: disp,
            prazo: txt(c.prazo, 80),
            cores: listaIds(c.cores, 80),
            fotos: listaIds(c.fotos, 12),
            destaque: Boolean(c.destaque),
            personalizavel: Boolean(c.personalizavel),
            publicada: c.publicada === undefined ? true : Boolean(c.publicada),
            exemplo: c.manterExemplo ? Boolean(antigo.exemplo) : false
        };
    },
    cores(c, antigo = {}) {
        const nome = txt(c.nome, 60);
        if (!nome) throw erro(400, 'Dê um nome para a cor');
        const hex = hexValido(c.hex);
        if (!hex) throw erro(400, 'Escolha a cor');
        return { ...antigo, nome, hex, hex2: c.hex2 ? hexValido(c.hex2) : null, acabamento: txt(c.acabamento, 40), disponivel: c.disponivel === undefined ? true : Boolean(c.disponivel) };
    },
    categorias(c, antigo = {}) {
        const nome = txt(c.nome, 60);
        if (!nome) throw erro(400, 'Dê um nome para a categoria');
        return { ...antigo, nome };
    },
    depoimentos(c, antigo = {}) {
        const nome = txt(c.nome, 80), texto = txt(c.texto, 1200);
        if (!nome || !texto) throw erro(400, 'Preencha o nome e o depoimento');
        return { ...antigo, nome, texto, detalhe: txt(c.detalhe, 80), fotoId: idValido(c.fotoId) ? c.fotoId : null };
    },
    faq(c, antigo = {}) {
        const pergunta = txt(c.pergunta, 200), resposta = txt(c.resposta, 2000);
        if (!pergunta || !resposta) throw erro(400, 'Preencha a pergunta e a resposta');
        return { ...antigo, pergunta, resposta };
    }
};

// ──────────────────────────────────────
// Sessão do painel
// ──────────────────────────────────────

const SEG_PADRAO = { versao: 1, totpAtivo: false, totpSegredo: null, totpPendente: null, totpUltimo: 0, acessos: [] };
async function lerSeg() { return { ...SEG_PADRAO, ...(await motor.obterJSON('seg') || {}) }; }
const salvarSeg = (s) => motor.salvarJSON('seg', s);

async function registrarAcesso(req, seg, resultado) {
    seg.acessos = [{ quando: agora(), ip: S.ipDe(req), resultado, aparelho: txt(req.headers['user-agent'], 140) }, ...(seg.acessos || [])].slice(0, 25);
    await salvarSeg(seg);
}

async function sessaoValida(req) {
    if (!ADMIN_SENHA || ADMIN_SENHA.length < SENHA_MINIMA) return null;
    const dados = assinador.verificar(S.lerSessao(req));
    if (!dados) return null;
    const seg = await lerSeg();
    return dados.v === seg.versao ? { dados, seg } : null;
}

function senhaConfigurada() {
    if (!ADMIN_SENHA) throw erro(503, 'Senha do painel não configurada. Na Vercel, crie a variável ADMIN_SENHA e reimplante.');
    if (ADMIN_SENHA.length < SENHA_MINIMA) throw erro(503, `A senha do painel (ADMIN_SENHA) é curta demais. Use pelo menos ${SENHA_MINIMA} caracteres e reimplante.`);
}

const exigirAdmin = assinc(async (req, res, next) => {
    senhaConfigurada();
    // CSRF: o painel só aceita pedidos que vêm do próprio site, com o cabeçalho do painel
    if (req.get('x-gallad') !== 'painel') throw erro(403, 'Pedido recusado');
    if (req.method !== 'GET' && !S.mesmaOrigem(req)) throw erro(403, 'Pedido recusado (origem inválida)');
    const s = await sessaoValida(req);
    if (!s) throw erro(401, 'Sessão expirada. Entre de novo.', { login: true });
    req.seg = s.seg;
    res.set('Cache-Control', 'no-store');
    next();
});

// ──────────────────────────────────────
// Banco obrigatório para /api
// ──────────────────────────────────────

app.use(['/api', '/p', '/sitemap.xml'], (req, res, next) => {
    if (!motor) return res.status(503).json({ erro: erroConfiguracao, configuracao: true });
    next();
});

// ──────────────────────────────────────
// PÚBLICO
// ──────────────────────────────────────

app.get('/api/site', assinc(async (req, res) => {
    const cfg = await garantirConteudoInicial();
    const d = await motor.listarVarias(COLECOES);
    const { semeado, ...config } = cfg;
    res.set('Cache-Control', 'public, max-age=0, s-maxage=10, stale-while-revalidate=60');
    res.json({
        config,
        categorias: d.categorias.sort(porOrdem),
        cores: d.cores.sort(porOrdem),
        pecas: d.pecas.filter(p => p.publicada !== false).sort(porOrdem).map(({ exemplo, ...p }) => p),
        depoimentos: d.depoimentos.sort(porOrdem),
        faq: d.faq.sort(porOrdem)
    });
}));

async function enviarImagem(req, res, id) {
    const dataUrl = await motor.obterImagem(id);
    const m = dataUrl && dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
    if (!m) return null;
    res.set('Content-Type', m[1]);
    res.set('Content-Disposition', 'inline');
    res.set('Content-Security-Policy', "default-src 'none'; sandbox");
    res.set('Cross-Origin-Resource-Policy', 'same-site');
    res.send(Buffer.from(m[2], 'base64'));
    return true;
}

app.get(['/api/imagens/:id', '/api/imagens/:id/m'], assinc(async (req, res) => {
    const id = req.params.id;
    if (!idValido(id)) return res.status(404).json({ erro: 'Imagem não encontrada' });
    const miniatura = req.path.endsWith('/m');
    // Fotos enviadas por clientes no orçamento são privadas (só no painel)
    if (id.startsWith('o')) {
        if (!(await sessaoValida(req))) return res.status(404).json({ erro: 'Imagem não encontrada' });
        res.set('Cache-Control', 'private, no-store');
    } else {
        res.set('Cache-Control', 'public, max-age=31536000, immutable');
    }
    if (miniatura && await enviarImagem(req, res, id + '_m')) return;
    if (await enviarImagem(req, res, id)) return;
    res.status(404).json({ erro: 'Imagem não encontrada' });
}));

app.post('/api/orcamentos', assinc(async (req, res) => {
    const c = req.body || {};
    // Armadilhas anti-robô: campo invisível preenchido ou envio rápido demais
    if (c.site || !(Number(c.tempo) >= 2500)) return res.status(201).json({ ok: true });

    const ip = S.ipDe(req);
    await limitar('orc:ip:' + ip, 5, 3600, 'Você já enviou vários pedidos agora. Tente de novo mais tarde ou chame no WhatsApp.');
    await limitar('orc:global', 150, 86400, 'Estamos recebendo muitos pedidos hoje. Por favor, chame no WhatsApp.');

    const nome = txt(c.nome, 80);
    const whatsapp = soDigitos(c.whatsapp);
    const descricao = txt(c.descricao, 3000);
    if (!nome) throw erro(400, 'Informe seu nome');
    if (whatsapp.length < 10 || whatsapp.length > 13) throw erro(400, 'Informe um WhatsApp com DDD');
    if (!descricao) throw erro(400, 'Conte um pouco sobre o que você precisa');
    if (c.consentimento !== true) throw erro(400, 'Confirme que leu a política de privacidade');
    const email = txt(c.email, 120);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw erro(400, 'E-mail inválido');

    let imagemId = null;
    if (c.imagem) {
        const img = S.imagemReal(c.imagem, MAX_IMG_CLIENTE);
        if (!img) throw erro(400, 'A imagem de referência não é válida ou é grande demais');
        await limitar('orc:img:global', 60, 86400, 'Não foi possível receber imagens agora. Envie a foto pelo WhatsApp.');
        imagemId = 'o' + novoId();
        await motor.salvarImagem(imagemId, img);
    }

    const orc = {
        id: novoId(), nome, whatsapp, email,
        pecaId: idValido(c.pecaId) ? c.pecaId : null,
        pecaNome: txt(c.pecaNome, 120),
        cor: txt(c.cor, 60),
        quantidade: txt(c.quantidade, 30),
        descricao,
        link: urlSegura(c.link),
        imagemId,
        status: 'novo',
        consentimentoEm: agora(),
        criadoEm: agora()
    };
    await motor.salvar('orcamentos', orc);
    res.status(201).json({ ok: true });
}));

// Link de compartilhamento com prévia (WhatsApp, Instagram, Facebook)
app.get('/p/:id', assinc(async (req, res) => {
    const id = req.params.id;
    const p = idValido(id) ? await motor.obter('pecas', id) : null;
    const cfg = await garantirConteudoInicial();
    const base = origemDe(req);
    if (!p || p.publicada === false) return res.redirect(302, '/#pecas');
    const destino = `/#peca/${encodeURIComponent(p.id)}`;
    const imagem = p.fotos && p.fotos[0] ? `${base}/api/imagens/${p.fotos[0]}` : `${base}/icons/icon-512.png`;
    const preco = p.preco != null ? ` · ${p.precoAPartir ? 'a partir de ' : ''}R$ ${p.preco.toFixed(2).replace('.', ',')}` : '';
    const desc = (p.descricao || cfg.slogan || '').slice(0, 180);
    res.set('Cache-Control', 'public, max-age=0, s-maxage=60');
    res.type('html').send(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
<title>${escHtml(p.nome)} — ${escHtml(cfg.nomeEmpresa)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="${escHtml(desc)}">
<meta property="og:type" content="product">
<meta property="og:site_name" content="${escHtml(cfg.nomeEmpresa)}">
<meta property="og:title" content="${escHtml(p.nome + preco)}">
<meta property="og:description" content="${escHtml(desc)}">
<meta property="og:image" content="${escHtml(imagem)}">
<meta property="og:url" content="${escHtml(base + '/p/' + p.id)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="${escHtml(base + destino)}">
<meta http-equiv="refresh" content="0; url=${escHtml(destino)}">
</head><body style="background:#08080a;color:#eee;font-family:sans-serif;padding:40px;text-align:center">
<p><a href="${escHtml(destino)}" style="color:#f6dc96">Ver ${escHtml(p.nome)}</a></p></body></html>`);
}));

app.get('/sitemap.xml', assinc(async (req, res) => {
    const base = origemDe(req);
    const pecas = (await motor.listar('pecas')).filter(p => p.publicada !== false);
    const urls = [`${base}/`, `${base}/privacidade`, ...pecas.map(p => `${base}/p/${p.id}`)];
    res.set('Cache-Control', 'public, max-age=0, s-maxage=3600');
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${escHtml(u)}</loc></url>`).join('\n')}\n</urlset>`);
}));

app.get('/robots.txt', (req, res) => {
    res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: ${origemDe(req)}/sitemap.xml\n`);
});

// ──────────────────────────────────────
// LOGIN DO PAINEL
// ──────────────────────────────────────

app.post('/api/admin/login', assinc(async (req, res) => {
    senhaConfigurada();
    if (req.get('x-gallad') !== 'painel' || !S.mesmaOrigem(req)) throw erro(403, 'Pedido recusado');
    const ip = S.ipDe(req);
    await limitar('login:ip:' + ip, 6, 900, 'Muitas tentativas. Por segurança, espere 15 minutos.');
    await limitar('login:global', 40, 3600, 'Muitas tentativas de acesso na última hora. O painel foi travado temporariamente por segurança.');

    const { senha, codigo } = req.body || {};
    const seg = await lerSeg();
    if (!S.compararSenha(senha || '', ADMIN_SENHA)) {
        await registrarAcesso(req, seg, 'senha errada');
        await new Promise(r => setTimeout(r, 600 + Math.random() * 400));
        throw erro(401, 'Senha incorreta');
    }
    if (seg.totpAtivo && !DESATIVAR_2FA) {
        if (!codigo) throw erro(401, 'Digite o código do aplicativo autenticador', { precisa2fa: true });
        const usado = S.conferirTotp(seg.totpSegredo, codigo, seg.totpUltimo);
        if (!usado) {
            await registrarAcesso(req, seg, 'código 2FA errado');
            throw erro(401, 'Código incorreto ou expirado', { precisa2fa: true });
        }
        seg.totpUltimo = usado;
    }
    await registrarAcesso(req, seg, 'entrou');
    const exp = Date.now() + SESSAO_DIAS * 86400000;
    S.definirSessao(req, res, assinador.assinar({ v: seg.versao, exp, n: crypto.randomBytes(8).toString('base64url') }), SESSAO_DIAS * 86400);
    res.json({ ok: true });
}));

app.post('/api/admin/sair', (req, res) => { S.apagarSessao(req, res); res.json({ ok: true }); });

app.use('/api/admin', exigirAdmin);

app.get('/api/admin/sessao', (req, res) => res.json({ ok: true }));

app.post('/api/admin/sair-todos', assinc(async (req, res) => {
    req.seg.versao = (req.seg.versao || 1) + 1;
    await salvarSeg(req.seg);
    S.apagarSessao(req, res);
    res.json({ ok: true });
}));

app.get('/api/admin/seguranca', (req, res) => {
    res.json({ totpAtivo: Boolean(req.seg.totpAtivo) && !DESATIVAR_2FA, totpDesativadoPorVariavel: DESATIVAR_2FA, acessos: req.seg.acessos || [] });
});

app.post('/api/admin/2fa/iniciar', assinc(async (req, res) => {
    const segredo = S.novoSegredoTotp();
    req.seg.totpPendente = segredo;
    await salvarSeg(req.seg);
    const cfg = await garantirConteudoInicial();
    const rotulo = encodeURIComponent(`${cfg.nomeEmpresa || 'Gallad 3D'}:painel`);
    res.json({ segredo, uri: `otpauth://totp/${rotulo}?secret=${segredo}&issuer=${encodeURIComponent(cfg.nomeEmpresa || 'Gallad 3D')}&digits=6&period=30` });
}));

app.post('/api/admin/2fa/ativar', assinc(async (req, res) => {
    await limitar('2fa:' + S.ipDe(req), 10, 900);
    const usado = S.conferirTotp(req.seg.totpPendente, (req.body || {}).codigo);
    if (!usado) throw erro(400, 'Código incorreto. Confira o horário do celular e tente de novo.');
    Object.assign(req.seg, { totpAtivo: true, totpSegredo: req.seg.totpPendente, totpPendente: null, totpUltimo: usado });
    await salvarSeg(req.seg);
    res.json({ ok: true, mensagem: 'Verificação em duas etapas ativada' });
}));

app.post('/api/admin/2fa/desativar', assinc(async (req, res) => {
    await limitar('2fa:' + S.ipDe(req), 10, 900);
    const { senha, codigo } = req.body || {};
    if (!S.compararSenha(senha || '', ADMIN_SENHA)) throw erro(400, 'Senha incorreta');
    if (req.seg.totpAtivo && !DESATIVAR_2FA && !S.conferirTotp(req.seg.totpSegredo, codigo, 0)) throw erro(400, 'Código incorreto');
    Object.assign(req.seg, { totpAtivo: false, totpSegredo: null, totpPendente: null, totpUltimo: 0 });
    await salvarSeg(req.seg);
    res.json({ ok: true, mensagem: 'Verificação em duas etapas desativada' });
}));

// ──────────────────────────────────────
// PAINEL — conteúdo
// ──────────────────────────────────────

app.get('/api/admin/tudo', assinc(async (req, res) => {
    const cfg = await garantirConteudoInicial();
    const d = await motor.listarVarias([...COLECOES, 'orcamentos']);
    for (const c of COLECOES) d[c].sort(porOrdem);
    d.orcamentos.sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
    res.json({ config: cfg, ...d, armazenamento: motor.tipo });
}));

app.get('/api/admin/backup', assinc(async (req, res) => {
    const cfg = await garantirConteudoInicial();
    const d = await motor.listarVarias([...COLECOES, 'orcamentos']);
    res.set('Content-Disposition', `attachment; filename="gallad3d-backup-${new Date().toISOString().slice(0, 10)}.json"`);
    res.json({ app: 'gallad3d', exportadoEm: agora(), config: cfg, ...d });
}));

app.post('/api/admin/imagens', assinc(async (req, res) => {
    await limitar('upload:' + S.ipDe(req), 300, 3600, 'Muitos envios de foto em pouco tempo. Espere um pouco.');
    const { dataUrl, miniatura } = req.body || {};
    const img = S.imagemReal(dataUrl, MAX_IMG);
    if (!img) throw erro(400, 'Imagem inválida ou muito grande');
    const mini = miniatura ? S.imagemReal(miniatura, MAX_MINI) : null;
    const id = novoId();
    await motor.salvarImagem(id, img);
    if (mini) await motor.salvarImagem(id + '_m', mini);
    res.status(201).json({ id });
}));

app.delete('/api/admin/imagens/:id', assinc(async (req, res) => {
    if (idValido(req.params.id)) await motor.removerImagem(req.params.id);
    res.json({ ok: true });
}));

app.put('/api/admin/config', assinc(async (req, res) => {
    const atual = await garantirConteudoInicial();
    const c = req.body || {};
    const campos = { nomeEmpresa: 60, slogan: 120, instagram: 60, email: 120, cidade: 80, heroTitulo: 140, heroTexto: 400, sobreTitulo: 160, sobreTexto: 5000, mensagemWhatsapp: 300, privacidadeContato: 160 };
    const novo = { ...atual };
    for (const [k, max] of Object.entries(campos)) if (c[k] !== undefined) novo[k] = txt(c[k], max);
    if (c.instagram !== undefined) novo.instagram = novo.instagram.replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[^A-Za-z0-9._]/g, '').slice(0, 30);
    if (novo.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(novo.email)) throw erro(400, 'E-mail inválido');
    if (c.whatsapp !== undefined) {
        let w = soDigitos(c.whatsapp);
        if (w && w.length <= 11) w = '55' + w;
        if (w && (w.length < 12 || w.length > 13)) throw erro(400, 'WhatsApp inválido (use DDD + número)');
        novo.whatsapp = w;
    }
    if (Array.isArray(c.passos)) novo.passos = c.passos.slice(0, 6).map(p => ({ titulo: txt(p && p.titulo, 60), texto: txt(p && p.texto, 300) })).filter(p => p.titulo);
    if (c.logoId !== undefined) novo.logoId = idValido(c.logoId) ? c.logoId : null;
    await motor.salvarConfig(novo);
    res.json({ config: novo, mensagem: 'Configurações salvas' });
}));

app.put('/api/admin/ordem/:col', assinc(async (req, res) => {
    const col = req.params.col;
    if (!COLECOES.includes(col)) throw erro(404, 'Coleção inválida');
    const ids = listaIds((req.body || {}).ids, 2000);
    const itens = await motor.listar(col);
    const mapa = new Map(itens.map(i => [i.id, i]));
    const alterados = [];
    ids.forEach((id, i) => { const it = mapa.get(id); if (it && it.ordem !== i) { it.ordem = i; alterados.push(it); } });
    await motor.salvarVarios(col, alterados);
    res.json({ ok: true });
}));

app.post('/api/admin/:col', assinc(async (req, res) => {
    const col = req.params.col;
    if (!COLECOES.includes(col)) throw erro(404, 'Coleção inválida');
    const existentes = await motor.listar(col);
    if (existentes.length >= 2000) throw erro(400, 'Limite de itens atingido');
    const item = VALIDAR[col](req.body || {});
    item.id = novoId();
    item.ordem = col === 'pecas' ? Math.min(0, ...existentes.map(x => x.ordem ?? 0)) - 1 : existentes.length;
    item.criadoEm = item.atualizadoEm = agora();
    await motor.salvar(col, item);
    res.status(201).json({ item, mensagem: 'Salvo!' });
}));

app.put('/api/admin/:col/:id', assinc(async (req, res) => {
    const col = req.params.col;
    if (!COLECOES.includes(col) || !idValido(req.params.id)) throw erro(404, 'Item não encontrado');
    const antigo = await motor.obter(col, req.params.id);
    if (!antigo) throw erro(404, 'Item não encontrado');
    const item = VALIDAR[col](req.body || {}, antigo);
    item.id = antigo.id;
    item.atualizadoEm = agora();
    await motor.salvar(col, item);
    if (col === 'pecas') for (const f of (antigo.fotos || [])) if (!item.fotos.includes(f)) await motor.removerImagem(f);
    if (col === 'depoimentos' && antigo.fotoId && antigo.fotoId !== item.fotoId) await motor.removerImagem(antigo.fotoId);
    res.json({ item, mensagem: 'Salvo!' });
}));

app.delete('/api/admin/:col/:id', assinc(async (req, res) => {
    const col = req.params.col;
    if (![...COLECOES, 'orcamentos'].includes(col) || !idValido(req.params.id)) throw erro(404, 'Item não encontrado');
    const antigo = await motor.obter(col, req.params.id);
    if (!antigo) throw erro(404, 'Item não encontrado');
    await motor.remover(col, antigo.id);
    for (const f of [...(antigo.fotos || []), antigo.fotoId, antigo.imagemId].filter(Boolean)) await motor.removerImagem(f);
    if (col === 'cores' || col === 'categorias') {
        const pecas = await motor.listar('pecas');
        const mudadas = pecas.filter(p => col === 'cores' ? (p.cores || []).includes(antigo.id) : p.categoriaId === antigo.id)
            .map(p => col === 'cores' ? { ...p, cores: p.cores.filter(x => x !== antigo.id) } : { ...p, categoriaId: null });
        await motor.salvarVarios('pecas', mudadas);
    }
    res.json({ ok: true, mensagem: 'Excluído' });
}));

app.patch('/api/admin/orcamentos/:id', assinc(async (req, res) => {
    const o = idValido(req.params.id) && await motor.obter('orcamentos', req.params.id);
    if (!o) throw erro(404, 'Pedido não encontrado');
    const status = (req.body || {}).status;
    if (!['novo', 'em-conversa', 'fechado', 'arquivado'].includes(status)) throw erro(400, 'Status inválido');
    o.status = status;
    await motor.salvar('orcamentos', o);
    res.json({ item: o });
}));

// ──────────────────────────────────────
// Erros (sem vazar detalhes internos)
// ──────────────────────────────────────

app.use('/api', (req, res) => res.status(404).json({ erro: 'Rota não encontrada' }));

// eslint-disable-next-line no-unused-vars
app.use((e, req, res, next) => {
    if (e.type === 'entity.too.large') return res.status(413).json({ erro: 'Arquivo grande demais' });
    if (e.type === 'entity.parse.failed') return res.status(400).json({ erro: 'Dados inválidos' });
    if (e.status && e.status < 500) return res.status(e.status).json({ erro: e.message, ...(e.extra || {}) });
    if (e.status === 503) return res.status(503).json({ erro: e.message });
    console.error('Erro na API:', e && e.message);
    res.status(500).json({ erro: 'Algo deu errado no servidor. Tente de novo.' });
});

module.exports = app;
