// ══════════════════════════════════════════════════════════════
// API — GALLAD 3D
//
// Público:   GET /api/site · GET /api/imagens/:id[/m] · GET /api/modelos/:id/:n
//            GET /p/:id (link com prévia) · /sitemap.xml · /robots.txt
// Contas:    /api/conta/...   (cadastro, entrar, minha conta, pedidos, LGPD)
// Painel:    /api/admin/...   (somente usuários com papel "admin")
//
// Segurança: sessões guardadas no servidor (cookie HttpOnly + SameSite=Strict),
// senhas com scrypt, proteção CSRF, limite de tentativas no banco,
// verificação em duas etapas para administradores, validação de tudo que entra.
// ══════════════════════════════════════════════════════════════

const express = require('express');
const crypto = require('crypto');
const { motor, erroConfiguracao } = require('./storage');
const S = require('./seguranca');
const G = require('./google');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(S.aplicarCabecalhos);
app.use(express.json({ limit: '3mb', strict: true }));

const ADMIN_SENHA = (process.env.ADMIN_SENHA || '').trim();
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const ADMIN_ID = 'administrador';
// Contas da equipe: e-mails separados por vírgula. A conta precisa ter sido criada no site ANTES
// de o e-mail entrar nesta lista (assim ninguém consegue "pegar" o e-mail antes do dono).
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '').split(/[,;\s]+/).map(e => e.trim().toLowerCase()).filter(Boolean).slice(0, 10);
const SENHA_ADMIN_MINIMA = 10;
const DESATIVAR_2FA = process.env.GALLAD_DESATIVAR_2FA === '1';
const SESSAO_CLIENTE_DIAS = 30;
const SESSAO_ADMIN_DIAS = 7;
const MAX_IMG = 1100 * 1024, MAX_MINI = 220 * 1024, MAX_IMG_CLIENTE = 900 * 1024;
const MAX_PARTE_MODELO = 1200 * 1024, MAX_PARTES_MODELO = 10;
const COLECOES = ['pecas', 'filamentos', 'cores', 'categorias', 'depoimentos', 'faq'];
const DISPONIBILIDADE = ['', 'pronta', 'encomenda'];
const VISUAIS = ['fosco', 'seda', 'translucido'];
const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];

// ──────────────────────────────────────
// Utilitários
// ──────────────────────────────────────

const assinc = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
// Ids que começam com "o" são fotos privadas de clientes e "ex-" são as fotos de exemplo do site
const novoId = () => { let id; do { id = crypto.randomBytes(9).toString('base64url'); } while (/^(o|ex-)/i.test(id)); return id; };
const agora = () => new Date().toISOString();
const erro = (status, msg, extra = {}) => Object.assign(new Error(msg), { status, extra });
const idValido = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{6,40}$/.test(v);
const esperar = (ms) => new Promise(r => setTimeout(r, ms));

function txt(v, max = 200) {
    if (v === undefined || v === null) return '';
    return String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}
function num(v, { min = 0, max = 1e7 } = {}) {
    if (v === undefined || v === null || v === '') return null;
    const n = Number(String(v).replace(',', '.'));
    if (!Number.isFinite(n) || n < min || n > max) return undefined;
    return Math.round(n * 100) / 100;
}
const nota = (v) => { const n = Math.round(Number(v)); return n >= 1 && n <= 5 ? n : null; };
const hexValido = (v) => { const s = txt(v, 9); return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : null; };
const soDigitos = (v, max = 15) => txt(v, 40).replace(/\D/g, '').slice(0, max);
const listaIds = (v, max = 30) => Array.isArray(v) ? [...new Set(v.filter(idValido))].slice(0, max) : [];
const emailValido = (e) => /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/.test(e) && e.length <= 120;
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

// CSRF: pedidos que mudam algo precisam vir do próprio site, com o cabeçalho dos nossos scripts
function exigirMesmoSite(req) {
    if (req.get('x-gallad') !== 'site' && req.get('x-gallad') !== 'painel') throw erro(403, 'Pedido recusado');
    if (req.method !== 'GET' && !S.mesmaOrigem(req)) throw erro(403, 'Pedido recusado (origem inválida)');
}

// ──────────────────────────────────────
// Conteúdo inicial e migração de dados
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
        { titulo: 'Orçamento', texto: 'Conversamos pelo WhatsApp sobre tamanho, filamento, cores, quantidade e prazo.' },
        { titulo: 'Impressão', texto: 'Sua peça é impressa camada por camada e recebe acabamento com cuidado.' },
        { titulo: 'Entrega', texto: 'Embalamos com carinho e combinamos a retirada ou o envio.' }
    ],
    exigirLogin: false,
    loginParaPedir: true,
    loginParaWhats: true,
    mostrarCores: true,
    clienteEscolheCor: true,
    mostrarNotas: true,
    visivel: {},
    logoId: null,
    heroPecaId: null,
    semeado: false,
    versaoDados: 0
};

const FILAMENTOS_INICIAIS = [
    { chave: 'padrao', nome: 'Padrão (PLA)', visual: 'fosco', descricao: 'O filamento clássico: cores vivas, acabamento fosco e ótimo custo-benefício. Ideal para decoração e presentes.', durabilidade: 3, brilho: 2, transparencia: 1, resistencia: 2 },
    { chave: 'seda', nome: 'Seda / Metalizado', visual: 'seda', descricao: 'Brilho acetinado com efeito metalizado — dourado, prata, cobre. Dá um ar de luxo à peça.', durabilidade: 3, brilho: 5, transparencia: 1, resistencia: 2 },
    { chave: 'petg', nome: 'PETG', visual: 'translucido', descricao: 'Mais resistente a impacto, calor e umidade. Disponível em versões translúcidas. Ótimo para peças funcionais e luminárias.', durabilidade: 5, brilho: 3, transparencia: 4, resistencia: 4 }
];
const CORES_INICIAIS = [
    ['padrao', 'Branco', '#f4f4f2'], ['padrao', 'Preto', '#1b1b1d'], ['padrao', 'Cinza', '#8a8d93'], ['padrao', 'Vermelho', '#d42a2a'],
    ['padrao', 'Rosa pink', '#e3337f'], ['padrao', 'Rosa bebê', '#f4b6c8'], ['padrao', 'Lilás', '#b79ae0'], ['padrao', 'Roxo', '#6b3fa0'],
    ['padrao', 'Azul', '#2563c9'], ['padrao', 'Azul bebê', '#9cc9ef'], ['padrao', 'Verde', '#2f9e55'], ['padrao', 'Amarelo', '#f2c81f'],
    ['padrao', 'Laranja', '#f07a1a'], ['padrao', 'Madeira', '#a8794b'],
    ['seda', 'Dourado seda', '#d4a646'], ['seda', 'Prata seda', '#c8ccd2'], ['seda', 'Cobre seda', '#b8693a'], ['seda', 'Rosa seda', '#e58fb0'],
    ['petg', 'Transparente', '#e9eef2'], ['petg', 'Fumê', '#5b6068'], ['petg', 'Preto PETG', '#1b1b1d'], ['petg', 'Azul translúcido', '#4f86d6']
];
const CATEGORIAS_INICIAIS = ['Natal', 'Geek e games', 'Decoração', 'Bonecos e personagens', 'Presentes personalizados', 'Utilidades', 'Projetos e protótipos'];
const FAQ_INICIAL = [
    ['Como faço um pedido?', 'Escolha uma peça, o filamento e a cor, e toque em “Pedir pelo WhatsApp” ou “Pedir orçamento”. A conversa continua pelo WhatsApp.'],
    ['Qual a diferença entre os filamentos?', 'O Padrão (PLA) é o mais versátil e econômico. O Seda tem brilho metalizado. O PETG é mais resistente a impacto e calor, e tem versões translúcidas. Na página de cada peça você vê o preço em cada um.'],
    ['Vocês fazem peças personalizadas?', 'Sim! Nomes, cores, tamanhos e projetos totalmente novos. Conte sua ideia que a gente avalia com você.'],
    ['Posso enviar meu próprio arquivo 3D?', 'Pode sim. Arquivos STL, 3MF ou OBJ — envie pelo WhatsApp depois de pedir o orçamento.'],
    ['Qual o prazo de produção?', 'Depende do tamanho, da quantidade e do acabamento. O prazo é combinado no orçamento, antes de começar.'],
    ['Como recebo minha peça?', 'Retirada em Jaraguá do Sul ou envio — combinamos a melhor opção pelo WhatsApp.']
];
// Peças que a Gallad já vendeu (fotos tratadas em /public/exemplos). Preço vazio = "sob consulta".
const giroIds = (nome, n) => Array.from({ length: n }, (_, i) => `ex-giro-${nome}-${String(i).padStart(2, '0')}`);
const PECAS_EXEMPLO = [
    { nome: 'Suporte de headset Simbionte', cat: 'Geek e games', desc: 'Busto do simbionte mais temido dos quadrinhos, transformado em suporte para headset. Pintado à mão com verniz brilhante, dentes e língua em destaque, e base vazada que deixa a peça leve e firme na mesa. Fone meramente ilustrativo — não acompanha.', mat: 'PLA pintado à mão', dim: '', precos: { padrao: null }, dest: true, fotos: ['ex-venom1', 'ex-venom2', 'ex-venom3'], recorte: 'ex-venom3-r', giro: giroIds('venom', 41), fixa: true, disp: 'encomenda' },
    { nome: 'Suporte de headset Laço', cat: 'Decoração', desc: 'Suporte de headset com um laço gigante em filamento seda — brilho acetinado que parece cetim de verdade. Base preta com laçinhos. Fica lindo na mesa do setup. Fone meramente ilustrativo — não acompanha.', mat: 'PLA seda + PLA', dim: '', precos: { seda: null, padrao: null }, dest: true, fotos: ['ex-laco'], recorte: 'ex-laco-r' },
    { nome: 'Velinha articulada', cat: 'Decoração', desc: 'Vela “derretida” com bracinhos e perninhas articuladas que mexem de verdade. Acompanha vela de LED — ilumina sem fogo e sem perigo.', mat: 'PLA seda', dim: '', precos: { seda: null, padrao: null }, dest: true, fotos: ['ex-vela'], recorte: 'ex-vela-r' },
    { nome: 'Presépio luminoso com asas de anjo', cat: 'Natal', desc: 'A Sagrada Família abraçada pelas asas de um anjo. Com a luz de LED por dentro, as camadas finas brilham e revelam cada detalhe. O verdadeiro significado do Natal.', mat: 'PLA', dim: '', precos: { padrao: null, petg: null }, dest: true, fotos: ['ex-presepio'], recorte: 'ex-presepio-r' },
    { nome: 'Jesus de monitor', cat: 'Bonecos e personagens', desc: 'Jesusinho sentado na borda do monitor, da TV ou da prateleira — companhia boa para o dia a dia. Pintado à mão com acabamento brilhante.', mat: 'PLA pintado à mão', dim: '', precos: { padrao: null }, dest: true, fotos: ['ex-jesus'], recorte: 'ex-jesus-r', fixa: true },
    { nome: 'Boneco de neve tricô', cat: 'Natal', desc: 'Bonequinho de neve com textura de tricô, cartola e cachecol. A impressão imita os pontos da lã — um charme para a decoração de Natal.', mat: 'PLA', dim: '', precos: { padrao: null }, dest: true, fotos: ['ex-neve1', 'ex-neve2'], recorte: 'ex-neve1-r' },
    { nome: 'Gnomos tricô', cat: 'Natal', desc: 'Gnomos com gorro trançado e barba esvoaçante. Em seda dourado e pink ficam com brilho metalizado; nas cores padrão ficam com cara de pelúcia.', mat: 'PLA seda ou padrão', dim: '', precos: { seda: null, padrao: null }, dest: true, fotos: ['ex-gnomos'], recorte: 'ex-gnomos-r' },
    { nome: 'Papai Noel tricô', cat: 'Natal', desc: 'Papai Noel abraçado ao saco de presentes, com textura canelada de tricô. Lindo em dourado seda ou em cores suaves.', mat: 'PLA seda ou padrão', dim: '', precos: { seda: null, padrao: null }, fotos: ['ex-noel'], recorte: 'ex-noel-r' },
    { nome: 'Casinha árvore de Natal', cat: 'Natal', desc: 'Casinha em forma de pinheiro, com telhado de folhas, chaminé e janelinha iluminada. Tem argola para pendurar na árvore ou fica de pé na estante.', mat: 'PLA', dim: '', precos: { padrao: null }, fotos: ['ex-casinha'], recorte: 'ex-casinha-r' },
    { nome: 'Renas articuladas', cat: 'Natal', desc: 'Renas sentadinhas de pernas articuladas e cachecol. Em vermelho e branco formam o time perfeito para a decoração de fim de ano.', mat: 'PLA', dim: '', precos: { padrao: null }, fotos: ['ex-renas'], recorte: 'ex-renas-r' },
    { nome: 'Suporte para cartas de baralho', cat: 'Utilidades', desc: 'Segura as cartas na mesa durante o jogo — ótimo para crianças, idosos ou para jogar com as mãos livres. Na foto, em filamento com glitter.', mat: 'PLA', dim: '', precos: { padrao: null, seda: null }, fotos: ['ex-cartas'], recorte: 'ex-cartas-r' },
    { nome: 'Incensário de varetas', cat: 'Decoração', desc: 'A vareta fica pendurada no arco e a cinza cai direto na bandeja. Tem porta-varetas ao lado. Bonito, prático e sem sujeira.', mat: 'PLA', dim: '', precos: { padrao: null } , fotos: ['ex-incenso'], recorte: 'ex-incenso-r' },
    { nome: 'Caneca Monster', cat: 'Geek e games', desc: 'Caneca inspirada no clássico energético, com as garras em relevo. Várias cores.', mat: 'PETG', dim: '', precos: { padrao: null, petg: null } },
    { nome: 'Chaveiro com nome', cat: 'Presentes personalizados', desc: 'Chaveiro personalizado com o nome que você quiser, em duas cores.', mat: 'PLA', dim: '', precos: { padrao: 8, seda: 11 }, pers: true },
    { nome: 'Porta-cápsulas', cat: 'Utilidades', desc: 'Porta-cápsulas em formato de remédio — divertido e funcional.', mat: 'PLA', dim: '', precos: { padrao: null } },
    { nome: 'Microfone personalizado', cat: 'Presentes personalizados', desc: 'Microfone decorativo com logo ou iniciais personalizadas.', mat: 'PLA seda', dim: '', precos: { seda: null }, pers: true },
    { nome: 'Peças técnicas e protótipos', cat: 'Projetos e protótipos', desc: 'Peças funcionais, reposições e protótipos sob medida a partir da sua ideia ou do seu arquivo.', mat: 'PLA / PETG', dim: 'Sob medida', precos: { padrao: null, petg: null }, pers: true, disp: 'encomenda' }
];
// Exemplos antigos (sem foto) que são substituídos pelas versões com foto
const EXEMPLOS_SUBSTITUIDOS = ['Boneco de neve tricô', 'Gnomos Pequenos Encantos', 'Presépio luminoso', 'Laço decorativo', 'Suporte para cartas de baralho'];

function pecaDeExemplo(p, i, idFil, cats, t) {
    const precos = {};
    Object.entries(p.precos).forEach(([k, v]) => { const id = idFil(k); if (id) precos[id] = v; });
    return {
        id: novoId(), nome: p.nome, descricao: p.desc, categoriaId: (cats.find(c => c.nome === p.cat) || {}).id || null,
        material: p.mat, dimensoes: p.dim, precos, tipos: Object.keys(precos), precoAPartir: false,
        fotos: p.fotos || [], recorte: p.recorte || null, giro: p.giro || [], giroCompleto: false, modelo: null,
        escolhaCor: !p.fixa, destaque: Boolean(p.dest), personalizavel: Boolean(p.pers), disponibilidade: p.disp || '', prazo: '',
        publicada: true, exemplo: true, ordem: i, criadoEm: t, atualizadoEm: t
    };
}


function criarFilamentosIniciais() {
    return FILAMENTOS_INICIAIS.map((f, i) => ({ id: novoId(), ...f, ordem: i, chave: undefined, _chave: f.chave }));
}

let semeando = null;
const VERSAO_DADOS = 6;
async function garantirConteudoInicial() {
    let cfg = await motor.obterConfig();
    if (cfg && cfg.semeado && cfg.versaoDados >= VERSAO_DADOS) return { ...CONFIG_PADRAO, ...cfg };
    if (!semeando) {
        semeando = (async () => {
            // Trava no banco: só um servidor converte os dados por vez (evita peças duplicadas)
            if ((await motor.contar('migracao-dados', 90)) > 1) {
                for (let i = 0; i < 40; i++) {
                    await esperar(250);
                    const c = await motor.obterConfig();
                    if (c && c.semeado && c.versaoDados >= VERSAO_DADOS) return { ...CONFIG_PADRAO, ...c };
                }
                return { ...CONFIG_PADRAO, ...(cfg || {}) };
            }
            if (!cfg || !cfg.semeado) return semearTudo(cfg);
            let c = cfg.versaoDados >= 2 ? cfg : await migrarParaV2(cfg);
            if (c.versaoDados < 3) c = await migrarParaV3(c);
            if (c.versaoDados < 4) c = await migrarParaV4(c);
            if (c.versaoDados < 5) c = await migrarParaV5(c);
            return migrarParaV6(c);
        })().finally(() => { semeando = null; });
    }
    return semeando;
}

async function semearTudo(cfgAntiga) {
    const cfg = { ...CONFIG_PADRAO, ...(cfgAntiga || {}), semeado: true, versaoDados: VERSAO_DADOS };
    const t = agora();
    const fil = criarFilamentosIniciais();
    const idFil = (k) => fil.find(f => f._chave === k).id;
    const cats = CATEGORIAS_INICIAIS.map((nome, i) => ({ id: novoId(), nome, ordem: i }));
    const cores = CORES_INICIAIS.map(([k, nome, hex], i) => ({ id: novoId(), tipoId: idFil(k), nome, hex, disponivel: true, ordem: i }));
    const faq = FAQ_INICIAL.map(([pergunta, resposta], i) => ({ id: novoId(), pergunta, resposta, ordem: i }));
    const pecas = PECAS_EXEMPLO.map((p, i) => pecaDeExemplo(p, i, (k) => (fil.find(f => f._chave === k) || {}).id, cats, t));
    fil.forEach(f => delete f._chave);
    await motor.salvarVarios('filamentos', fil);
    await motor.salvarVarios('categorias', cats);
    await motor.salvarVarios('cores', cores);
    await motor.salvarVarios('faq', faq);
    await motor.salvarVarios('pecas', pecas);
    await motor.salvarConfig(cfg);
    return cfg;
}

// Versão anterior do site (cores soltas e um preço só) → filamentos com preço por tipo
async function migrarParaV2(cfgAntiga) {
    const d = await motor.listarVarias(['filamentos', 'cores', 'pecas']);
    let fil = d.filamentos;
    if (!fil.length) {
        fil = criarFilamentosIniciais();
        const id = (k) => fil.find(f => f._chave === k).id;
        const cores = d.cores.map(c => ({ ...c, tipoId: c.tipoId || (/seda|silk|metal/i.test(`${c.nome} ${c.acabamento || ''}`) ? id('seda') : id('padrao')) }));
        const novasPetg = CORES_INICIAIS.filter(([k]) => k === 'petg').map(([, nome, hex], i) => ({ id: novoId(), tipoId: id('petg'), nome, hex, disponivel: true, ordem: 100 + i }));
        const pecas = d.pecas.map(p => {
            if (p.precos) return p;
            const usaSeda = (p.cores || []).some(cid => { const c = cores.find(x => x.id === cid); return c && c.tipoId === id('seda'); });
            const precos = { [id('padrao')]: p.preco ?? null };
            if (usaSeda) precos[id('seda')] = p.preco ?? null;
            const { cores: _c, preco: _p, ...resto } = p;
            return { ...resto, precos, tipos: Object.keys(precos), modelo: null };
        });
        fil.forEach(f => delete f._chave);
        await motor.salvarVarios('filamentos', fil);
        await motor.salvarVarios('cores', [...cores, ...novasPetg]);
        await motor.salvarVarios('pecas', pecas);
    }
    const cfg = { ...CONFIG_PADRAO, ...cfgAntiga, versaoDados: 2 };
    if (cfgAntiga.exigirLogin === undefined) cfg.exigirLogin = true;
    await motor.salvarConfig(cfg);
    return cfg;
}

// v3: peças reais com fotos, giro 360° e controle de cores
async function migrarParaV3(cfgAntiga) {
    const d = await motor.listarVarias(['filamentos', 'categorias', 'pecas']);
    const t = agora();
    const cats = [...d.categorias];
    const novasCats = [];
    for (const nome of new Set(PECAS_EXEMPLO.map(p => p.cat))) {
        if (!cats.some(c => c.nome.toLowerCase() === nome.toLowerCase())) {
            const c = { id: novoId(), nome, ordem: cats.length };
            cats.push(c); novasCats.push(c);
        }
    }
    const achar = (k) => {
        const re = { padrao: /padr|pla/i, seda: /seda|silk|metal/i, petg: /petg/i }[k];
        return (d.filamentos.find(f => re.test(f.nome)) || {}).id;
    };
    const removidas = d.pecas.filter(p => p.exemplo && !(p.fotos || []).length && EXEMPLOS_SUBSTITUIDOS.includes(p.nome));
    const nomes = new Set(d.pecas.filter(p => !removidas.includes(p)).map(p => p.nome.toLowerCase()));
    const novas = PECAS_EXEMPLO.filter(p => p.fotos && !nomes.has(p.nome.toLowerCase()))
        .map((p, i) => pecaDeExemplo(p, -100 + i, achar, cats, t));
    for (const p of removidas) await motor.remover('pecas', p.id);
    await motor.salvarVarios('categorias', novasCats);
    await motor.salvarVarios('pecas', novas);
    const cfg = { ...CONFIG_PADRAO, ...cfgAntiga, versaoDados: 3 };
    await motor.salvarConfig(cfg);
    return cfg;
}

// v4: remove peças de exemplo e categorias duplicadas (de conversões que rodaram ao mesmo tempo)
async function migrarParaV4(cfgAntiga) {
    const d = await motor.listarVarias(['categorias', 'pecas']);
    const antes = (a, b) => (a.ordem ?? 0) - (b.ordem ?? 0) || String(a.criadoEm || '').localeCompare(String(b.criadoEm || '')) || String(a.id).localeCompare(String(b.id));
    const catFica = new Map(), catTroca = new Map();
    for (const c of [...d.categorias].sort(antes)) {
        const k = c.nome.trim().toLowerCase();
        if (catFica.has(k)) { catTroca.set(c.id, catFica.get(k).id); await motor.remover('categorias', c.id); }
        else catFica.set(k, c);
    }
    const vistos = new Set(), mudadas = [];
    for (const p of [...d.pecas].sort(antes)) {
        const k = p.nome.trim().toLowerCase();
        const exemploComFoto = p.exemplo && (p.fotos || []).some(f => String(f).startsWith('ex-'));
        if (exemploComFoto && vistos.has(k)) { await motor.remover('pecas', p.id); continue; }
        if (exemploComFoto) vistos.add(k);
        if (catTroca.has(p.categoriaId)) mudadas.push({ ...p, categoriaId: catTroca.get(p.categoriaId) });
    }
    await motor.salvarVarios('pecas', mudadas);
    const cfg = { ...CONFIG_PADRAO, ...cfgAntiga, versaoDados: 4 };
    await motor.salvarConfig(cfg);
    return cfg;
}

// v5: categoria religiosa vira "Bonecos e personagens"
async function migrarParaV5(cfgAntiga) {
    const cats = await motor.listar('categorias');
    const velha = cats.find(c => /f[eé]\s*e\s*religi/i.test(c.nome));
    if (velha) {
        const ja = cats.find(c => c.nome.toLowerCase() === 'bonecos e personagens');
        if (ja) {
            const pecas = (await motor.listar('pecas')).filter(p => p.categoriaId === velha.id).map(p => ({ ...p, categoriaId: ja.id }));
            await motor.salvarVarios('pecas', pecas);
            await motor.remover('categorias', velha.id);
        } else await motor.salvar('categorias', { ...velha, nome: 'Bonecos e personagens' });
    }
    const cfg = { ...CONFIG_PADRAO, ...cfgAntiga, versaoDados: 5 };
    await motor.salvarConfig(cfg);
    return cfg;
}

// v6 (pedido da Gallad): qualquer pessoa navega no site; o cadastro é pedido só na hora de pedir ou mandar mensagem
async function migrarParaV6(cfgAntiga) {
    const cfg = { ...CONFIG_PADRAO, ...cfgAntiga, exigirLogin: false, loginParaPedir: true, loginParaWhats: true, versaoDados: VERSAO_DADOS };
    await motor.salvarConfig(cfg);
    return cfg;
}

// Partes do site que a equipe liga e desliga em Configurações → "O que aparece no site"
const CHAVES_VISIVEL = [
    'carregador', 'abertura', 'faixa', 'destaques', 'pecas', 'ocasioes', 'filamentos', 'comoFunciona', 'sobMedida', 'sobre', 'depoimentos', 'duvidas', 'contato', 'whatsFlutuante',
    'busca', 'filtroCategorias', 'filtroFilamento', 'contagem', 'precoCartao', 'coresCartao', 'selos', 'qtdFotos',
    'preco', 'filamento', 'quantidade', 'personalizacao', 'ficha', 'botaoWhats', 'botaoOrcamento', 'compartilhar', 'foto3d', 'giro', 'modelo3d'
];
const OPCOES_PECA = ['preco', 'filamento', 'quantidade', 'compartilhar'];

const porOrdem = (a, b) => (a.ordem ?? 999) - (b.ordem ?? 999) || String(a.criadoEm || '').localeCompare(String(b.criadoEm || ''));

// ──────────────────────────────────────
// Validação de cada coleção
// ──────────────────────────────────────

const VALIDAR = {
    pecas(c, antigo = {}) {
        const nome = txt(c.nome, 120);
        if (!nome) throw erro(400, 'Dê um nome para a peça');
        const tipos = listaIds(c.tipos, 20);
        const precos = {};
        for (const t of tipos) {
            const v = num((c.precos || {})[t], { max: 1e6 });
            if (v === undefined) throw erro(400, 'Preço inválido');
            precos[t] = v;
        }
        return {
            ...antigo,
            nome,
            descricao: txt(c.descricao, 3000),
            categoriaId: idValido(c.categoriaId) ? c.categoriaId : null,
            material: txt(c.material, 80),
            dimensoes: txt(c.dimensoes, 120),
            tipos, precos,
            precoAPartir: Boolean(c.precoAPartir),
            disponibilidade: DISPONIBILIDADE.includes(c.disponibilidade) ? c.disponibilidade : '',
            prazo: txt(c.prazo, 80),
            fotos: listaIds(c.fotos, 12),
            recorte: idValido(c.recorte) ? c.recorte : null,
            fotoCostas: idValido(c.fotoCostas) ? c.fotoCostas : null,
            giro: listaIds(c.giro, 72),
            giroCompleto: Boolean(c.giroCompleto),
            escolhaCor: c.escolhaCor === undefined ? true : Boolean(c.escolhaCor),
            opcoes: Object.fromEntries(OPCOES_PECA.map(k => [k, !(c.opcoes && c.opcoes[k] === false)])),
            destaque: Boolean(c.destaque),
            personalizavel: Boolean(c.personalizavel),
            publicada: c.publicada === undefined ? true : Boolean(c.publicada),
            exemplo: c.manterExemplo ? Boolean(antigo.exemplo) : false
        };
    },
    filamentos(c, antigo = {}) {
        const nome = txt(c.nome, 60);
        if (!nome) throw erro(400, 'Dê um nome para o tipo de filamento');
        return {
            ...antigo, nome,
            descricao: txt(c.descricao, 500),
            visual: VISUAIS.includes(c.visual) ? c.visual : 'fosco',
            durabilidade: nota(c.durabilidade), brilho: nota(c.brilho), transparencia: nota(c.transparencia), resistencia: nota(c.resistencia)
        };
    },
    cores(c, antigo = {}) {
        const nome = txt(c.nome, 60);
        if (!nome) throw erro(400, 'Dê um nome para a cor');
        const hex = hexValido(c.hex);
        if (!hex) throw erro(400, 'Escolha a cor');
        if (!idValido(c.tipoId)) throw erro(400, 'Escolha o tipo de filamento');
        return { ...antigo, nome, hex, tipoId: c.tipoId, hex2: c.hex2 ? hexValido(c.hex2) : null, disponivel: c.disponivel === undefined ? true : Boolean(c.disponivel) };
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
// Usuários e sessões
// ──────────────────────────────────────

const hashEmail = (e) => crypto.createHash('sha256').update('email|' + String(e).toLowerCase()).digest('hex');
const ehLoginAdmin = (id) => { const e = String(id || '').trim().toLowerCase(); return e === 'admin' || (ADMIN_EMAIL && e === ADMIN_EMAIL); };

function publico(u) {
    if (!u) return null;
    return {
        id: u.id, nome: u.nome, email: u.email, whatsapp: u.whatsapp, cidade: u.cidade, uf: u.uf, cep: u.cep,
        endereco: u.endereco || {}, papel: u.papel, novidades: Boolean(u.novidades), criadoEm: u.criadoEm,
        trocarSenha: Boolean(u.trocarSenha), senhaPeloPainel: Boolean(u.senhaEnv), totpAtivo: Boolean(u.totpAtivo) && !DESATIVAR_2FA
    };
}

async function buscarPorEmail(email) {
    const ref = await motor.obterJSON('email:' + hashEmail(email));
    return ref && ref.uid ? await motor.obter('usuarios', ref.uid) : null;
}

async function criarSessao(req, res, u) {
    const token = S.novoToken();
    const dias = u.papel === 'admin' ? SESSAO_ADMIN_DIAS : SESSAO_CLIENTE_DIAS;
    await motor.salvarJSON('sess:' + S.hashToken(token), { uid: u.id, v: u.sessaoVersao || 1, criada: agora(), ip: S.ipDe(req) }, dias * 86400);
    S.definirSessao(req, res, token, dias * 86400);
}

async function usuarioDaSessao(req) {
    if (req._usuario !== undefined) return req._usuario;
    req._usuario = null;
    const token = S.lerSessao(req);
    if (!token || token.length > 100) return null;
    const sess = await motor.obterJSON('sess:' + S.hashToken(token));
    if (!sess || !idValido(sess.uid)) return null;
    const u = await motor.obter('usuarios', sess.uid);
    if (!u || u.bloqueado || (u.sessaoVersao || 1) !== sess.v) return null;
    if (u.senhaEnv && (!ADMIN_SENHA || ADMIN_SENHA.length < SENHA_ADMIN_MINIMA)) return null;
    // Saiu da lista ADMIN_EMAILS: perde o acesso de administrador na hora e precisa entrar de novo
    if (u.adminPorLista && u.papel === 'admin' && !ADMIN_EMAILS.includes(String(u.email || '').toLowerCase())) {
        await motor.salvar('usuarios', { ...u, papel: 'cliente', adminPorLista: false, sessaoVersao: (u.sessaoVersao || 1) + 1 });
        return null;
    }
    req._usuario = u;
    return u;
}

const exigirLogin = assinc(async (req, res, next) => {
    exigirMesmoSite(req);
    const u = await usuarioDaSessao(req);
    if (!u) throw erro(401, 'Entre na sua conta para continuar.', { login: true });
    res.set('Cache-Control', 'no-store');
    req.usuario = u;
    next();
});

const exigirAdmin = assinc(async (req, res, next) => {
    exigirMesmoSite(req);
    const u = await usuarioDaSessao(req);
    if (!u) throw erro(401, 'Sessão expirada. Entre de novo.', { login: true });
    if (u.papel !== 'admin') throw erro(403, 'Acesso permitido apenas para a equipe Gallad 3D.');
    res.set('Cache-Control', 'no-store');
    req.usuario = u;
    next();
});

async function registrarAcessoAdmin(req, resultado, quem) {
    const seg = (await motor.obterJSON('seg')) || {};
    seg.acessos = [{ quando: agora(), ip: S.ipDe(req), resultado, quem: txt(quem, 120), aparelho: txt(req.headers['user-agent'], 140) }, ...(seg.acessos || [])].slice(0, 30);
    await motor.salvarJSON('seg', seg);
}

// Conta da equipe Gallad: criada a partir das variáveis ADMIN_SENHA (e ADMIN_EMAIL)
async function contaAdminPrincipal() {
    let u = await motor.obter('usuarios', ADMIN_ID);
    if (!u) {
        const seg = (await motor.obterJSON('seg')) || {};
        u = {
            id: ADMIN_ID, nome: 'Equipe Gallad 3D', email: ADMIN_EMAIL || 'admin', papel: 'admin', senhaEnv: true, sessaoVersao: 1,
            totpAtivo: Boolean(seg.totpAtivo), totpSegredo: seg.totpSegredo || null, totpUltimo: seg.totpUltimo || 0, criadoEm: agora()
        };
        await motor.salvar('usuarios', u);
    }
    return u;
}

// ──────────────────────────────────────
// Banco obrigatório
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
    const { semeado, versaoDados, ...config } = cfg;
    if (cfg.exigirLogin) {
        res.set('Cache-Control', 'private, no-store');
        const u = await usuarioDaSessao(req);
        if (!u) return res.status(401).json({ login: true, config: { nomeEmpresa: config.nomeEmpresa, slogan: config.slogan, whatsapp: config.whatsapp, instagram: config.instagram, cidade: config.cidade } });
    } else {
        res.set('Cache-Control', 'public, max-age=0, s-maxage=10, stale-while-revalidate=60');
    }
    const d = await motor.listarVarias(COLECOES);
    res.json({
        config,
        filamentos: d.filamentos.sort(porOrdem),
        categorias: d.categorias.sort(porOrdem),
        cores: cfg.mostrarCores === false ? [] : d.cores.filter(c => c.disponivel !== false).sort(porOrdem),
        pecas: d.pecas.filter(p => p.publicada !== false).sort(porOrdem).map(({ exemplo, ...p }) => p),
        depoimentos: d.depoimentos.sort(porOrdem),
        faq: d.faq.sort(porOrdem)
    });
}));

async function enviarImagem(res, id) {
    const dataUrl = await motor.obterImagem(id);
    const m = dataUrl && dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
    if (!m) return false;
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
    // Fotos de exemplo ficam em /exemplos (para navegadores com a página antiga em cache)
    if (id.startsWith('ex-')) return res.redirect(301, `/exemplos/${id}${req.path.endsWith('/m') ? '-m' : ''}.webp`);
    // Fotos de clientes (orçamento): só o próprio cliente e a equipe
    if (id.startsWith('o')) {
        const u = await usuarioDaSessao(req);
        const dono = u && (u.papel === 'admin' || (await motor.obterJSON('imgdono:' + id)) === u.id);
        if (!dono) return res.status(404).json({ erro: 'Imagem não encontrada' });
        res.set('Cache-Control', 'private, no-store');
    } else {
        res.set('Cache-Control', 'public, max-age=31536000, immutable');
    }
    if (req.path.endsWith('/m') && await enviarImagem(res, id + '_m')) return;
    if (await enviarImagem(res, id)) return;
    res.status(404).json({ erro: 'Imagem não encontrada' });
}));

app.get('/api/modelos/:id/:n', assinc(async (req, res) => {
    const { id } = req.params;
    const n = Number(req.params.n);
    if (!idValido(id) || !Number.isInteger(n) || n < 0 || n >= MAX_PARTES_MODELO) return res.status(404).end();
    const meta = await motor.obterJSON('mdlmeta:' + id);
    if (!meta || !meta.completo || n >= meta.partes) return res.status(404).end();
    const b64 = await motor.obterParte(id, n);
    if (!b64) return res.status(404).end();
    res.set('Content-Type', 'application/octet-stream');
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    res.set('Content-Security-Policy', "default-src 'none'; sandbox");
    res.send(Buffer.from(b64, 'base64'));
}));

// Link de compartilhamento com prévia (WhatsApp, Instagram, Facebook)
app.get('/p/:id', assinc(async (req, res) => {
    const id = req.params.id;
    const p = idValido(id) ? await motor.obter('pecas', id) : null;
    const cfg = await garantirConteudoInicial();
    const base = origemDe(req);
    if (!p || p.publicada === false) return res.redirect(302, `/#peca/${encodeURIComponent(String(id).slice(0, 40))}`);
    const destino = `/#peca/${encodeURIComponent(p.id)}`;
    const f0 = p.fotos && p.fotos[0];
    const imagem = f0 ? (f0.startsWith('ex-') ? `${base}/exemplos/${f0}.webp` : `${base}/api/imagens/${f0}`) : `${base}/img/og.jpg`;
    const valores = Object.values(p.precos || {}).filter(v => typeof v === 'number');
    const preco = valores.length ? ` · ${valores.length > 1 || p.precoAPartir ? 'a partir de ' : ''}R$ ${Math.min(...valores).toFixed(2).replace('.', ',')}` : '';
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
    const cfg = await garantirConteudoInicial();
    const pecas = cfg.exigirLogin ? [] : (await motor.listar('pecas')).filter(p => p.publicada !== false);
    const urls = [`${base}/`, `${base}/entrar`, `${base}/privacidade`, ...pecas.map(p => `${base}/p/${p.id}`)];
    res.set('Cache-Control', 'public, max-age=0, s-maxage=3600');
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${escHtml(u)}</loc></url>`).join('\n')}\n</urlset>`);
}));

app.get('/robots.txt', (req, res) => {
    res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /conta\nDisallow: /api/\n\nSitemap: ${origemDe(req)}/sitemap.xml\n`);
});

// ──────────────────────────────────────
// CONTAS — cadastro e entrada
// ──────────────────────────────────────

function lerPerfil(c, parcial = false) {
    const p = {};
    if (!parcial || c.nome !== undefined) {
        p.nome = txt(c.nome, 80).replace(/\s+/g, ' ');
        if (p.nome.length < 2 || !/[A-Za-zÀ-ÿ]/.test(p.nome)) throw erro(400, 'Informe seu nome completo');
    }
    if (!parcial || c.whatsapp !== undefined) {
        p.whatsapp = soDigitos(c.whatsapp);
        if (p.whatsapp.length < 10 || p.whatsapp.length > 13) throw erro(400, 'Informe um WhatsApp com DDD');
    }
    if (!parcial || c.cidade !== undefined) {
        p.cidade = txt(c.cidade, 80);
        if (!p.cidade) throw erro(400, 'Informe sua cidade');
    }
    if (!parcial || c.uf !== undefined) {
        p.uf = txt(c.uf, 2).toUpperCase();
        if (!UFS.includes(p.uf)) throw erro(400, 'Escolha o estado');
    }
    if (c.cep !== undefined) {
        p.cep = soDigitos(c.cep, 8);
        if (p.cep && p.cep.length !== 8) throw erro(400, 'CEP inválido');
    }
    if (c.endereco !== undefined) {
        const e = c.endereco || {};
        p.endereco = { rua: txt(e.rua, 120), numero: txt(e.numero, 12), complemento: txt(e.complemento, 60), bairro: txt(e.bairro, 60) };
    }
    if (c.novidades !== undefined) p.novidades = Boolean(c.novidades);
    return p;
}

app.post('/api/conta/cadastrar', assinc(async (req, res) => {
    exigirMesmoSite(req);
    const c = req.body || {};
    if (c.site) return res.status(400).json({ erro: 'Não foi possível criar a conta' });
    const ip = S.ipDe(req);
    await limitar('cad:ip:' + ip, 5, 3600, 'Muitos cadastros a partir desta rede. Tente de novo mais tarde.');
    await limitar('cad:global', 300, 86400, 'Muitos cadastros hoje. Tente amanhã ou fale com a gente no WhatsApp.');

    const email = txt(c.email, 120).toLowerCase();
    if (!emailValido(email)) throw erro(400, 'E-mail inválido');
    if (ehLoginAdmin(email)) throw erro(400, 'Este e-mail não pode ser usado');
    if (ADMIN_EMAILS.includes(email)) throw erro(400, 'Este e-mail é da equipe e precisa ser liberado pelo painel. Fale com a Gallad 3D.');
    const perfil = lerPerfil(c);
    const problema = S.problemaSenha(c.senha, { email, nome: perfil.nome });
    if (problema) throw erro(400, problema);
    if (c.aceite !== true) throw erro(400, 'Para criar a conta, aceite os Termos e a Política de Privacidade');

    if (await buscarPorEmail(email)) {
        await esperar(400);
        throw erro(409, 'Este e-mail já tem cadastro. Entre com sua senha.');
    }
    const u = {
        id: novoId(), email, ...perfil, papel: 'cliente', senhaHash: await S.hashSenha(c.senha),
        sessaoVersao: 1, aceiteEm: agora(), aceiteIp: ip, criadoEm: agora(), ultimoAcesso: agora()
    };
    await motor.salvar('usuarios', u);
    await motor.salvarJSON('email:' + hashEmail(email), { uid: u.id });
    await criarSessao(req, res, u);
    res.status(201).json({ usuario: publico(u) });
}));

app.post('/api/conta/entrar', assinc(async (req, res) => {
    exigirMesmoSite(req);
    const { email: emailBruto, senha, codigo } = req.body || {};
    const email = txt(emailBruto, 120).toLowerCase();
    const ip = S.ipDe(req);
    await limitar('ent:ip:' + ip, 10, 900, 'Muitas tentativas. Por segurança, espere 15 minutos.');
    await limitar('ent:email:' + hashEmail(email), 8, 900, 'Muitas tentativas nesta conta. Espere 15 minutos.');
    await limitar('ent:global', 400, 3600, 'Muitas tentativas de acesso na última hora. Tente mais tarde.');

    let u = null, ok = false;
    if (ehLoginAdmin(email)) {
        if (!ADMIN_SENHA) throw erro(503, 'Senha do painel não configurada. Na Vercel, crie a variável ADMIN_SENHA e reimplante.');
        if (ADMIN_SENHA.length < SENHA_ADMIN_MINIMA) throw erro(503, `A ADMIN_SENHA é curta demais. Use pelo menos ${SENHA_ADMIN_MINIMA} caracteres e reimplante.`);
        await limitar('ent:admin', 30, 3600, 'Muitas tentativas no acesso da equipe. O acesso foi travado por 1 hora por segurança.');
        ok = S.compararSenha(senha || '', ADMIN_SENHA);
        if (ok) u = await contaAdminPrincipal();
        else await registrarAcessoAdmin(req, 'senha errada', email);
    } else if (emailValido(email)) {
        u = await buscarPorEmail(email);
        ok = await S.conferirSenha(senha, u && u.senhaHash);
        if (!ok && u && u.papel === 'admin') await registrarAcessoAdmin(req, 'senha errada', email);
    } else {
        await S.conferirSenha(senha, null);
    }
    if (!ok || !u) { await esperar(300 + Math.random() * 400); throw erro(401, 'E-mail ou senha incorretos'); }
    if (u.bloqueado) throw erro(403, 'Esta conta está bloqueada. Fale com a Gallad 3D pelo WhatsApp.');
    // Equipe definida pela variável ADMIN_EMAILS
    if (!u.senhaEnv) {
        const naLista = ADMIN_EMAILS.includes(String(u.email || '').toLowerCase());
        if (naLista && u.papel !== 'admin') { u.papel = 'admin'; u.adminPorLista = true; }
        else if (!naLista && u.adminPorLista && u.papel === 'admin') { u.papel = 'cliente'; u.adminPorLista = false; u.sessaoVersao = (u.sessaoVersao || 1) + 1; }
    }

    if (u.totpAtivo && !DESATIVAR_2FA) {
        if (!codigo) throw erro(401, 'Digite o código do aplicativo autenticador', { precisa2fa: true });
        const usado = S.conferirTotp(u.totpSegredo, codigo, u.totpUltimo || 0);
        if (!usado) {
            await registrarAcessoAdmin(req, 'código 2FA errado', email);
            throw erro(401, 'Código incorreto ou expirado', { precisa2fa: true });
        }
        u.totpUltimo = usado;
    }
    u.ultimoAcesso = agora();
    await motor.salvar('usuarios', u);
    if (u.papel === 'admin') await registrarAcessoAdmin(req, 'entrou', email);
    await criarSessao(req, res, u);
    res.json({ usuario: publico(u) });
}));

// ─── Entrar com Google ───
// Passo 1: o botão do Google entrega um "ID token" assinado; conferimos a assinatura e o e-mail.
// Conta que já existe com o mesmo e-mail → entra direto. Conta nova → pede WhatsApp, cidade e aceite.
app.get('/api/conta/google', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ clientId: G.GOOGLE_CLIENT_ID || null });
});

app.post('/api/conta/google', assinc(async (req, res) => {
    exigirMesmoSite(req);
    if (!G.GOOGLE_CLIENT_ID) throw erro(503, 'Entrar com Google ainda não está ativado.');
    const c = req.body || {};
    const ip = S.ipDe(req);
    await limitar('goo:ip:' + ip, 20, 900, 'Muitas tentativas. Por segurança, espere 15 minutos.');
    await limitar('goo:global', 600, 3600, 'Muitas tentativas de acesso na última hora. Tente mais tarde.');

    let g;
    try { g = await G.conferirTokenGoogle(c.credencial); } catch { throw erro(502, 'Não foi possível falar com o Google. Tente de novo.'); }
    if (!g) throw erro(401, 'Não foi possível confirmar sua conta Google. Tente de novo.');
    if (ehLoginAdmin(g.email)) throw erro(400, 'Este e-mail não pode ser usado');

    let u = await buscarPorEmail(g.email);
    if (u) {
        if (u.senhaEnv) throw erro(400, 'Esta conta entra só com senha.');
        if (u.googleSub && u.googleSub !== g.sub) throw erro(401, 'Esta conta está ligada a outra conta Google.');
        if (u.bloqueado) throw erro(403, 'Esta conta está bloqueada. Fale com a Gallad 3D pelo WhatsApp.');
        u.googleSub = g.sub;
    } else {
        // Conta nova: precisa dos dados de contato e do aceite
        if (!c.perfil) return res.json({ novo: true, nome: g.nome, email: g.email });
        await limitar('cad:ip:' + ip, 5, 3600, 'Muitos cadastros a partir desta rede. Tente de novo mais tarde.');
        await limitar('cad:global', 300, 86400, 'Muitos cadastros hoje. Tente amanhã ou fale com a gente no WhatsApp.');
        const perfil = lerPerfil({ nome: g.nome, ...c.perfil });
        if (c.perfil.aceite !== true) throw erro(400, 'Para criar a conta, aceite os Termos e a Política de Privacidade');
        u = {
            id: novoId(), email: g.email, ...perfil, papel: 'cliente', googleSub: g.sub,
            sessaoVersao: 1, aceiteEm: agora(), aceiteIp: ip, criadoEm: agora(), ultimoAcesso: agora()
        };
        // Grava a referência do e-mail antes, para dois cliques ao mesmo tempo não criarem duas contas
        if (await buscarPorEmail(g.email)) throw erro(409, 'Este e-mail já tem cadastro. Entre de novo com o Google.');
        await motor.salvarJSON('email:' + hashEmail(g.email), { uid: u.id });
    }

    // Equipe definida pela variável ADMIN_EMAILS (o Google já confirmou que o e-mail é da pessoa)
    const naLista = ADMIN_EMAILS.includes(g.email);
    if (naLista && u.papel !== 'admin') { u.papel = 'admin'; u.adminPorLista = true; }
    else if (!naLista && u.adminPorLista && u.papel === 'admin') { u.papel = 'cliente'; u.adminPorLista = false; u.sessaoVersao = (u.sessaoVersao || 1) + 1; }

    if (u.totpAtivo && !DESATIVAR_2FA) {
        if (!c.codigo) { await motor.salvar('usuarios', u); throw erro(401, 'Digite o código do aplicativo autenticador', { precisa2fa: true }); }
        const usado = S.conferirTotp(u.totpSegredo, c.codigo, u.totpUltimo || 0);
        if (!usado) { await registrarAcessoAdmin(req, 'código 2FA errado (Google)', g.email); throw erro(401, 'Código incorreto ou expirado', { precisa2fa: true }); }
        u.totpUltimo = usado;
    }
    u.ultimoAcesso = agora();
    await motor.salvar('usuarios', u);
    if (u.papel === 'admin') await registrarAcessoAdmin(req, 'entrou com Google', g.email);
    await criarSessao(req, res, u);
    res.json({ usuario: publico(u) });
}));

app.post('/api/conta/sair', assinc(async (req, res) => {
    const token = S.lerSessao(req);
    if (token && token.length <= 100) await motor.apagarJSON('sess:' + S.hashToken(token));
    S.apagarSessao(req, res);
    res.json({ ok: true });
}));

app.get('/api/conta/eu', assinc(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const u = await usuarioDaSessao(req);
    if (!u) return res.status(401).json({ login: true });
    res.json({ usuario: publico(u) });
}));

app.use('/api/conta', exigirLogin);

app.put('/api/conta/eu', assinc(async (req, res) => {
    const u = req.usuario;
    if (u.senhaEnv) throw erro(400, 'A conta principal da equipe é configurada pela Vercel.');
    Object.assign(u, lerPerfil(req.body || {}, true));
    await motor.salvar('usuarios', u);
    res.json({ usuario: publico(u), mensagem: 'Dados atualizados' });
}));

app.post('/api/conta/senha', assinc(async (req, res) => {
    const u = req.usuario;
    if (u.senhaEnv) throw erro(400, 'A senha da conta principal da equipe é trocada na Vercel (variável ADMIN_SENHA).');
    await limitar('senha:' + u.id, 8, 900);
    const { atual, nova } = req.body || {};
    // Conta criada pelo Google ainda não tem senha: pode criar uma sem informar a atual
    if (u.senhaHash && !(await S.conferirSenha(atual, u.senhaHash))) throw erro(400, 'A senha atual está incorreta');
    const problema = S.problemaSenha(nova, { email: u.email, nome: u.nome });
    if (problema) throw erro(400, problema);
    u.senhaHash = await S.hashSenha(nova);
    u.trocarSenha = false;
    u.sessaoVersao = (u.sessaoVersao || 1) + 1; // derruba as outras sessões
    await motor.salvar('usuarios', u);
    await criarSessao(req, res, u);
    res.json({ mensagem: 'Senha alterada. Os outros aparelhos foram desconectados.' });
}));

app.post('/api/conta/sair-todos', assinc(async (req, res) => {
    req.usuario.sessaoVersao = (req.usuario.sessaoVersao || 1) + 1;
    await motor.salvar('usuarios', req.usuario);
    S.apagarSessao(req, res);
    res.json({ ok: true });
}));

async function pedidosDe(uid) {
    return (await motor.listar('orcamentos')).filter(o => o.userId === uid).sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
}

app.get('/api/conta/pedidos', assinc(async (req, res) => {
    const pedidos = (await pedidosDe(req.usuario.id)).map(({ userId, ...o }) => o);
    res.json({ pedidos });
}));

app.get('/api/conta/dados', assinc(async (req, res) => {
    const pedidos = (await pedidosDe(req.usuario.id)).map(({ userId, ...o }) => o);
    res.set('Content-Disposition', `attachment; filename="meus-dados-gallad3d.json"`);
    res.json({ exportadoEm: agora(), conta: publico(req.usuario), pedidos });
}));

app.post('/api/conta/excluir', assinc(async (req, res) => {
    const u = req.usuario;
    if (u.papel === 'admin') throw erro(400, 'Contas da equipe não podem ser excluídas por aqui.');
    if (!(await S.conferirSenha((req.body || {}).senha, u.senhaHash))) throw erro(400, 'Senha incorreta');
    for (const o of await pedidosDe(u.id)) {
        if (o.imagemId) await motor.removerImagem(o.imagemId);
        await motor.remover('orcamentos', o.id);
    }
    await motor.apagarJSON('email:' + hashEmail(u.email));
    await motor.remover('usuarios', u.id);
    S.apagarSessao(req, res);
    res.json({ ok: true, mensagem: 'Conta e dados excluídos' });
}));

app.post('/api/conta/orcamentos', assinc(async (req, res) => {
    const c = req.body || {};
    const u = req.usuario;
    if (c.site || !(Number(c.tempo) >= 2500)) return res.status(201).json({ ok: true });
    await limitar('orc:u:' + u.id, 6, 3600, 'Você já enviou vários pedidos agora. Tente de novo mais tarde ou chame no WhatsApp.');
    await limitar('orc:global', 200, 86400, 'Estamos recebendo muitos pedidos hoje. Por favor, chame no WhatsApp.');

    const descricao = txt(c.descricao, 3000);
    if (!descricao) throw erro(400, 'Conte um pouco sobre o que você precisa');
    let imagemId = null;
    if (c.imagem) {
        const img = S.imagemReal(c.imagem, MAX_IMG_CLIENTE);
        if (!img) throw erro(400, 'A imagem de referência não é válida ou é grande demais');
        await limitar('orc:img:global', 80, 86400, 'Não foi possível receber imagens agora. Envie a foto pelo WhatsApp.');
        imagemId = 'o' + novoId();
        await motor.salvarImagem(imagemId, img);
        await motor.salvarJSON('imgdono:' + imagemId, u.id);
    }
    const orc = {
        id: novoId(), userId: u.id, nome: u.nome, whatsapp: u.whatsapp, email: u.email, cidade: `${u.cidade || ''}${u.uf ? ' / ' + u.uf : ''}`,
        pecaId: idValido(c.pecaId) ? c.pecaId : null, pecaNome: txt(c.pecaNome, 120),
        filamento: txt(c.filamento, 60), cor: txt(c.cor, 60), quantidade: txt(c.quantidade, 30),
        descricao, link: urlSegura(c.link), imagemId, status: 'novo', criadoEm: agora()
    };
    await motor.salvar('orcamentos', orc);
    res.status(201).json({ ok: true, pedido: orc });
}));

// ──────────────────────────────────────
// PAINEL (somente equipe)
// ──────────────────────────────────────

app.use('/api/admin', exigirAdmin);

app.get('/api/admin/seguranca', assinc(async (req, res) => {
    const seg = (await motor.obterJSON('seg')) || {};
    res.json({ totpAtivo: Boolean(req.usuario.totpAtivo) && !DESATIVAR_2FA, totpDesativadoPorVariavel: DESATIVAR_2FA, acessos: seg.acessos || [] });
}));

app.post('/api/admin/sair-todos', assinc(async (req, res) => {
    req.usuario.sessaoVersao = (req.usuario.sessaoVersao || 1) + 1;
    await motor.salvar('usuarios', req.usuario);
    S.apagarSessao(req, res);
    res.json({ ok: true });
}));

app.post('/api/admin/2fa/iniciar', assinc(async (req, res) => {
    const segredo = S.novoSegredoTotp();
    req.usuario.totpPendente = segredo;
    await motor.salvar('usuarios', req.usuario);
    const cfg = await garantirConteudoInicial();
    const emissor = cfg.nomeEmpresa || 'Gallad 3D';
    res.json({ segredo, uri: `otpauth://totp/${encodeURIComponent(emissor + ':' + req.usuario.email)}?secret=${segredo}&issuer=${encodeURIComponent(emissor)}&digits=6&period=30` });
}));

app.post('/api/admin/2fa/ativar', assinc(async (req, res) => {
    await limitar('2fa:' + req.usuario.id, 10, 900);
    const u = req.usuario;
    const usado = S.conferirTotp(u.totpPendente, (req.body || {}).codigo);
    if (!usado) throw erro(400, 'Código incorreto. Confira o horário do celular e tente de novo.');
    Object.assign(u, { totpAtivo: true, totpSegredo: u.totpPendente, totpPendente: null, totpUltimo: usado });
    await motor.salvar('usuarios', u);
    res.json({ ok: true, mensagem: 'Verificação em duas etapas ativada' });
}));

app.post('/api/admin/2fa/desativar', assinc(async (req, res) => {
    await limitar('2fa:' + req.usuario.id, 10, 900);
    const u = req.usuario;
    const { senha, codigo } = req.body || {};
    const senhaOk = u.senhaEnv ? S.compararSenha(senha || '', ADMIN_SENHA) : await S.conferirSenha(senha, u.senhaHash);
    if (!senhaOk) throw erro(400, 'Senha incorreta');
    if (u.totpAtivo && !DESATIVAR_2FA && !S.conferirTotp(u.totpSegredo, codigo, 0)) throw erro(400, 'Código incorreto');
    Object.assign(u, { totpAtivo: false, totpSegredo: null, totpPendente: null, totpUltimo: 0 });
    await motor.salvar('usuarios', u);
    res.json({ ok: true, mensagem: 'Verificação em duas etapas desativada' });
}));

app.get('/api/admin/tudo', assinc(async (req, res) => {
    const cfg = await garantirConteudoInicial();
    const d = await motor.listarVarias([...COLECOES, 'orcamentos']);
    for (const c of COLECOES) d[c].sort(porOrdem);
    d.orcamentos = d.orcamentos.sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
    res.json({ config: cfg, ...d, eu: publico(req.usuario), armazenamento: motor.tipo });
}));

app.get('/api/admin/backup', assinc(async (req, res) => {
    const cfg = await garantirConteudoInicial();
    const d = await motor.listarVarias([...COLECOES, 'orcamentos', 'usuarios']);
    d.usuarios = d.usuarios.map(publico);
    res.set('Content-Disposition', `attachment; filename="gallad3d-backup-${new Date().toISOString().slice(0, 10)}.json"`);
    res.json({ app: 'gallad3d', exportadoEm: agora(), config: cfg, ...d });
}));

// ─── Usuários ───
app.get('/api/admin/usuarios', assinc(async (req, res) => {
    const [usuarios, orcs] = await Promise.all([motor.listar('usuarios'), motor.listar('orcamentos')]);
    const lista = usuarios.map(u => ({ ...publico(u), bloqueado: Boolean(u.bloqueado), ultimoAcesso: u.ultimoAcesso, pedidos: orcs.filter(o => o.userId === u.id).length }))
        .sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
    res.json({ usuarios: lista });
}));

async function usuarioAlvo(req) {
    const u = idValido(req.params.id) && await motor.obter('usuarios', req.params.id);
    if (!u) throw erro(404, 'Usuário não encontrado');
    if (u.id === req.usuario.id) throw erro(400, 'Você não pode alterar a sua própria conta por aqui.');
    if (u.senhaEnv) throw erro(400, 'A conta principal da equipe não pode ser alterada.');
    return u;
}

app.patch('/api/admin/usuarios/:id', assinc(async (req, res) => {
    const u = await usuarioAlvo(req);
    const c = req.body || {};
    if (c.bloqueado !== undefined) { u.bloqueado = Boolean(c.bloqueado); u.sessaoVersao = (u.sessaoVersao || 1) + 1; }
    if (c.papel !== undefined) {
        if (!['cliente', 'admin'].includes(c.papel)) throw erro(400, 'Papel inválido');
        u.papel = c.papel; u.sessaoVersao = (u.sessaoVersao || 1) + 1;
    }
    await motor.salvar('usuarios', u);
    res.json({ usuario: { ...publico(u), bloqueado: Boolean(u.bloqueado) } });
}));

app.post('/api/admin/usuarios/:id/senha-temporaria', assinc(async (req, res) => {
    const u = await usuarioAlvo(req);
    const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    let temp = '';
    const bytes = crypto.randomBytes(12);
    for (const b of bytes) temp += alfabeto[b % alfabeto.length];
    temp = temp.slice(0, 6) + '-' + temp.slice(6) + '7';
    u.senhaHash = await S.hashSenha(temp);
    u.trocarSenha = true;
    u.sessaoVersao = (u.sessaoVersao || 1) + 1;
    await motor.salvar('usuarios', u);
    res.json({ senhaTemporaria: temp });
}));

app.delete('/api/admin/usuarios/:id', assinc(async (req, res) => {
    const u = await usuarioAlvo(req);
    for (const o of await pedidosDe(u.id)) { if (o.imagemId) await motor.removerImagem(o.imagemId); await motor.remover('orcamentos', o.id); }
    await motor.apagarJSON('email:' + hashEmail(u.email));
    await motor.remover('usuarios', u.id);
    res.json({ ok: true, mensagem: 'Usuário excluído' });
}));

// ─── Imagens e modelos 3D ───
app.post('/api/admin/imagens', assinc(async (req, res) => {
    await limitar('upload:' + req.usuario.id, 400, 3600, 'Muitos envios em pouco tempo. Espere um pouco.');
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

app.post('/api/admin/modelos', assinc(async (req, res) => {
    await limitar('modelo:' + req.usuario.id, 60, 3600, 'Muitos envios de modelos. Espere um pouco.');
    const c = req.body || {};
    const partes = Number(c.partes);
    if (!Number.isInteger(partes) || partes < 1 || partes > MAX_PARTES_MODELO) throw erro(400, 'Modelo 3D grande demais (máximo ~12 MB depois de comprimido)');
    const id = novoId();
    const meta = {
        id, partes, completo: false, bytes: Math.min(Number(c.bytes) || 0, 2e7),
        triangulos: Math.min(Number(c.triangulos) || 0, 1e7),
        medidas: Array.isArray(c.medidas) ? c.medidas.slice(0, 3).map(n => Math.round(Number(n) * 10) / 10 || 0) : null,
        nomeArquivo: txt(c.nomeArquivo, 120), criadoEm: agora()
    };
    await motor.salvarJSON('mdlmeta:' + id, meta, 86400); // expira se não for concluído
    res.status(201).json({ id });
}));

app.put('/api/admin/modelos/:id/:n', assinc(async (req, res) => {
    const { id } = req.params;
    const n = Number(req.params.n);
    const meta = idValido(id) && await motor.obterJSON('mdlmeta:' + id);
    if (!meta || meta.completo || !Number.isInteger(n) || n < 0 || n >= meta.partes) throw erro(400, 'Envio inválido');
    const b64 = String((req.body || {}).dados || '');
    if (!/^[A-Za-z0-9+/=]+$/.test(b64) || b64.length > MAX_PARTE_MODELO * 1.4) throw erro(400, 'Parte do modelo inválida');
    const bytes = Buffer.from(b64, 'base64');
    if (bytes.length > MAX_PARTE_MODELO) throw erro(400, 'Parte do modelo grande demais');
    if (n === 0 && !(bytes[0] === 0x1f && bytes[1] === 0x8b)) throw erro(400, 'Formato do modelo inválido');
    await motor.salvarParte(id, n, b64);
    res.json({ ok: true });
}));

app.post('/api/admin/modelos/:id/concluir', assinc(async (req, res) => {
    const id = req.params.id;
    const meta = idValido(id) && await motor.obterJSON('mdlmeta:' + id);
    if (!meta) throw erro(404, 'Modelo não encontrado');
    for (let i = 0; i < meta.partes; i++) if (!(await motor.obterParte(id, i))) throw erro(400, 'O envio do modelo ficou incompleto. Tente de novo.');
    meta.completo = true;
    await motor.salvarJSON('mdlmeta:' + id, meta);
    res.json({ modelo: { id, partes: meta.partes, triangulos: meta.triangulos, medidas: meta.medidas, nomeArquivo: meta.nomeArquivo } });
}));

async function apagarModelo(id) {
    if (!idValido(id)) return;
    const meta = await motor.obterJSON('mdlmeta:' + id);
    await motor.apagarModelo(id, meta ? meta.partes : MAX_PARTES_MODELO);
    await motor.apagarJSON('mdlmeta:' + id);
}

app.delete('/api/admin/modelos/:id', assinc(async (req, res) => {
    // Só apaga se nenhuma peça usar este modelo
    const pecas = await motor.listar('pecas');
    if (!pecas.some(p => p.modelo && p.modelo.id === req.params.id)) await apagarModelo(req.params.id);
    res.json({ ok: true });
}));

// ─── Configurações ───
app.put('/api/admin/config', assinc(async (req, res) => {
    const atual = await garantirConteudoInicial();
    const c = req.body || {};
    const campos = { nomeEmpresa: 60, slogan: 120, instagram: 60, email: 120, cidade: 80, heroTitulo: 140, heroTexto: 400, sobreTitulo: 160, sobreTexto: 5000, mensagemWhatsapp: 300 };
    const novo = { ...atual };
    for (const [k, max] of Object.entries(campos)) if (c[k] !== undefined) novo[k] = txt(c[k], max);
    if (c.instagram !== undefined) novo.instagram = novo.instagram.replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[^A-Za-z0-9._]/g, '').slice(0, 30);
    if (novo.email && !emailValido(novo.email)) throw erro(400, 'E-mail inválido');
    if (c.whatsapp !== undefined) {
        let w = soDigitos(c.whatsapp);
        if (w && w.length <= 11) w = '55' + w;
        if (w && (w.length < 12 || w.length > 13)) throw erro(400, 'WhatsApp inválido (use DDD + número)');
        novo.whatsapp = w;
    }
    if (Array.isArray(c.passos)) novo.passos = c.passos.slice(0, 6).map(p => ({ titulo: txt(p && p.titulo, 60), texto: txt(p && p.texto, 300) })).filter(p => p.titulo);
    if (c.logoId !== undefined) novo.logoId = idValido(c.logoId) ? c.logoId : null;
    if (c.exigirLogin !== undefined) novo.exigirLogin = Boolean(c.exigirLogin);
    if (c.loginParaPedir !== undefined) novo.loginParaPedir = Boolean(c.loginParaPedir);
    if (c.loginParaWhats !== undefined) novo.loginParaWhats = Boolean(c.loginParaWhats);
    if (c.mostrarCores !== undefined) novo.mostrarCores = Boolean(c.mostrarCores);
    if (c.mostrarNotas !== undefined) novo.mostrarNotas = Boolean(c.mostrarNotas);
    if (c.visivel && typeof c.visivel === 'object') {
        novo.visivel = {};
        for (const k of CHAVES_VISIVEL) if (c.visivel[k] !== undefined) novo.visivel[k] = Boolean(c.visivel[k]);
    }
    if (c.clienteEscolheCor !== undefined) novo.clienteEscolheCor = Boolean(c.clienteEscolheCor);
    if (c.heroPecaId !== undefined) novo.heroPecaId = idValido(c.heroPecaId) ? c.heroPecaId : null;
    await motor.salvarConfig(novo);
    res.json({ config: novo, mensagem: 'Configurações salvas' });
}));

// ─── Coleções (peças, filamentos, cores, categorias, depoimentos, perguntas) ───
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

async function aplicarModelo(item, corpo, antigo) {
    if (corpo.modeloId === undefined) return;
    if (!corpo.modeloId) { item.modelo = null; }
    else if (!antigo || !antigo.modelo || antigo.modelo.id !== corpo.modeloId) {
        const meta = idValido(corpo.modeloId) && await motor.obterJSON('mdlmeta:' + corpo.modeloId);
        if (!meta || !meta.completo) throw erro(400, 'O modelo 3D ainda não terminou de enviar');
        item.modelo = { id: meta.id, partes: meta.partes, triangulos: meta.triangulos, medidas: meta.medidas, nomeArquivo: meta.nomeArquivo };
    }
    if (antigo && antigo.modelo && (!item.modelo || item.modelo.id !== antigo.modelo.id)) await apagarModelo(antigo.modelo.id);
}

app.post('/api/admin/:col', assinc(async (req, res) => {
    const col = req.params.col;
    if (!COLECOES.includes(col)) throw erro(404, 'Coleção inválida');
    const existentes = await motor.listar(col);
    if (existentes.length >= 2000) throw erro(400, 'Limite de itens atingido');
    const item = VALIDAR[col](req.body || {});
    if (col === 'pecas') { item.modelo = null; await aplicarModelo(item, req.body || {}, null); }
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
    if (col === 'pecas') await aplicarModelo(item, req.body || {}, antigo);
    item.id = antigo.id;
    item.atualizadoEm = agora();
    await motor.salvar(col, item);
    if (col === 'pecas') {
        const ficam = new Set([...item.fotos, ...item.giro, item.recorte, item.fotoCostas].filter(Boolean));
        for (const f of [...(antigo.fotos || []), ...(antigo.giro || []), antigo.recorte, antigo.fotoCostas].filter(Boolean)) if (!ficam.has(f)) await motor.removerImagem(f);
    }
    if (col === 'depoimentos' && antigo.fotoId && antigo.fotoId !== item.fotoId) await motor.removerImagem(antigo.fotoId);
    res.json({ item, mensagem: 'Salvo!' });
}));

app.delete('/api/admin/:col/:id', assinc(async (req, res) => {
    const col = req.params.col;
    if (![...COLECOES, 'orcamentos'].includes(col) || !idValido(req.params.id)) throw erro(404, 'Item não encontrado');
    const antigo = await motor.obter(col, req.params.id);
    if (!antigo) throw erro(404, 'Item não encontrado');
    if (col === 'filamentos') {
        const cores = (await motor.listar('cores')).filter(c => c.tipoId === antigo.id);
        if (cores.length) throw erro(400, `Este tipo ainda tem ${cores.length} cor(es). Exclua ou mova as cores primeiro.`);
    }
    await motor.remover(col, antigo.id);
    for (const f of [...(antigo.fotos || []), ...(antigo.giro || []), antigo.recorte, antigo.fotoCostas, antigo.fotoId, antigo.imagemId].filter(Boolean)) await motor.removerImagem(f);
    if (antigo.modelo) await apagarModelo(antigo.modelo.id);
    if (col === 'categorias' || col === 'filamentos') {
        const pecas = await motor.listar('pecas');
        const mudadas = pecas.filter(p => col === 'categorias' ? p.categoriaId === antigo.id : (p.tipos || []).includes(antigo.id))
            .map(p => {
                if (col === 'categorias') return { ...p, categoriaId: null };
                const precos = { ...p.precos }; delete precos[antigo.id];
                return { ...p, tipos: p.tipos.filter(t => t !== antigo.id), precos };
            });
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
