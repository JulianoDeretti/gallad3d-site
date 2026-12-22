'use strict';
/* ══════════════════════════════════════════════════════════════
   GALLAD 3D — site público
   Dados: /api/site (editado no painel /admin). Conta: /api/conta/*.
   ══════════════════════════════════════════════════════════════ */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const estado = {
    config: {}, filamentos: [], categorias: [], cores: [], pecas: [], depoimentos: [], faq: [],
    usuario: null,
    filtro: { cat: 'todas', tipo: null, busca: '' },
    orcPeca: null
};
const inicioPagina = performance.now();
const DISP = { pronta: ['Pronta entrega', 'verde'], encomenda: ['Sob encomenda', ''] };
const VISUAL_NOME = { fosco: 'Fosco', seda: 'Brilho seda', translucido: 'Translúcido' };

const icones = {
    fechar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    esq: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    dir: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
    whats: '<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" stroke="none" d="M16 3a13 13 0 0 0-11.2 19.6L3 29l6.6-1.7A13 13 0 1 0 16 3zm0 23.7a10.7 10.7 0 0 1-5.5-1.5l-.4-.2-3.9 1 1-3.8-.2-.4A10.7 10.7 0 1 1 16 26.7zm5.9-8c-.3-.2-1.9-.9-2.2-1s-.5-.2-.7.2-.8 1-1 1.2-.4.2-.7 0a8.8 8.8 0 0 1-4.4-3.8c-.3-.6.3-.5.9-1.7.1-.2 0-.4 0-.5l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6a1.2 1.2 0 0 0-.9.4 3.6 3.6 0 0 0-1.1 2.7 6.3 6.3 0 0 0 1.3 3.3 14.4 14.4 0 0 0 5.5 4.9c2 .9 2.8 1 3.9.8a3.3 3.3 0 0 0 2.2-1.5 2.7 2.7 0 0 0 .2-1.5c-.1-.2-.3-.3-.6-.4z"/></svg>',
    insta: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".6" fill="currentColor"/></svg>',
    email: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
    compartilhar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5"/></svg>',
    cubo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 3 7v10l9 5 9-5V7z"/><path d="m3 7 9 5 9-5M12 12v10"/></svg>',
    fotos: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="m21 16-5-5L5 19"/></svg>',
    giro: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 4 0 1 1-6-3.8"/><path d="M15 5l2.5 3.2L14 10"/></svg>',
    relevo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18 9 8l4 6 3-4 5 8z"/><path d="M3 18h18"/></svg>'
};

// ══════════ Utilitários ══════════

function esc(v) {
    if (v === null || v === undefined) return '';
    return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
const normalizar = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// Fotos de exemplo (ex-…) ficam em /exemplos; as enviadas pelo painel vêm da API
const ehExemplo = (id) => String(id).startsWith('ex-');
const urlImg = (id) => ehExemplo(id) ? `/exemplos/${encodeURIComponent(id)}.webp` : '/api/imagens/' + encodeURIComponent(id);
const urlMini = (id) => ehExemplo(id) ? `/exemplos/${encodeURIComponent(id)}-m.webp` : urlImg(id) + '/m';
const reduzMovimento = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coresPublicas = () => estado.config.mostrarCores !== false;
// Liga/desliga da equipe (Configurações → O que aparece no site) e opções de cada peça
const vis = (k) => !(estado.config.visivel && estado.config.visivel[k] === false);
const opcao = (p, k) => vis(k) && !(p && p.opcoes && p.opcoes[k] === false);
const SECOES = { abertura: '#inicio', faixa: '.faixa', destaques: '#destaques-secao', pecas: '#pecas', ocasioes: '#ocasioes', filamentos: '#filamentos', comoFunciona: '#como-funciona', sobMedida: '#sob-medida', sobre: '#sobre', depoimentos: '#depoimentos-secao', duvidas: '#duvidas', contato: '#contato', whatsFlutuante: '.whats-flutuante' };
function aplicarVisibilidade() {
    for (const [k, sel] of Object.entries(SECOES)) {
        if (vis(k)) continue;
        $$(sel).forEach(el => { el.hidden = true; el.style.display = 'none'; });
        if (sel.startsWith('#')) $$(`#menu a[href="${sel}"], #rodape a[href="${sel}"]`).forEach(a => { a.hidden = true; a.style.display = 'none'; });
    }
    if (!vis('busca')) { const b = $('#busca'); if (b) (b.closest('.busca') || b.parentElement).style.display = 'none'; }
    if (!vis('filtroCategorias')) $('#filtro-categorias').style.display = 'none';
    if (!vis('filtroFilamento')) $('#filtro-cores-bloco').style.display = 'none';
}
const podeEscolherCor = (p) => coresPublicas() && estado.config.clienteEscolheCor !== false && p.escolhaCor !== false;
const moeda = (n) => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const corPorId = (id) => estado.cores.find(c => c.id === id);
const catPorId = (id) => estado.categorias.find(c => c.id === id);
const tipoPorId = (id) => estado.filamentos.find(t => t.id === id);
const fundoCor = (c) => c.hex2 ? `linear-gradient(135deg, ${c.hex} 0%, ${c.hex} 45%, ${c.hex2} 55%, ${c.hex2} 100%)` : c.hex;
const tiposDaPeca = (p) => (p.tipos || []).map(tipoPorId).filter(Boolean).sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
const coresDoTipo = (tipoId) => estado.cores.filter(c => c.tipoId === tipoId);

function linkWhats(mensagem) {
    const n = String(estado.config.whatsapp || '').replace(/\D/g, '');
    return `https://wa.me/${n}?text=${encodeURIComponent(mensagem || '')}`;
}

function menorPreco(p) {
    const v = Object.entries(p.precos || {}).filter(([t, x]) => typeof x === 'number' && tipoPorId(t)).map(([, x]) => x);
    return v.length ? { min: Math.min(...v), varios: v.length > 1 || p.precoAPartir } : null;
}

function precoCartao(p) {
    if (!opcao(p, 'precoCartao') || !opcao(p, 'preco')) return '';
    const m = menorPreco(p);
    if (!m) return '<span class="peca-preco consulta">Sob consulta</span>';
    return `<span class="peca-preco">${m.varios ? '<small>a partir de</small>' : ''}${moeda(m.min)}</span>`;
}

let toastTimer;
function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('visivel');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('visivel'), 2600);
}

async function api(metodo, caminho, corpo) {
    const op = { method: metodo, credentials: 'same-origin', headers: { 'X-Gallad': 'site' } };
    if (corpo !== undefined) { op.headers['Content-Type'] = 'application/json'; op.body = JSON.stringify(corpo); }
    const r = await fetch('/api' + caminho, op);
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.erro || 'Algo deu errado'), { status: r.status, dados: d });
    return d;
}

// ══════════ Configurações e conta ══════════

// Navegar é livre; o cadastro é pedido só na hora de pedir (peça) ou de mandar mensagem (WhatsApp geral)
const precisaCadastro = (tipo) => !estado.usuario && estado.config[tipo === 'pedir' ? 'loginParaPedir' : 'loginParaWhats'] !== false;
const urlCadastro = (volta) => '/entrar?voltar=' + encodeURIComponent(volta || '/' + location.hash) + '#criar';
function linkContato(a, mensagem) {
    if (precisaCadastro('whats')) {
        a.href = urlCadastro(); a.removeAttribute('target'); a.title = 'Crie sua conta grátis para conversar com a Gallad 3D';
    } else { a.href = linkWhats(mensagem); a.target = '_blank'; a.rel = 'noopener'; a.removeAttribute('title'); }
}

function aplicarConfig() {
    const c = estado.config;
    $$('[data-cfg]').forEach(el => { const v = c[el.dataset.cfg]; if (v) el.textContent = v; });
    $$('[data-whats]').forEach(a => linkContato(a, c.mensagemWhatsapp));
    const paragrafos = String(c.sobreTexto || '').split(/\n\s*\n/).filter(Boolean);
    if ($('#sobre-texto')) $('#sobre-texto').innerHTML = paragrafos.map(p => `<p>${esc(p)}</p>`).join('');
    if (c.logoId) $$('.logo-topo, .logo-rodape').forEach(img => { img.src = urlImg(c.logoId); });

    const botoes = [precisaCadastro('whats')
        ? `<a class="botao botao-ouro" href="${urlCadastro()}">${icones.whats} Criar conta e chamar no WhatsApp</a>`
        : `<a class="botao botao-ouro" href="${linkWhats(c.mensagemWhatsapp)}" target="_blank" rel="noopener">${icones.whats} Chamar no WhatsApp</a>`];
    if (c.instagram) botoes.push(`<a class="botao botao-contorno" href="https://instagram.com/${encodeURIComponent(c.instagram)}" target="_blank" rel="noopener">${icones.insta} @${esc(c.instagram)}</a>`);
    if (c.email) botoes.push(`<a class="botao botao-contorno" href="mailto:${esc(c.email)}">${icones.email} E-mail</a>`);
    if ($('#contato-botoes')) $('#contato-botoes').innerHTML = botoes.join('');
    $('#ano').textContent = new Date().getFullYear();
    const insta = $('#rodape-insta');
    if (insta) { if (c.instagram) insta.href = 'https://instagram.com/' + encodeURIComponent(c.instagram); else insta.hidden = true; }
}

function aplicarUsuario() {
    const u = estado.usuario;
    const btn = $('#btn-conta');
    if (u) {
        btn.textContent = u.papel === 'admin' ? 'Painel' : `Olá, ${u.nome.split(' ')[0]}`;
        btn.href = u.papel === 'admin' ? '/admin' : '/conta';
        const rc = $('#rodape-conta'); if (rc) { rc.textContent = u.papel === 'admin' ? 'Painel da equipe' : 'Minha conta'; rc.href = btn.href; }
    } else {
        btn.textContent = 'Entrar';
        btn.href = '/entrar?voltar=' + encodeURIComponent('/' + location.hash);
    }
    // Formulário de orçamento: precisa de conta
    $('#orc-entrar').hidden = Boolean(u);
    $('#form-orcamento').hidden = !u;
    if (u) {
        const tel = String(u.whatsapp || '').replace(/^55/, '');
        const fone = tel.length === 11 ? `(${tel.slice(0, 2)}) ${tel.slice(2, 7)}-${tel.slice(7)}` : tel;
        $('#orc-quem').innerHTML = `<span>Pedido em nome de <strong>${esc(u.nome)}</strong> · ${esc(fone)}</span><a href="/conta#dados">alterar</a>`;
    }
}

// ══════════ Seções ══════════

function renderFaixa() {
    const nomes = estado.categorias.map(c => c.nome);
    const itens = nomes.length ? nomes : ['Decoração', 'Presentes', 'Sob medida', 'Protótipos'];
    const html = itens.map(n => `<span>${esc(n)}</span>`).join('');
    $('#faixa').innerHTML = html + html + html + html;
}

function renderPassos() {
    $('#passos').innerHTML = (estado.config.passos || []).map(p => `<li class="passo"><h3>${esc(p.titulo)}</h3><p>${esc(p.texto)}</p></li>`).join('');
}

function barras(rotulo, n) {
    if (!n) return '';
    return `<div class="carac"><span>${rotulo}</span><span class="carac-barra" aria-label="${n} de 5">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span></div>`;
}

function renderFilamentos() {
    const tipos = estado.filamentos.filter(t => coresDoTipo(t.id).length || estado.pecas.some(p => (p.tipos || []).includes(t.id)));
    $('#filamentos').hidden = !tipos.length;
    $('#tipos-filamento').innerHTML = tipos.map(t => {
        const cores = coresDoTipo(t.id);
        return `
        <article class="tipo-card visual-${esc(t.visual)}">
            <div class="tipo-cabeca"><h3>${esc(t.nome)}</h3><span class="tipo-visual">${esc(VISUAL_NOME[t.visual] || '')}</span></div>
            ${t.descricao ? `<p class="tipo-desc">${esc(t.descricao)}</p>` : ''}
            ${estado.config.mostrarNotas !== false ? `<div class="caracs">${barras('Durabilidade', t.durabilidade)}${barras('Brilho', t.brilho)}${barras('Transparência', t.transparencia)}${barras('Resistência ao calor', t.resistencia)}</div>` : ''}
            ${!coresPublicas() ? '<p class="tipo-desc">Cores combinadas no atendimento.</p>' : cores.length ? `<div class="tipo-cores">${cores.map(c => `<span class="amostra ${t.visual}" style="background:${fundoCor(c)}" title="${esc(c.nome)}"><em>${esc(c.nome)}</em></span>`).join('')}</div>` : '<p class="tipo-desc">Cores sob consulta.</p>'}
        </article>`;
    }).join('');
}

function renderDepoimentos() {
    const d = estado.depoimentos;
    $('#depoimentos-secao').hidden = !d.length;
    $('#depoimentos').innerHTML = d.map(x => `
        <figure class="depo">
            <blockquote>${esc(x.texto)}</blockquote>
            <figcaption class="depo-autor">
                ${x.fotoId ? `<img src="${urlMini(x.fotoId)}" alt="" loading="lazy">` : `<span class="inicial">${esc((x.nome || '?')[0].toUpperCase())}</span>`}
                <span><strong>${esc(x.nome)}</strong>${x.detalhe ? `<small>${esc(x.detalhe)}</small>` : ''}</span>
            </figcaption>
        </figure>`).join('');
}

function renderFaq() {
    $('#duvidas').hidden = !estado.faq.length;
    $('#faq').innerHTML = estado.faq.map(f => `<details><summary>${esc(f.pergunta)}</summary><p>${esc(f.resposta)}</p></details>`).join('');
}

// ══════════ Peças ══════════

function cardPeca(p) {
    const cat = catPorId(p.categoriaId);
    const cores = p.escolhaCor === false || !vis('coresCartao') ? [] : tiposDaPeca(p).flatMap(t => coresDoTipo(t.id));
    const foto = p.fotos && p.fotos[0]
        ? `<img src="${urlMini(p.fotos[0])}" alt="${esc(p.nome)}" loading="lazy" decoding="async">`
        : `<div class="sem-foto"><img src="/img/gd.webp" alt="" class="sem-foto-gd" loading="lazy"><small>${esc(cat ? cat.nome : 'Gallad 3D')}</small></div>`;
    const mostrar = cores.slice(0, 6);
    return `
        <article class="peca" data-peca="${esc(p.id)}" tabindex="0" role="button" aria-label="${esc(p.nome)}">
            <div class="peca-foto tilt" ${p.giro && p.giro.length > 3 ? `data-giro-card="${esc(p.id)}"` : ''}>
                ${foto}
                <span class="brilho-3d" aria-hidden="true"></span>
                <div class="selos" ${vis('selos') ? '' : 'hidden'}>
                    ${p.giro && p.giro.length > 3 ? '<span class="selo selo-3d">Giro 360°</span>' : p.modelo ? '<span class="selo selo-3d">3D 360°</span>' : (p.fotos || []).length ? '<span class="selo selo-3d">Foto 3D</span>' : ''}
                    ${DISP[p.disponibilidade] ? `<span class="selo ${DISP[p.disponibilidade][1]}">${DISP[p.disponibilidade][0]}</span>` : ''}
                    ${p.personalizavel ? '<span class="selo">Personalizável</span>' : ''}
                </div>
                ${p.fotos && p.fotos.length > 1 && vis('qtdFotos') ? `<span class="qtd-fotos">${p.fotos.length} fotos</span>` : ''}
            </div>
            <div class="peca-info">
                ${cat ? `<div class="peca-cat">${esc(cat.nome)}</div>` : ''}
                <h3 class="peca-nome">${esc(p.nome)}</h3>
                <div class="peca-rodape">
                    ${precoCartao(p)}
                    ${mostrar.length ? `<span class="bolinhas-mini" aria-label="${cores.length} cores">${mostrar.map(c => `<span style="background:${fundoCor(c)}" title="${esc(c.nome)}"></span>`).join('')}${cores.length > 6 ? `<em>+${cores.length - 6}</em>` : ''}</span>` : ''}
                </div>
            </div>
        </article>`;
}

// ══════════ Vitrine de destaques (estilo catálogo de luxo) ══════════

const corMedia = new Map();
function corDaImagem(url) {
    if (corMedia.has(url)) return corMedia.get(url);
    const prom = new Promise((ok) => {
        const img = new Image();
        img.onload = () => {
            try {
                const c = document.createElement('canvas'); c.width = 40; c.height = 40;
                const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, 40, 40);
                const d = ctx.getImageData(0, 0, 40, 40).data;
                let r = 0, g = 0, b = 0, n = 0;
                for (let i = 0; i < d.length; i += 4) {
                    if (d[i + 3] < 200) continue;
                    const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
                    const peso = 1 + (mx - mn) / 40; // cores vivas pesam mais
                    r += d[i] * peso; g += d[i + 1] * peso; b += d[i + 2] * peso; n += peso;
                }
                ok(n ? [r / n, g / n, b / n].map(Math.round) : null);
            } catch { ok(null); }
        };
        img.onerror = () => ok(null);
        img.src = url;
    });
    corMedia.set(url, prom);
    return prom;
}

let vitrine = { i: 0, lista: [], timer: null, pausada: false };
// Primeira palavra da categoria em letras grandes atrás da peça ("NATAL", "GEEK"…)
const palavraVitrine = (cat) => String(cat ? cat.nome : 'Gallad').split(/\s+/)[0].toUpperCase().slice(0, 12);
function renderDestaques() {
    const d = vis('destaques') ? estado.pecas.filter(p => p.destaque && (p.fotos || []).length) : [];
    vitrine.lista = d;
    $('#destaques-secao').hidden = d.length < 2;
    if (d.length < 2) return;
    $('#destaques').innerHTML = d.map((p, k) => {
        const cat = catPorId(p.categoriaId);
        const img = p.recorte ? urlImg(p.recorte) : urlMini(p.fotos[0]);
        return `
        <article class="vit-slide ${p.recorte ? '' : 'sem-recorte'}" data-k="${k}" aria-label="${esc(p.nome)}">
            <div class="vit-texto">
                <p class="rotulo">${esc(cat ? cat.nome : 'Gallad 3D')}</p>
                <h3>${esc(p.nome)}</h3>
                ${p.descricao ? `<p class="vit-desc">${esc(p.descricao.length > 150 ? p.descricao.slice(0, 147).trim() + '…' : p.descricao)}</p>` : ''}
                <div class="vit-rodape">${precoCartao(p)}<button type="button" class="botao botao-escuro" data-peca="${esc(p.id)}">Ver em 3D</button></div>
            </div>
            <div class="vit-visual" data-peca="${esc(p.id)}">
                <span class="vit-palavra" aria-hidden="true">${esc(palavraVitrine(cat))}</span>
                <span class="vit-circulo"></span>
                <img src="${img}" alt="${esc(p.nome)}" loading="${k < 2 ? 'eager' : 'lazy'}" decoding="async" draggable="false">
                <span class="vit-sombra"></span>
            </div>
        </article>`;
    }).join('');
    $('#vitrine-pontos').innerHTML = d.map((p, k) => `<button type="button" data-ponto="${k}" aria-label="${esc(p.nome)}"></button>`).join('');
    $('#vit-total').textContent = String(d.length).padStart(2, '0');
    $$('.vit-slide').forEach(async (el) => {
        const img = $('img', el);
        const cor = await corDaImagem(img.src);
        if (cor) el.style.setProperty('--vit-cor', `rgb(${cor.join(',')})`);
    });
    irVitrine(0, true);
}

function irVitrine(k, sem) {
    const n = vitrine.lista.length;
    if (!n) return;
    vitrine.i = (k + n) % n;
    $$('.vit-slide').forEach((el, j) => {
        let rel = j - vitrine.i;
        if (rel > n / 2) rel -= n;
        if (rel < -n / 2) rel += n;
        el.dataset.pos = rel === 0 ? 'centro' : rel === -1 ? 'esq' : rel === 1 ? 'dir' : 'fora';
        el.setAttribute('aria-hidden', rel !== 0);
        $$('button, [data-peca]', el).forEach(b => { b.tabIndex = rel === 0 ? 0 : -1; });
    });
    $$('#vitrine-pontos button').forEach((b, j) => { b.classList.remove('ativo'); if (j === vitrine.i) { void b.offsetWidth; b.classList.add('ativo'); } });
    $('#vit-atual').textContent = String(vitrine.i + 1).padStart(2, '0');
    if (!sem) agendarVitrine();
}

function agendarVitrine() {
    clearTimeout(vitrine.timer);
    $('#destaques-secao').classList.toggle('pausada', reduzMovimento || vitrine.pausada || !vitrineVisivel);
    if (reduzMovimento || vitrine.pausada) return;
    // Reinicia a barrinha de progresso do ponto ativo junto com o tempo
    const ativo = $('#vitrine-pontos button.ativo');
    if (ativo) { ativo.classList.remove('ativo'); void ativo.offsetWidth; ativo.classList.add('ativo'); }
    vitrine.timer = setTimeout(() => { if (!document.hidden && vitrineVisivel) irVitrine(vitrine.i + 1); else agendarVitrine(); }, 6500);
}

let vitrineVisivel = false;
function iniciarVitrine() {
    $('#vitrine-ant').addEventListener('click', () => irVitrine(vitrine.i - 1));
    $('#vitrine-prox').addEventListener('click', () => irVitrine(vitrine.i + 1));
    $('#vitrine-pontos').addEventListener('click', (e) => { const b = e.target.closest('[data-ponto]'); if (b) irVitrine(Number(b.dataset.ponto)); });
    const palco = $('#destaques');
    palco.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') irVitrine(vitrine.i - 1); if (e.key === 'ArrowRight') irVitrine(vitrine.i + 1); });
    // Pausa enquanto a pessoa lê (mouse em cima ou foco dentro)
    const pausar = (sim) => { vitrine.pausada = sim; agendarVitrine(); };
    palco.addEventListener('mouseenter', () => pausar(true));
    palco.addEventListener('mouseleave', () => pausar(false));
    palco.addEventListener('focusin', () => pausar(true));
    palco.addEventListener('focusout', (e) => { if (!palco.contains(e.relatedTarget)) pausar(false); });
    // Clique nas peças vizinhas = navegar
    palco.addEventListener('click', (e) => {
        const sl = e.target.closest('.vit-slide');
        if (sl && sl.dataset.pos !== 'centro') { e.stopPropagation(); e.preventDefault(); irVitrine(Number(sl.dataset.k)); }
    }, true);
    let x0 = null;
    palco.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
    palco.addEventListener('pointerup', (e) => {
        if (x0 === null) return;
        const dx = e.clientX - x0; x0 = null;
        if (Math.abs(dx) > 50) irVitrine(vitrine.i + (dx < 0 ? 1 : -1));
    });
    new IntersectionObserver(([e]) => { vitrineVisivel = e.isIntersecting; if (vitrineVisivel) agendarVitrine(); }).observe($('#destaques-secao'));
}

// ══════════ Ocasiões (abas por categoria) ══════════

let ocasiaoAtual = null;
function renderOcasioes() {
    const cats = estado.categorias.map(c => ({ c, pecas: estado.pecas.filter(p => p.categoriaId === c.id && (p.fotos || []).length) })).filter(x => x.pecas.length);
    $('#ocasioes').hidden = cats.length < 2;
    if (cats.length < 2) return;
    if (!ocasiaoAtual || !cats.some(x => x.c.id === ocasiaoAtual)) ocasiaoAtual = cats[0].c.id;
    const atual = cats.find(x => x.c.id === ocasiaoAtual);
    $('#ocasioes-abas').innerHTML = cats.map(({ c, pecas }) => `
        <button type="button" role="tab" class="ocasiao-aba ${c.id === ocasiaoAtual ? 'ativo' : ''}" aria-selected="${c.id === ocasiaoAtual}" data-ocasiao="${esc(c.id)}">
            <span>${esc(c.nome)}</span>${vis('contagem') ? `<small>${pecas.length}</small>` : ''}
        </button>`).join('');
    const fundo = $('#ocasioes-fundo');
    const url = urlImg(atual.pecas[0].fotos[0]);
    const camada = document.createElement('span');
    camada.style.backgroundImage = `url("${url}")`;
    fundo.appendChild(camada);
    requestAnimationFrame(() => requestAnimationFrame(() => camada.classList.add('visivel')));
    setTimeout(() => { while (fundo.children.length > 1) fundo.firstElementChild.remove(); }, 900);
    $('#ocasioes-cartao').innerHTML = `
        <p class="rotulo">${esc(atual.c.nome)}</p>
        <ul class="ocasiao-lista">
            ${atual.pecas.slice(0, 4).map(p => `
            <li><button type="button" data-peca="${esc(p.id)}">
                <img src="${urlMini(p.fotos[0])}" alt="" loading="lazy">
                <span><strong>${esc(p.nome)}</strong>${precoCartao(p)}</span>
                <i aria-hidden="true">→</i>
            </button></li>`).join('')}
        </ul>
        <button type="button" class="botao botao-contorno botao-largo" data-ver-cat="${esc(atual.c.id)}">Ver todas de ${esc(atual.c.nome)}${vis('contagem') ? ` (${atual.pecas.length})` : ''}</button>`;
}

function iniciarOcasioes() {
    $('#ocasioes-abas').addEventListener('click', (e) => {
        const b = e.target.closest('[data-ocasiao]'); if (!b) return;
        ocasiaoAtual = b.dataset.ocasiao; renderOcasioes();
    });
    $('#ocasioes-cartao').addEventListener('click', (e) => {
        const b = e.target.closest('[data-ver-cat]'); if (!b) return;
        estado.filtro.cat = b.dataset.verCat; renderFiltros(); renderGrade();
        $('#pecas').scrollIntoView({ behavior: 'smooth' });
    });
}

function renderFiltros() {
    const f = estado.filtro;
    const contar = (id) => estado.pecas.filter(p => p.categoriaId === id).length;
    const cats = estado.categorias.filter(c => contar(c.id) > 0);
    $('#filtro-categorias').innerHTML =
        `<button type="button" class="chip ${f.cat === 'todas' ? 'ativo' : ''}" data-cat="todas" aria-pressed="${f.cat === 'todas'}">Todas${vis('contagem') ? ` <span class="n">${estado.pecas.length}</span>` : ''}</button>` +
        cats.map(c => `<button type="button" class="chip ${f.cat === c.id ? 'ativo' : ''}" data-cat="${esc(c.id)}" aria-pressed="${f.cat === c.id}">${esc(c.nome)}${vis('contagem') ? ` <span class="n">${contar(c.id)}</span>` : ''}</button>`).join('');

    const tipos = estado.filamentos.filter(t => estado.pecas.some(p => (p.tipos || []).includes(t.id)));
    $('#filtro-cores-bloco').hidden = tipos.length < 2 || !vis('filtroFilamento');
    $('.filtro-cores-rotulo').textContent = 'Filamento:';
    $('#filtro-cores').innerHTML = tipos.map(t => `<button type="button" class="chip chip-pequeno ${f.tipo === t.id ? 'ativo' : ''}" data-tipo="${esc(t.id)}" aria-pressed="${f.tipo === t.id}">${esc(t.nome)}</button>`).join('');
}

function renderGrade() {
    const f = estado.filtro;
    let lista = estado.pecas;
    if (f.cat !== 'todas') lista = lista.filter(p => p.categoriaId === f.cat);
    if (f.tipo) lista = lista.filter(p => (p.tipos || []).includes(f.tipo));
    if (f.busca) {
        const termos = normalizar(f.busca).split(/\s+/).filter(Boolean);
        lista = lista.filter(p => {
            const alvo = normalizar([p.nome, p.descricao, p.material, (catPorId(p.categoriaId) || {}).nome, ...tiposDaPeca(p).map(t => t.nome)].join(' '));
            return termos.every(t => alvo.includes(t));
        });
    }
    $('#grade-pecas').innerHTML = lista.length
        ? lista.map(cardPeca).join('')
        : `<div class="vazio"><strong>Nada por aqui… ainda.</strong>Não achou o que procura? <a href="#sob-medida" class="ouro" style="font-weight:700">Peça sob medida</a>.</div>`;
}

function iniciarFiltros() {
    $('#filtro-categorias').addEventListener('click', (e) => {
        const b = e.target.closest('[data-cat]'); if (!b) return;
        estado.filtro.cat = b.dataset.cat; renderFiltros(); renderGrade();
    });
    $('#filtro-cores').addEventListener('click', (e) => {
        const b = e.target.closest('[data-tipo]'); if (!b) return;
        estado.filtro.tipo = estado.filtro.tipo === b.dataset.tipo ? null : b.dataset.tipo;
        renderFiltros(); renderGrade();
    });
    let t;
    $('#busca').addEventListener('input', (e) => {
        clearTimeout(t);
        t = setTimeout(() => { estado.filtro.busca = e.target.value.trim(); renderGrade(); }, 150);
    });
}

// Inclinação 3D das fotos ao passar o mouse
function iniciarTilt() {
    if (!matchMedia('(hover: hover)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    document.addEventListener('pointermove', (e) => {
        const el = e.target.closest && e.target.closest('.tilt');
        $$('.tilt.ativo').forEach(x => { if (x !== el) { x.classList.remove('ativo'); x.style.transform = ''; } });
        if (!el) return;
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
        el.classList.add('ativo');
        el.style.transform = `perspective(700px) rotateY(${x * 16}deg) rotateX(${-y * 16}deg) translateZ(6px)`;
        el.style.setProperty('--bx', `${(x + .5) * 100}%`);
        el.style.setProperty('--by', `${(y + .5) * 100}%`);
    }, { passive: true });
    document.addEventListener('pointermove', (e) => {
        const c = e.target.closest && e.target.closest('.peca, .tipo-card, .passo, .ocasioes-lista button');
        if (!c) return;
        const r = c.getBoundingClientRect();
        c.style.setProperty('--lx', `${e.clientX - r.left}px`);
        c.style.setProperty('--ly', `${e.clientY - r.top}px`);
    }, { passive: true });
}

// ══════════ Perguntas (e outros <details>) abrindo com suavidade ══════════

function iniciarDetalhesSuaves() {
    if (reduzMovimento) return;
    document.addEventListener('click', (e) => {
        const s = e.target.closest('.faq details > summary');
        if (!s) return;
        const d = s.parentElement;
        e.preventDefault();
        if (d._anim) d._anim.cancel();
        const inicio = d.offsetHeight;
        const abrindo = !d.open || d.classList.contains('fechando');
        d.classList.remove('fechando');
        d.open = true;
        const bordas = d.offsetHeight - d.clientHeight;
        const fim = abrindo ? d.offsetHeight : s.offsetHeight + bordas;
        if (!abrindo) d.classList.add('fechando');
        d.style.overflow = 'hidden';
        d._anim = d.animate({ height: [`${inicio}px`, `${fim}px`] }, { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
        d._anim.onfinish = d._anim.oncancel = () => {
            d._anim = null; d.style.overflow = '';
            if (d.classList.contains('fechando')) { d.open = false; d.classList.remove('fechando'); }
        };
    });
}

// ══════════ Aparecer ao rolar ══════════

function iniciarRevelar() {
    const els = $$('.revelar');
    if (!els.length) return;
    if (reduzMovimento || !('IntersectionObserver' in window)) { els.forEach(el => el.classList.add('visivel')); return; }
    document.documentElement.classList.add('js-revelar');
    const obs = new IntersectionObserver((entradas) => entradas.forEach(en => {
        if (en.isIntersecting) { en.target.classList.add('visivel'); obs.unobserve(en.target); }
    }), { threshold: 0.18 });
    els.forEach(el => obs.observe(el));
}

// ══════════ Carrossel 3D de fotos ══════════

function criarCarrossel3D(caixa, fotos, nome) {
    const n = fotos.length;
    const faces = n ? fotos.map((f, i) => `<figure class="face"><img src="${urlImg(f)}" alt="${esc(nome)} — foto ${i + 1}" ${i > 1 ? 'loading="lazy"' : ''} draggable="false"></figure>`) : [];
    let modo = n >= 3 ? 'anel' : 'cartao';
    if (modo === 'cartao') {
        // Frente e verso: com 1 foto, o verso mostra a marca
        const frente = faces[0] || '<figure class="face face-marca"><img src="/img/gd.webp" alt="" draggable="false"><figcaption>Foto em breve</figcaption></figure>';
        const verso = faces[1] || '<figure class="face face-marca"><img src="/img/gd.webp" alt="" draggable="false"></figure>';
        faces.length = 0; faces.push(frente, verso);
    }
    caixa.innerHTML = `<div class="giro3d" tabindex="0" aria-label="Fotos em 3D — arraste para girar"><div class="giro3d-anel">${faces.join('')}</div></div>
        <p class="giro3d-dica">↔ Arraste para girar</p>`;
    const palco = $('.giro3d', caixa), anel = $('.giro3d-anel', caixa);
    const elFaces = $$('.face', anel);
    const qtd = elFaces.length;
    const passo = 360 / qtd;
    let angulo = 0, velocidade = 14, arrastando = false, ultimoX = 0, inerte = 0, parado = 0, ativo = true, ultimoT = performance.now();

    const posicionar = () => {
        const largura = palco.clientWidth * (modo === 'anel' ? .58 : .78);
        const raio = modo === 'anel' ? Math.round((largura / 2) / Math.tan(Math.PI / qtd)) + 20 : 0;
        elFaces.forEach((f, i) => {
            f.style.width = `${largura}px`;
            f.style.marginLeft = `${-largura / 2}px`;
            f.style.transform = `rotateY(${i * passo}deg) translateZ(${raio}px)`;
        });
        anel.style.setProperty('--raio', `${raio}px`);
        anel.dataset.raio = raio;
    };
    const desenhar = () => { anel.style.transform = `translateZ(${-Number(anel.dataset.raio || 0)}px) rotateY(${angulo}deg)`; };
    posicionar(); desenhar();
    const ro = new ResizeObserver(() => { posicionar(); desenhar(); }); ro.observe(palco);

    const reduzir = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const laco = (t) => {
        if (!ativo) return;
        const dt = Math.min(64, t - ultimoT) / 1000; ultimoT = t;
        if (!arrastando) {
            if (Math.abs(inerte) > .5) { angulo += inerte * dt; inerte *= .94; }
            else if (!reduzir && performance.now() - parado > 2500) angulo -= velocidade * dt;
            desenhar();
        }
        requestAnimationFrame(laco);
    };
    requestAnimationFrame(laco);

    palco.addEventListener('pointerdown', (e) => { arrastando = true; ultimoX = e.clientX; inerte = 0; palco.setPointerCapture(e.pointerId); palco.classList.add('arrastando'); });
    palco.addEventListener('pointermove', (e) => {
        if (!arrastando) return;
        const dx = e.clientX - ultimoX; ultimoX = e.clientX;
        angulo += dx * .4; inerte = dx * 24; desenhar();
    });
    const soltar = () => { if (!arrastando) return; arrastando = false; parado = performance.now(); palco.classList.remove('arrastando'); };
    palco.addEventListener('pointerup', soltar);
    palco.addEventListener('pointercancel', soltar);
    palco.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft') { angulo += passo; parado = performance.now(); desenhar(); }
        if (e.key === 'ArrowRight') { angulo -= passo; parado = performance.now(); desenhar(); }
    });
    return { destruir() { ativo = false; ro.disconnect(); } };
}

// ══════════ Giro 360° real (sequência de fotos de um vídeo) ══════════

function carregarQuadros(ids, aoProgresso) {
    let prontos = 0;
    return Promise.all(ids.map(id => new Promise((ok) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = img.onerror = () => { prontos++; aoProgresso && aoProgresso(prontos / ids.length); ok(img); };
        img.src = urlImg(id);
    })));
}

function criarGiro(caixa, p) {
    const ids = p.giro;
    const n = ids.length;
    const completo = Boolean(p.giroCompleto);
    caixa.innerHTML = `<div class="giro-real" tabindex="0" aria-label="${esc(p.nome)} — arraste para girar">
            <img alt="${esc(p.nome)}" draggable="false" src="${urlImg(ids[0])}">
            <div class="giro-carregando"><span class="girador"></span><span>Carregando giro 360°… <b>0%</b></span></div>
            <span class="giro-mao" aria-hidden="true">${icones.giro}</span>
        </div>
        <p class="giro3d-dica">↔ Arraste para girar a peça de verdade</p>`;
    const palco = $('.giro-real', caixa), tela = $('img', palco);
    let quadros = [], pos = 0, alvo = 0, arrastando = false, x0 = 0, ultimo = 0, ativo = true, dir = 1, tempo = performance.now();
    const mostrar = (k) => {
        let i = Math.round(k);
        if (completo) i = ((i % n) + n) % n; else i = Math.max(0, Math.min(n - 1, i));
        if (quadros[i] && tela.src !== quadros[i].src) tela.src = quadros[i].src;
    };
    carregarQuadros(ids, (f) => { const b = $('.giro-carregando b', palco); if (b) b.textContent = Math.round(f * 100) + '%'; })
        .then(q => { quadros = q; $('.giro-carregando', palco)?.remove(); palco.classList.add('pronto'); });
    const laco = (t) => {
        if (!ativo) return;
        const dt = Math.min(64, t - tempo) / 1000; tempo = t;
        if (quadros.length && !arrastando && t - ultimo > 2200 && !reduzMovimento) {
            alvo += dir * dt * 9;
            if (!completo && (alvo >= n - 1 || alvo <= 0)) { dir = -dir; alvo = Math.max(0, Math.min(n - 1, alvo)); }
        }
        pos += (alvo - pos) * 0.22;
        mostrar(pos);
        requestAnimationFrame(laco);
    };
    requestAnimationFrame(laco);
    palco.addEventListener('pointerdown', (e) => { arrastando = true; x0 = e.clientX; palco.setPointerCapture(e.pointerId); palco.classList.add('arrastando'); });
    palco.addEventListener('pointermove', (e) => {
        if (!arrastando) return;
        const passo = palco.clientWidth / (completo ? n : n * 1.2);
        alvo -= (e.clientX - x0) / Math.max(2, passo); x0 = e.clientX;
        if (!completo) alvo = Math.max(0, Math.min(n - 1, alvo));
        ultimo = performance.now();
    });
    const soltar = () => { arrastando = false; ultimo = performance.now(); palco.classList.remove('arrastando'); };
    palco.addEventListener('pointerup', soltar);
    palco.addEventListener('pointercancel', soltar);
    palco.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft') { alvo -= 2; ultimo = performance.now(); }
        if (e.key === 'ArrowRight') { alvo += 2; ultimo = performance.now(); }
    });
    return { destruir() { ativo = false; } };
}

// Nos cartões: passar o mouse "gira" a peça
function iniciarGiroCartoes() {
    if (!matchMedia('(hover: hover)').matches) return;
    const cache = new Map();
    document.addEventListener('pointermove', (e) => {
        const el = e.target.closest && e.target.closest('[data-giro-card]');
        if (!el) return;
        const p = estado.pecas.find(x => x.id === el.dataset.giroCard);
        if (!p) return;
        if (!cache.has(p.id)) cache.set(p.id, carregarQuadros(p.giro.filter((_, i) => i % 2 === 0)).then(q => { cache.set(p.id, q); return q; }));
        const q = cache.get(p.id);
        if (!Array.isArray(q)) return;
        const r = el.getBoundingClientRect();
        const f = Math.max(0, Math.min(.999, (e.clientX - r.left) / r.width));
        const img = $('img', el);
        if (img) img.src = q[Math.floor(f * q.length)].src;
    }, { passive: true });
}

// ══════════ Janela da peça ══════════

let abriuPorHash = false;
let escolha = { tipo: null, cor: null, qtd: 1, pers: '' };
let visor = null, carrossel = null, pecaAberta = null;
let moduloVisor = null;

function abrirPeca(id, { viaHash = false } = {}) {
    const p = estado.pecas.find(x => x.id === id);
    if (!p) { if (viaHash) mostrarPeca404(); return; }
    if (!viaHash) { abriuPorHash = true; location.hash = 'peca/' + id; return; }
    const tipos = tiposDaPeca(p);
    escolha = { tipo: tipos[0] ? tipos[0].id : null, cor: null, qtd: 1, pers: '' };
    pecaAberta = p;
    renderPeca(p);
    $('#janela-peca').hidden = false;
    document.body.classList.add('travado');
    setTimeout(() => $('.janela-fechar')?.focus(), 50);
}

function mostrarPeca404() {
    pecaAberta = null;
    $('#peca-conteudo').innerHTML = `
        <button class="janela-fechar" type="button" data-fechar aria-label="Fechar">${icones.fechar}</button>
        <div class="peca-404">
            <div class="vitrine-vazia" aria-hidden="true"><span class="luz"></span><span class="pedestal"></span></div>
            <div>
                <p class="rotulo">Peça secreta nº 404</p>
                <h2 id="peca-nome">A Peça Invisível</h2>
                <p>Foi impressa com um filamento tão transparente que nem a gente consegue achar. Talvez ela tenha saído do portfólio — ou ainda esteja na mesa da impressora.</p>
                <div class="peca-acoes">
                    <button type="button" class="botao botao-ouro" data-fechar>Ver as peças que existem</button>
                    <a class="botao botao-contorno" href="${linkWhats('Olá, Gallad 3D! Procurei uma peça no site e não encontrei. Podem me ajudar?')}" target="_blank" rel="noopener">${icones.whats} Perguntar no WhatsApp</a>
                </div>
            </div>
        </div>`;
    $('#janela-peca').hidden = false;
    document.body.classList.add('travado');
}

function limparVisuais() {
    if (visor) { visor.destruir(); visor = null; }
    if (carrossel) { carrossel.destruir(); carrossel = null; }
    if (giro) { giro.destruir(); giro = null; }
    if (foto3d) { foto3d.destruir(); foto3d = null; }
}
let giro = null, foto3d = null;

function fecharPeca() {
    if ($('#janela-peca').hidden) return;
    limparVisuais();
    pecaAberta = null;
    $('#janela-peca').hidden = true;
    document.body.classList.remove('travado');
    if (location.hash.startsWith('#peca/')) {
        if (abriuPorHash) history.back();
        else history.replaceState(null, '', '#pecas');
    }
    abriuPorHash = false;
}

function precoEscolhido(p) {
    const v = escolha.tipo ? (p.precos || {})[escolha.tipo] : null;
    return typeof v === 'number' ? v : null;
}

function mensagemPeca(p) {
    const tipo = tipoPorId(escolha.tipo);
    const cor = escolha.cor && corPorId(escolha.cor);
    const preco = precoEscolhido(p);
    return [
        `Olá, Gallad 3D! Tenho interesse nesta peça:`,
        `• ${p.nome}`,
        tipo && opcao(p, 'filamento') ? `• Filamento: ${tipo.nome}` : null,
        cor ? `• Cor: ${cor.nome}` : (podeEscolherCor(p) ? null : (p.escolhaCor === false ? '• Cores como na foto' : '• Cor: a combinar')),
        escolha.pers ? `• Personalização: ${escolha.pers}` : null,
        opcao(p, 'quantidade') ? `• Quantidade: ${escolha.qtd}` : null,
        preco !== null && opcao(p, 'preco') ? `• Preço no site: ${moeda(preco)} cada` : null,
        ``,
        `${location.origin}/p/${p.id}`
    ].filter(l => l !== null).join('\n');
}

function corAtualParaVisor() {
    const cor = escolha.cor && corPorId(escolha.cor);
    const tipo = tipoPorId(escolha.tipo);
    const padrao = tipo ? (coresDoTipo(tipo.id)[0] || {}).hex : null;
    return { hex: cor ? cor.hex : (padrao || '#d9ab4f'), acabamento: tipo ? tipo.visual : 'fosco' };
}

async function mostrarModelo3D(p) {
    const caixa = $('#area-visual');
    limparVisuais();
    caixa.innerHTML = '<div class="visor-3d" id="visor-3d"><div class="visor-carregando"><span class="girador"></span><span id="visor-status">Carregando modelo 3D…</span></div></div><p class="giro3d-dica">↻ Arraste para girar · pinça ou roda do mouse para zoom</p>';
    try {
        moduloVisor = moduloVisor || await import('/js/visor3d.min.js?v=7');
        if (!moduloVisor.suportaWebGL()) throw new Error('Seu navegador não mostra modelos 3D. Veja as fotos.');
        const buf = await moduloVisor.baixarModelo(p.modelo);
        if (pecaAberta !== p || !$('#visor-3d')) return;
        const geo = moduloVisor.decodificar(buf);
        const { hex, acabamento } = corAtualParaVisor();
        $('#visor-3d').innerHTML = '';
        visor = moduloVisor.criarVisor($('#visor-3d'), geo, { cor: hex, acabamento });
    } catch (e) {
        if ($('#visor-status')) $('#visor-status').textContent = e.message || 'Não foi possível carregar o modelo 3D.';
    }
}

function mostrarFotos3D(p) {
    limparVisuais();
    carrossel = criarCarrossel3D($('#area-visual'), p.fotos || [], p.nome);
}

function mostrarGiro(p) {
    limparVisuais();
    giro = criarGiro($('#area-visual'), p);
}

// Foto 3D: a foto ganha volume e balança em 3D (arraste para girar)
async function mostrarFoto3D(p, k = 0) {
    limparVisuais();
    const caixa = $('#area-visual');
    const fotos = p.fotos || [];
    caixa.innerHTML = `<div class="foto3d" id="foto3d"><div class="visor-carregando"><span class="girador"></span><span id="visor-status">Montando a foto em 3D…</span></div></div>
        ${fotos.length > 1 ? `<div class="foto3d-miniaturas">${fotos.map((f, i) => `<button type="button" data-foto3d="${i}" class="${i === k ? 'ativo' : ''}" aria-label="Foto ${i + 1}"><img src="${urlMini(f)}" alt=""></button>`).join('')}</div>` : ''}
        <p class="giro3d-dica">↔ Arraste para ver a foto em relevo 3D</p>`;
    $$('[data-foto3d]', caixa).forEach(b => b.addEventListener('click', () => mostrarFoto3D(p, Number(b.dataset.foto3d))));
    try {
        moduloVisor = moduloVisor || await import('/js/visor3d.min.js?v=7');
        if (!moduloVisor.suportaWebGL()) throw new Error('webgl');
        if (pecaAberta !== p || !$('#foto3d')) return;
        const usarRecorte = k === 0 && p.recorte;
        const f = await moduloVisor.criarFoto3D($('#foto3d'), urlImg(usarRecorte ? p.recorte : fotos[k]), { recorte: Boolean(usarRecorte), costas: k === 0 && p.fotoCostas ? urlImg(p.fotoCostas) : null });
        if (pecaAberta !== p || !$('#foto3d')) { f.destruir(); return; }
        $('#foto3d .visor-carregando')?.remove();
        foto3d = f;
        if (f.volta) { const d = $('#area-visual .giro3d-dica'); if (d) d.textContent = '↻ Arraste para girar e ver a frente e as costas'; }
    } catch {
        mostrarFotos3D(p);
    }
}

function renderPeca(p) {
    const cat = catPorId(p.categoriaId);
    const tipos = tiposDaPeca(p);
    const temModelo = Boolean(p.modelo) && vis('modelo3d');
    const temGiro = (p.giro || []).length > 3 && vis('giro');
    const temFotos = (p.fotos || []).length > 0;
    const temFoto3d = temFotos && vis('foto3d');
    const mostraFilamento = opcao(p, 'filamento');
    const abas = [
        temGiro && ['giro', icones.giro, 'Giro 360°'],
        temModelo && ['modelo', icones.cubo, 'Modelo 3D'],
        temFoto3d && ['foto3d', icones.relevo, 'Foto 3D'],
        ['fotos', icones.fotos, temFotos ? 'Fotos' : 'Fotos 3D']
    ].filter(Boolean);
    const primeira = abas[0][0];
    const ficha = [['Disponibilidade', DISP[p.disponibilidade] && DISP[p.disponibilidade][0]], ['Prazo', p.prazo], ['Material', p.material], ['Tamanho', p.dimensoes], ['Categoria', cat && cat.nome]].filter(([, v]) => v);

    $('#peca-conteudo').innerHTML = `
        <button class="janela-fechar" type="button" data-fechar aria-label="Fechar">${icones.fechar}</button>
        <div class="peca-detalhe">
            <div class="galeria galeria-3d">
                <div class="abas-visual" role="tablist">
                    ${abas.map(([k, ic, nome]) => `<button type="button" role="tab" data-visual="${k}" class="${k === primeira ? 'ativo' : ''}" aria-selected="${k === primeira}">${ic} ${nome}</button>`).join('')}
                </div>
                <div id="area-visual" class="area-visual"></div>
            </div>
            <div class="peca-conteudo">
                <div>
                    ${cat ? `<p class="rotulo">${esc(cat.nome)}</p>` : ''}
                    <h2 id="peca-nome">${esc(p.nome)}</h2>
                </div>
                <div id="preco-peca" ${opcao(p, 'preco') ? '' : 'hidden'}></div>
                ${p.descricao ? `<p class="peca-descricao">${esc(p.descricao)}</p>` : ''}
                ${tipos.length ? `
                    <div ${mostraFilamento ? '' : 'hidden'}>
                        <div class="titulo-pequeno"><span>1. Escolha o filamento</span></div>
                        <div class="escolha-tipos" role="radiogroup" aria-label="Filamento">
                            ${tipos.map(t => { const v = (p.precos || {})[t.id]; return `
                                <button type="button" role="radio" class="op-tipo" data-escolher-tipo="${esc(t.id)}" aria-checked="false">
                                    <strong>${esc(t.nome)}</strong>
                                    ${opcao(p, 'preco') ? `<span>${typeof v === 'number' ? moeda(v) : 'Sob consulta'}</span>` : ''}
                                    <small>${esc(VISUAL_NOME[t.visual] || '')}</small>
                                </button>`; }).join('')}
                        </div>
                        <p class="tipo-info" id="tipo-info"></p>
                    </div>
                    <div id="bloco-cores"></div>` : ''}
                ${p.personalizavel && vis('personalizacao') ? `
                    <div class="campo campo-personalizar">
                        <label for="campo-pers">Personalização (nome, frase…)</label>
                        <input id="campo-pers" maxlength="80" placeholder="Ex.: Maria">
                    </div>` : ''}
                <div ${opcao(p, 'quantidade') ? '' : 'hidden'}>
                    <div class="titulo-pequeno"><span>Quantidade</span></div>
                    <div class="quantidade">
                        <button type="button" data-qtd="-1" aria-label="Diminuir">−</button>
                        <span id="qtd" aria-live="polite">1</span>
                        <button type="button" data-qtd="1" aria-label="Aumentar">+</button>
                    </div>
                </div>
                ${ficha.length && vis('ficha') ? `<div class="ficha">${ficha.map(([k, v]) => `<div><small>${k}</small><span>${esc(v)}</span></div>`).join('')}</div>` : ''}
                <div class="peca-acoes">
                    ${precisaCadastro('pedir') ? `
                    <a class="botao botao-whats botao-largo" id="btn-pedir" href="${urlCadastro('/#peca/' + p.id)}" data-cadastro ${vis('botaoWhats') ? '' : 'hidden'}>${icones.whats} Criar conta grátis e pedir</a>
                    <p class="nota-cadastro" ${vis('botaoWhats') ? '' : 'hidden'}>Leva 1 minuto e você volta direto para esta peça. Já tem conta? <a href="${'/entrar?voltar=' + encodeURIComponent('/#peca/' + p.id)}">Entrar</a></p>` : `
                    <a class="botao botao-whats botao-largo" id="btn-pedir" href="#" target="_blank" rel="noopener" ${vis('botaoWhats') ? '' : 'hidden'}>${icones.whats} Pedir pelo WhatsApp</a>`}
                    <button type="button" class="botao botao-contorno botao-largo" id="btn-orcar" ${vis('botaoOrcamento') && vis('sobMedida') ? '' : 'hidden'}>Pedir orçamento pelo site</button>
                    <button type="button" class="botao botao-texto" id="btn-compartilhar" ${opcao(p, 'compartilhar') ? '' : 'hidden'}>${icones.compartilhar} Compartilhar esta peça</button>
                </div>
            </div>
        </div>`;

    const caixa = $('#peca-conteudo');
    caixa.scrollTop = 0;

    const atualizar = () => {
        const tipo = tipoPorId(escolha.tipo);
        const preco = precoEscolhido(p);
        const m = menorPreco(p);
        $('#preco-peca').innerHTML = preco !== null
            ? `<span class="peca-preco-grande">${moeda(preco)}<small>${tipo ? 'em ' + esc(tipo.nome) : ''}</small></span>`
            : (m ? `<span class="peca-preco-grande"><small>a partir de</small>${moeda(m.min)}</span>` : '<span class="peca-preco-grande consulta">Sob consulta</span>');
        $$('[data-escolher-tipo]', caixa).forEach(b => { const on = b.dataset.escolherTipo === escolha.tipo; b.classList.toggle('ativo', on); b.setAttribute('aria-checked', on); });
        if ($('#tipo-info')) $('#tipo-info').textContent = tipo && tipo.descricao ? tipo.descricao : '';
        const cores = tipo && podeEscolherCor(p) ? coresDoTipo(tipo.id) : [];
        const notaCor = p.escolhaCor === false
            ? '<p class="nota-cor">🎨 Esta peça é feita com as cores da foto.</p>'
            : '<p class="nota-cor">🎨 A cor é combinada com você no atendimento pelo WhatsApp.</p>';
        if ($('#bloco-cores')) $('#bloco-cores').innerHTML = !podeEscolherCor(p) || !cores.length ? notaCor : `
            <div class="titulo-pequeno"><span>${mostraFilamento ? '2. ' : ''}Escolha a cor</span><em id="cor-escolhida">${escolha.cor && corPorId(escolha.cor) ? esc(corPorId(escolha.cor).nome) : 'Toque em uma cor'}</em></div>
            <div class="escolha-cores">${cores.map(c => `<button type="button" class="bolinha ${tipo.visual} ${escolha.cor === c.id ? 'ativo' : ''}" data-escolher-cor="${esc(c.id)}" style="background:${fundoCor(c)}" title="${esc(c.nome)}" aria-label="${esc(c.nome)}" aria-pressed="${escolha.cor === c.id}"></button>`).join('')}</div>`;
        $$('[data-escolher-cor]', caixa).forEach(b => b.addEventListener('click', () => { escolha.cor = b.dataset.escolherCor; atualizar(); }));
        if (!$('#btn-pedir').hasAttribute('data-cadastro')) $('#btn-pedir').href = linkWhats(mensagemPeca(p));
        if (visor) { const v = corAtualParaVisor(); visor.definirMaterial(v.hex, v.acabamento); }
    };

    $$('[data-escolher-tipo]', caixa).forEach(b => b.addEventListener('click', () => {
        escolha.tipo = b.dataset.escolherTipo;
        if (escolha.cor && (corPorId(escolha.cor) || {}).tipoId !== escolha.tipo) escolha.cor = null;
        atualizar();
    }));
    $$('[data-qtd]', caixa).forEach(b => b.addEventListener('click', () => {
        escolha.qtd = Math.max(1, Math.min(999, escolha.qtd + Number(b.dataset.qtd)));
        $('#qtd').textContent = escolha.qtd;
        if (!$('#btn-pedir').hasAttribute('data-cadastro')) $('#btn-pedir').href = linkWhats(mensagemPeca(p));
    }));
    $('#campo-pers', caixa)?.addEventListener('input', (e) => { escolha.pers = e.target.value.trim(); if (!$('#btn-pedir').hasAttribute('data-cadastro')) $('#btn-pedir').href = linkWhats(mensagemPeca(p)); });

    $$('[data-visual]', caixa).forEach(b => b.addEventListener('click', () => {
        $$('[data-visual]', caixa).forEach(x => { x.classList.toggle('ativo', x === b); x.setAttribute('aria-selected', x === b); });
        ({ modelo: mostrarModelo3D, giro: mostrarGiro, foto3d: mostrarFoto3D, fotos: mostrarFotos3D })[b.dataset.visual](p);
    }));

    $('#btn-orcar').addEventListener('click', () => {
        const tipo = tipoPorId(escolha.tipo);
        estado.orcPeca = { id: p.id, nome: p.nome, foto: p.fotos && p.fotos[0], filamento: tipo ? tipo.nome : '', cor: escolha.cor && corPorId(escolha.cor) ? corPorId(escolha.cor).nome : (p.escolhaCor === false ? 'Cores como na foto' : ''), pers: escolha.pers, qtd: escolha.qtd };
        renderOrcPeca();
        fecharPeca();
        setTimeout(() => { $('#sob-medida').scrollIntoView({ behavior: 'smooth' }); setTimeout(() => $('#orc-desc')?.focus({ preventScroll: true }), 600); }, 80);
    });
    $('#btn-compartilhar').addEventListener('click', async () => {
        const url = `${location.origin}/p/${p.id}`;
        try {
            if (navigator.share) await navigator.share({ title: `${p.nome} — Gallad 3D`, url });
            else { await navigator.clipboard.writeText(url); toast('Link copiado!'); }
        } catch { /* cancelado */ }
    });

    atualizar();
    ({ modelo: mostrarModelo3D, giro: mostrarGiro, foto3d: mostrarFoto3D, fotos: mostrarFotos3D })[primeira](p);
}

function iniciarJanela() {
    document.addEventListener('click', (e) => {
        const card = e.target.closest('[data-peca]');
        if (card) { abrirPeca(card.dataset.peca); return; }
        if (e.target.closest('[data-fechar]')) fecharPeca();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') fecharPeca();
        if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-peca]')) { e.preventDefault(); abrirPeca(e.target.dataset.peca); }
    });
    window.addEventListener('hashchange', lerHash);
}

function lerHash() {
    const m = location.hash.match(/^#peca\/(.+)$/);
    if (m) abrirPeca(decodeURIComponent(m[1]), { viaHash: true });
    else if (!$('#janela-peca').hidden) { abriuPorHash = false; fecharPeca(); }
}

// ══════════ Orçamento ══════════

let imagemOrc = null;

function renderOrcPeca() {
    const o = estado.orcPeca;
    $('#orc-peca-bloco').hidden = !o;
    if (!o) return;
    const detalhes = [o.filamento, o.cor, o.pers && `Personalização: ${o.pers}`].filter(Boolean).join(' · ');
    $('#orc-peca').innerHTML = `
        ${o.foto ? `<img src="${urlMini(o.foto)}" alt="">` : '<span class="mini"></span>'}
        <div><strong>${esc(o.nome)}</strong><small>${esc(detalhes || 'Filamento e cor a combinar')}</small></div>
        <button type="button" aria-label="Remover peça escolhida" id="orc-tirar-peca">×</button>`;
    if (o.qtd > 1) $('#orc-qtd').value = o.qtd;
    $('#orc-tirar-peca').addEventListener('click', () => { estado.orcPeca = null; renderOrcPeca(); });
}

function comprimir(arquivo, max = 1280, limite = 850 * 1024) {
    return new Promise((ok, falha) => {
        const url = URL.createObjectURL(arquivo);
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(url);
            const e = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
            const c = document.createElement('canvas');
            c.width = Math.round(img.naturalWidth * e); c.height = Math.round(img.naturalHeight * e);
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
            ctx.drawImage(img, 0, 0, c.width, c.height);
            let q = .85, d = c.toDataURL('image/jpeg', q);
            while (d.length > limite && q > .4) { q -= .1; d = c.toDataURL('image/jpeg', q); }
            ok(d);
        };
        img.onerror = () => { URL.revokeObjectURL(url); falha(new Error('Não foi possível abrir essa imagem')); };
        img.src = url;
    });
}

function iniciarOrcamento() {
    const form = $('#form-orcamento');
    const erro = $('#orc-erro');

    $('#orc-imagem').addEventListener('change', async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        try {
            imagemOrc = await comprimir(f);
            $('#orc-upload').innerHTML = `<img src="${imagemOrc}" alt=""><span>Imagem escolhida · toque para trocar</span>`;
        } catch (err) { erro.textContent = err.message; }
    });
    form.addEventListener('input', () => { erro.textContent = ''; });

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        erro.textContent = '';
        const desc = $('#orc-desc');
        const o = estado.orcPeca;
        if (!desc.value.trim() && !o) { erro.textContent = 'Conte o que você precisa.'; desc.focus(); return; }
        const descricao = (desc.value.trim() || `Quero a peça "${o.nome}".`) + (o && o.pers ? `\nPersonalização: ${o.pers}` : '');
        const corpo = {
            descricao, quantidade: $('#orc-qtd').value.trim(), link: $('#orc-link').value.trim(),
            pecaId: o ? o.id : null, pecaNome: o ? o.nome : '', filamento: o ? o.filamento : '', cor: o && o.cor ? o.cor : '',
            imagem: imagemOrc, tempo: Math.round(performance.now() - inicioPagina), site: form.site.value
        };
        const btn = $('#orc-enviar');
        btn.disabled = true; btn.textContent = 'Enviando…';
        try {
            await api('POST', '/conta/orcamentos', corpo);
            const msg = [
                `Olá, Gallad 3D! Sou ${estado.usuario.nome} e acabei de pedir um orçamento pelo site.`,
                corpo.pecaNome ? `Peça: ${corpo.pecaNome}${corpo.filamento ? ` · ${corpo.filamento}` : ''}${corpo.cor ? ` · ${corpo.cor}` : ''}` : null,
                corpo.quantidade ? `Quantidade: ${corpo.quantidade}` : null,
                `Pedido: ${corpo.descricao}`
            ].filter(Boolean).join('\n');
            $('#orc-continuar').href = linkWhats(msg);
            form.hidden = true;
            $('#orc-sucesso').hidden = false;
            $('#orc-sucesso').scrollIntoView({ behavior: 'smooth', block: 'center' });
        } catch (err) {
            if (err.status === 401) { location.href = '/entrar?voltar=' + encodeURIComponent('/#sob-medida'); return; }
            erro.innerHTML = `${esc(err.message)} Se preferir, <a href="${linkWhats(estado.config.mensagemWhatsapp)}" target="_blank" rel="noopener" style="text-decoration:underline">chame no WhatsApp</a>.`;
        }
        btn.disabled = false; btn.textContent = 'Enviar pedido de orçamento';
    });

    $('#orc-novo').addEventListener('click', () => {
        form.reset();
        imagemOrc = null;
        estado.orcPeca = null;
        renderOrcPeca();
        $('#orc-upload').innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3M12 4v12M7 9l5-5 5 5"/></svg><span>Toque para escolher uma imagem</span>`;
        $('#orc-sucesso').hidden = true;
        form.hidden = false;
    });
    $('#orc-sucesso').insertAdjacentHTML('beforeend', '<a href="/conta#pedidos" class="botao botao-texto">Acompanhar em “Minha conta”</a>');
}

// ══════════ Cabeçalho, menu e animação ══════════

function iniciarTopo() {
    const topo = $('#topo');
    const botao = $('#botao-menu'), menu = $('#menu');
    let ultimoY = scrollY, pendente = false;
    const rolar = () => {
        pendente = false;
        const y = scrollY;
        topo.classList.toggle('rolou', y > 20);
        document.body.classList.toggle('rolou-muito', y > innerHeight * 4.5);
        // Some ao descer e volta ao subir (fica sempre visível no começo da página e com o menu aberto)
        const dy = y - ultimoY;
        if (y < 140 || menu.classList.contains('aberto') || topo.contains(document.activeElement)) topo.classList.remove('escondido');
        else if (dy > 6) topo.classList.add('escondido');
        else if (dy < -6) topo.classList.remove('escondido');
        if (Math.abs(dy) > 6) ultimoY = y;
    };
    addEventListener('scroll', () => { if (!pendente) { pendente = true; requestAnimationFrame(rolar); } }, { passive: true });
    topo.addEventListener('focusin', () => topo.classList.remove('escondido'));
    rolar();
    const irAoTopo = (e) => {
        if (e) e.preventDefault();
        scrollTo({ top: 0, behavior: reduzMovimento ? 'auto' : 'smooth' });
        history.replaceState(null, '', location.pathname + location.search);
    };
    $('#marca').addEventListener('click', irAoTopo);
    const rt = $('#rodape-topo');
    if (rt) rt.addEventListener('click', () => { irAoTopo(); $('#marca').focus({ preventScroll: true }); });
    const alternar = (abrir) => { menu.classList.toggle('aberto', abrir); botao.setAttribute('aria-expanded', abrir); botao.setAttribute('aria-label', abrir ? 'Fechar menu' : 'Abrir menu'); };
    botao.addEventListener('click', () => alternar(!menu.classList.contains('aberto')));
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) alternar(false); });
}

// ══════════ Abertura cinematográfica: a peça é "impressa" conforme a rolagem ══════════

const suave = (x) => x * x * (3 - 2 * x);
const limitar = (x) => Math.max(0, Math.min(1, x));
function janelaCena(p, a, b, c, d) {
    if (p <= a || p >= d) return 0;
    if (p < b) return suave((p - a) / (b - a));
    if (p <= c) return 1;
    return 1 - suave((p - c) / (d - c));
}

function pecaDaAbertura() {
    const comRecorte = estado.pecas.filter(p => p.recorte);
    return estado.pecas.find(p => p.id === estado.config.heroPecaId && (p.recorte || (p.fotos || []).length))
        || comRecorte.find(p => p.destaque) || comRecorte[0]
        || estado.pecas.find(p => (p.fotos || []).length) || null;
}

function iniciarCine() {
    const sec = $('#inicio');
    const palco = $('.cine-palco', sec);
    const p = pecaDaAbertura();
    const real = $('#cine-real'), fatias = $('#cine-fatias');
    if (p) {
        const url = p.recorte ? urlImg(p.recorte) : urlImg(p.fotos[0]);
        real.src = url;
        real.alt = p.nome;
        $('#cine-peca').classList.toggle('sem-recorte', !p.recorte);
        if (p.recorte) { fatias.style.webkitMaskImage = fatias.style.maskImage = `url("${url}")`; }
        corDaImagem(url).then(c => { if (c) palco.style.setProperty('--cine-cor', `rgb(${c.join(',')})`); });
        $('#cine-peca').addEventListener('click', () => abrirPeca(p.id));
        $('#cine-peca').style.cursor = 'pointer';
    } else {
        $('#cine-peca').hidden = true;
    }
    // Partículas douradas
    $('#cine-particulas').innerHTML = Array.from({ length: 18 }, (_, i) => `<i style="--x:${(i * 53) % 100}%;--d:${6 + (i % 5) * 1.7}s;--t:${-(i * 0.9)}s;--s:${1 + (i % 3)}px"></i>`).join('');

    if (reduzMovimento) { sec.classList.add('cine-estatico'); return; }
    const cenas = $$('[data-cena]', palco).reduce((o, el) => { o[el.dataset.cena] = el; return o; }, {});
    const camada = $('#cine-camada'), altura = $('#cine-altura'), nivel = $('#cine-regua-nivel'), bico = $('#cine-bico');
    const TOTAL = 1240;
    let pendente = false;
    const desenhar = () => {
        pendente = false;
        const r = sec.getBoundingClientRect();
        const curso = sec.offsetHeight - innerHeight;
        if (r.bottom < 0 || r.top > innerHeight) return;
        const prog = limitar(-r.top / Math.max(1, curso));
        const vis = {
            intro: janelaCena(prog, -1, -1, 0.08, 0.18),
            ideia: janelaCena(prog, 0.14, 0.22, 0.33, 0.41),
            camadas: janelaCena(prog, 0.38, 0.46, 0.66, 0.74),
            final: janelaCena(prog, 0.72, 0.8, 2, 3)
        };
        for (const [k, el] of Object.entries(cenas)) {
            el.style.opacity = vis[k].toFixed(3);
            el.style.transform = `translateY(${((1 - vis[k]) * 24).toFixed(1)}px)`;
            el.style.visibility = vis[k] > 0.01 ? 'visible' : 'hidden';
            el.style.pointerEvents = vis[k] > 0.6 ? 'auto' : 'none';
        }
        const revela = limitar((prog - 0.36) / 0.36);
        const aparece = limitar((prog - 0.1) / 0.12);
        palco.style.setProperty('--aparece', aparece.toFixed(3));
        palco.style.setProperty('--revela', revela.toFixed(4));
        palco.style.setProperty('--fatias', (aparece * (1 - limitar((prog - 0.7) / 0.1))).toFixed(3));
        palco.style.setProperty('--final', limitar((prog - 0.72) / 0.12).toFixed(3));
        palco.style.setProperty('--prog', prog.toFixed(4));
        real.style.clipPath = `inset(${((1 - revela) * 100).toFixed(2)}% -10% -10% -10%)`;
        bico.style.top = `${((1 - revela) * 100).toFixed(2)}%`;
        bico.style.opacity = revela > 0.005 && revela < 0.995 ? 1 : 0;
        const n = Math.round(revela * TOTAL);
        camada.textContent = n.toLocaleString('pt-BR');
        altura.textContent = (n * 0.2).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
        nivel.style.transform = `scaleY(${revela.toFixed(4)})`;
        $('#cine-rolar').style.opacity = (1 - limitar(prog / 0.06)).toFixed(3);
    };
    const pedir = () => { if (!pendente) { pendente = true; requestAnimationFrame(desenhar); } };
    addEventListener('scroll', pedir, { passive: true });
    addEventListener('resize', pedir);
    desenhar();
}

// ══════════ Tela de carregamento ══════════

const carregador = {
    inicio: performance.now(),
    primeira: (() => { try { return !sessionStorage.getItem('gallad-visto'); } catch { return true; } })(),
    iniciar() {
        const el = $('#carregador');
        if (!this.primeira || reduzMovimento) { el.remove(); return; }
        el.classList.add('ativo');
        document.body.classList.add('carregando');
        let f = 0;
        const barra = $('#carregador-barra');
        const textos = ['Aquecendo o bico…', 'Nivelando a mesa…', 'Fatiando as camadas…', 'Quase pronto…'];
        this.t = setInterval(() => {
            f = Math.min(0.92, f + (0.95 - f) * 0.12);
            barra.style.transform = `scaleX(${f})`;
            $('.carregador-texto').textContent = textos[Math.min(textos.length - 1, Math.floor(f * 4.3))];
        }, 120);
        this.limite = setTimeout(() => this.fechar(), 4500);
    },
    fechar() {
        const el = $('#carregador');
        if (!el) return;
        clearInterval(this.t); clearTimeout(this.limite);
        const espera = Math.max(0, 900 - (performance.now() - this.inicio));
        setTimeout(() => {
            $('#carregador-barra').style.transform = 'scaleX(1)';
            el.classList.add('saindo');
            document.body.classList.remove('carregando');
            try { sessionStorage.setItem('gallad-visto', '1'); } catch { /* ok */ }
            setTimeout(() => el.remove(), 900);
        }, espera);
    }
};

function mostrarPortao(config) {
    estado.config = { ...estado.config, ...config };
    $('#principal').hidden = true;
    $('#rodape').hidden = true;
    $('.whats-flutuante').hidden = false;
    $('#portao').hidden = false;
    $('#menu').hidden = true;
    $('#botao-menu').hidden = true;
    aplicarConfig();
}

// ══════════ Início ══════════

async function iniciar() {
    iniciarTopo();
    iniciarFiltros();
    iniciarJanela();
    iniciarOrcamento();
    iniciarTilt();
    iniciarDetalhesSuaves();
    iniciarRevelar();
    iniciarVitrine();
    iniciarOcasioes();
    iniciarGiroCartoes();
    carregador.iniciar();

    const [rSite, rEu] = await Promise.allSettled([
        fetch('/api/site', { credentials: 'same-origin' }).then(async r => ({ status: r.status, dados: await r.json().catch(() => ({})) })),
        fetch('/api/conta/eu', { credentials: 'same-origin' }).then(async r => r.ok ? (await r.json()).usuario : null)
    ]);
    estado.usuario = rEu.status === 'fulfilled' ? rEu.value : null;

    if (rSite.status !== 'fulfilled' || (rSite.value.status !== 200 && rSite.value.status !== 401)) {
        $('#grade-pecas').innerHTML = '<div class="vazio"><strong>Não foi possível carregar as peças.</strong>Atualize a página em instantes.</div>';
        carregador.fechar();
        return;
    }
    if (rSite.value.status === 401) { mostrarPortao(rSite.value.dados.config || {}); carregador.fechar(); return; }

    Object.assign(estado, rSite.value.dados);
    if (!vis('carregador')) carregador.fechar();
    aplicarConfig();
    aplicarVisibilidade();
    aplicarUsuario();
    renderFaixa();
    renderPassos();
    if (vis('abertura')) iniciarCine();
    renderDestaques();
    renderFiltros();
    renderGrade();
    if (vis('ocasioes')) renderOcasioes();
    if (vis('filamentos')) renderFilamentos();
    if (podeEscolherCor({})) $('#pecas-sub').textContent = 'Escolha o filamento e a cor de cada peça. Toque para girar em 3D e ver os detalhes.';
    const imgCine = $('#cine-real');
    if (imgCine.src && !imgCine.complete) { imgCine.addEventListener('load', () => carregador.fechar(), { once: true }); imgCine.addEventListener('error', () => carregador.fechar(), { once: true }); }
    else carregador.fechar();
    renderDepoimentos();
    renderFaq();
    aplicarVisibilidade();
    lerHash();
    if (location.hash === '#sob-medida') setTimeout(() => $('#sob-medida').scrollIntoView(), 100);
}

document.addEventListener('DOMContentLoaded', iniciar);
