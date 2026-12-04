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
    fotos: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="m21 16-5-5L5 19"/></svg>'
};

// ══════════ Utilitários ══════════

function esc(v) {
    if (v === null || v === undefined) return '';
    return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
const normalizar = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const urlImg = (id) => '/api/imagens/' + encodeURIComponent(id);
const urlMini = (id) => urlImg(id) + '/m';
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

function aplicarConfig() {
    const c = estado.config;
    $$('[data-cfg]').forEach(el => { const v = c[el.dataset.cfg]; if (v) el.textContent = v; });
    $$('[data-whats]').forEach(a => { a.href = linkWhats(c.mensagemWhatsapp); a.target = '_blank'; a.rel = 'noopener'; });
    const paragrafos = String(c.sobreTexto || '').split(/\n\s*\n/).filter(Boolean);
    if ($('#sobre-texto')) $('#sobre-texto').innerHTML = paragrafos.map(p => `<p>${esc(p)}</p>`).join('');
    if (c.logoId) $$('.logo-topo, .logo-rodape').forEach(img => { img.src = urlImg(c.logoId); });

    const botoes = [`<a class="botao botao-ouro" href="${linkWhats(c.mensagemWhatsapp)}" target="_blank" rel="noopener">${icones.whats} Chamar no WhatsApp</a>`];
    if (c.instagram) botoes.push(`<a class="botao botao-contorno" href="https://instagram.com/${encodeURIComponent(c.instagram)}" target="_blank" rel="noopener">${icones.insta} @${esc(c.instagram)}</a>`);
    if (c.email) botoes.push(`<a class="botao botao-contorno" href="mailto:${esc(c.email)}">${icones.email} E-mail</a>`);
    if ($('#contato-botoes')) $('#contato-botoes').innerHTML = botoes.join('');
    $('#ano').textContent = new Date().getFullYear();
}

function aplicarUsuario() {
    const u = estado.usuario;
    const btn = $('#btn-conta');
    if (u) {
        btn.textContent = u.papel === 'admin' ? 'Painel' : `Olá, ${u.nome.split(' ')[0]}`;
        btn.href = u.papel === 'admin' ? '/admin' : '/conta';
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
            <div class="caracs">${barras('Durabilidade', t.durabilidade)}${barras('Brilho', t.brilho)}${barras('Transparência', t.transparencia)}${barras('Resistência ao calor', t.resistencia)}</div>
            ${cores.length ? `<div class="tipo-cores">${cores.map(c => `<span class="amostra ${t.visual}" style="background:${fundoCor(c)}" title="${esc(c.nome)}"><em>${esc(c.nome)}</em></span>`).join('')}</div>` : '<p class="tipo-desc">Cores sob consulta.</p>'}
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
    const cores = tiposDaPeca(p).flatMap(t => coresDoTipo(t.id));
    const foto = p.fotos && p.fotos[0]
        ? `<img src="${urlMini(p.fotos[0])}" alt="${esc(p.nome)}" loading="lazy" decoding="async">`
        : `<div class="sem-foto"><img src="/img/gd.webp" alt="" class="sem-foto-gd" loading="lazy"><small>${esc(cat ? cat.nome : 'Gallad 3D')}</small></div>`;
    const mostrar = cores.slice(0, 6);
    return `
        <article class="peca" data-peca="${esc(p.id)}" tabindex="0" role="button" aria-label="${esc(p.nome)}">
            <div class="peca-foto tilt">
                ${foto}
                <span class="brilho-3d" aria-hidden="true"></span>
                <div class="selos">
                    ${p.modelo ? '<span class="selo selo-3d">3D 360°</span>' : ''}
                    ${DISP[p.disponibilidade] ? `<span class="selo ${DISP[p.disponibilidade][1]}">${DISP[p.disponibilidade][0]}</span>` : ''}
                    ${p.personalizavel ? '<span class="selo">Personalizável</span>' : ''}
                </div>
                ${p.fotos && p.fotos.length > 1 ? `<span class="qtd-fotos">${p.fotos.length} fotos</span>` : ''}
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

function renderDestaques() {
    const d = estado.pecas.filter(p => p.destaque);
    $('#destaques-secao').hidden = d.length < 2;
    $('#destaques').innerHTML = d.map(cardPeca).join('');
}

function renderFiltros() {
    const f = estado.filtro;
    const contar = (id) => estado.pecas.filter(p => p.categoriaId === id).length;
    const cats = estado.categorias.filter(c => contar(c.id) > 0);
    $('#filtro-categorias').innerHTML =
        `<button type="button" class="chip ${f.cat === 'todas' ? 'ativo' : ''}" data-cat="todas" aria-pressed="${f.cat === 'todas'}">Todas <span class="n">${estado.pecas.length}</span></button>` +
        cats.map(c => `<button type="button" class="chip ${f.cat === c.id ? 'ativo' : ''}" data-cat="${esc(c.id)}" aria-pressed="${f.cat === c.id}">${esc(c.nome)} <span class="n">${contar(c.id)}</span></button>`).join('');

    const tipos = estado.filamentos.filter(t => estado.pecas.some(p => (p.tipos || []).includes(t.id)));
    $('#filtro-cores-bloco').hidden = tipos.length < 2;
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

// ══════════ Janela da peça ══════════

let abriuPorHash = false;
let escolha = { tipo: null, cor: null, qtd: 1, pers: '' };
let visor = null, carrossel = null, pecaAberta = null;
let moduloVisor = null;

function abrirPeca(id, { viaHash = false } = {}) {
    const p = estado.pecas.find(x => x.id === id);
    if (!p) return;
    if (!viaHash) { abriuPorHash = true; location.hash = 'peca/' + id; return; }
    const tipos = tiposDaPeca(p);
    escolha = { tipo: tipos[0] ? tipos[0].id : null, cor: null, qtd: 1, pers: '' };
    pecaAberta = p;
    renderPeca(p);
    $('#janela-peca').hidden = false;
    document.body.classList.add('travado');
    setTimeout(() => $('.janela-fechar')?.focus(), 50);
}

function limparVisuais() {
    if (visor) { visor.destruir(); visor = null; }
    if (carrossel) { carrossel.destruir(); carrossel = null; }
}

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
        tipo ? `• Filamento: ${tipo.nome}` : null,
        cor ? `• Cor: ${cor.nome}` : null,
        escolha.pers ? `• Personalização: ${escolha.pers}` : null,
        `• Quantidade: ${escolha.qtd}`,
        preco !== null ? `• Preço no site: ${moeda(preco)} cada` : null,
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
        moduloVisor = moduloVisor || await import('/js/visor3d.min.js');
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

function renderPeca(p) {
    const cat = catPorId(p.categoriaId);
    const tipos = tiposDaPeca(p);
    const temModelo = Boolean(p.modelo);
    const ficha = [['Disponibilidade', DISP[p.disponibilidade] && DISP[p.disponibilidade][0]], ['Prazo', p.prazo], ['Material', p.material], ['Tamanho', p.dimensoes], ['Categoria', cat && cat.nome]].filter(([, v]) => v);

    $('#peca-conteudo').innerHTML = `
        <button class="janela-fechar" type="button" data-fechar aria-label="Fechar">${icones.fechar}</button>
        <div class="peca-detalhe">
            <div class="galeria galeria-3d">
                <div class="abas-visual" role="tablist">
                    ${temModelo ? `<button type="button" role="tab" data-visual="modelo" class="ativo" aria-selected="true">${icones.cubo} Modelo 3D</button>` : ''}
                    <button type="button" role="tab" data-visual="fotos" class="${temModelo ? '' : 'ativo'}" aria-selected="${!temModelo}">${icones.fotos} Fotos 3D</button>
                </div>
                <div id="area-visual" class="area-visual"></div>
            </div>
            <div class="peca-conteudo">
                <div>
                    ${cat ? `<p class="rotulo">${esc(cat.nome)}</p>` : ''}
                    <h2 id="peca-nome">${esc(p.nome)}</h2>
                </div>
                <div id="preco-peca"></div>
                ${p.descricao ? `<p class="peca-descricao">${esc(p.descricao)}</p>` : ''}
                ${tipos.length ? `
                    <div>
                        <div class="titulo-pequeno"><span>1. Escolha o filamento</span></div>
                        <div class="escolha-tipos" role="radiogroup" aria-label="Filamento">
                            ${tipos.map(t => { const v = (p.precos || {})[t.id]; return `
                                <button type="button" role="radio" class="op-tipo" data-escolher-tipo="${esc(t.id)}" aria-checked="false">
                                    <strong>${esc(t.nome)}</strong>
                                    <span>${typeof v === 'number' ? moeda(v) : 'Sob consulta'}</span>
                                    <small>${esc(VISUAL_NOME[t.visual] || '')}</small>
                                </button>`; }).join('')}
                        </div>
                        <p class="tipo-info" id="tipo-info"></p>
                    </div>
                    <div id="bloco-cores"></div>` : ''}
                ${p.personalizavel ? `
                    <div class="campo campo-personalizar">
                        <label for="campo-pers">Personalização (nome, frase…)</label>
                        <input id="campo-pers" maxlength="80" placeholder="Ex.: Maria">
                    </div>` : ''}
                <div>
                    <div class="titulo-pequeno"><span>Quantidade</span></div>
                    <div class="quantidade">
                        <button type="button" data-qtd="-1" aria-label="Diminuir">−</button>
                        <span id="qtd" aria-live="polite">1</span>
                        <button type="button" data-qtd="1" aria-label="Aumentar">+</button>
                    </div>
                </div>
                ${ficha.length ? `<div class="ficha">${ficha.map(([k, v]) => `<div><small>${k}</small><span>${esc(v)}</span></div>`).join('')}</div>` : ''}
                <div class="peca-acoes">
                    <a class="botao botao-whats botao-largo" id="btn-pedir" href="#" target="_blank" rel="noopener">${icones.whats} Pedir pelo WhatsApp</a>
                    <button type="button" class="botao botao-contorno botao-largo" id="btn-orcar">Pedir orçamento pelo site</button>
                    <button type="button" class="botao botao-texto" id="btn-compartilhar">${icones.compartilhar} Compartilhar esta peça</button>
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
        const cores = tipo ? coresDoTipo(tipo.id) : [];
        if ($('#bloco-cores')) $('#bloco-cores').innerHTML = cores.length ? `
            <div class="titulo-pequeno"><span>2. Escolha a cor</span><em id="cor-escolhida">${escolha.cor && corPorId(escolha.cor) ? esc(corPorId(escolha.cor).nome) : 'Toque em uma cor'}</em></div>
            <div class="escolha-cores">${cores.map(c => `<button type="button" class="bolinha ${tipo.visual} ${escolha.cor === c.id ? 'ativo' : ''}" data-escolher-cor="${esc(c.id)}" style="background:${fundoCor(c)}" title="${esc(c.nome)}" aria-label="${esc(c.nome)}" aria-pressed="${escolha.cor === c.id}"></button>`).join('')}</div>` : '';
        $$('[data-escolher-cor]', caixa).forEach(b => b.addEventListener('click', () => { escolha.cor = b.dataset.escolherCor; atualizar(); }));
        $('#btn-pedir').href = linkWhats(mensagemPeca(p));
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
        $('#btn-pedir').href = linkWhats(mensagemPeca(p));
    }));
    $('#campo-pers', caixa)?.addEventListener('input', (e) => { escolha.pers = e.target.value.trim(); $('#btn-pedir').href = linkWhats(mensagemPeca(p)); });

    $$('[data-visual]', caixa).forEach(b => b.addEventListener('click', () => {
        $$('[data-visual]', caixa).forEach(x => { x.classList.toggle('ativo', x === b); x.setAttribute('aria-selected', x === b); });
        if (b.dataset.visual === 'modelo') mostrarModelo3D(p); else mostrarFotos3D(p);
    }));

    $('#btn-orcar').addEventListener('click', () => {
        const tipo = tipoPorId(escolha.tipo);
        estado.orcPeca = { id: p.id, nome: p.nome, foto: p.fotos && p.fotos[0], filamento: tipo ? tipo.nome : '', cor: escolha.cor && corPorId(escolha.cor).nome, pers: escolha.pers, qtd: escolha.qtd };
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
    if (temModelo) mostrarModelo3D(p); else mostrarFotos3D(p);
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
    const rolar = () => topo.classList.toggle('rolou', scrollY > 20);
    addEventListener('scroll', rolar, { passive: true });
    rolar();
    const botao = $('#botao-menu'), menu = $('#menu');
    const alternar = (abrir) => { menu.classList.toggle('aberto', abrir); botao.setAttribute('aria-expanded', abrir); botao.setAttribute('aria-label', abrir ? 'Fechar menu' : 'Abrir menu'); };
    botao.addEventListener('click', () => alternar(!menu.classList.contains('aberto')));
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) alternar(false); });
}

function animarImpressora() {
    const camadas = $('.impressora .camadas');
    const eixo = $('.impressora .eixo');
    if (!camadas) return;
    const camada = (y) => `<rect x="100" y="${y}" width="200" height="4.2" fill="url(#g-ouro)" opacity="${.55 + ((y / 5) % 2) * .35}"/>`;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { for (let y = 356; y > 150; y -= 5) camadas.insertAdjacentHTML('beforeend', camada(y)); return; }
    let y = 356;
    const passo = () => {
        camadas.insertAdjacentHTML('beforeend', camada(y));
        eixo.style.transform = `translateY(${y - 30}px)`;
        y -= 5;
        if (y < 118) {
            setTimeout(() => { camadas.innerHTML = ''; y = 356; eixo.style.transform = `translateY(${y - 30}px)`; setTimeout(passo, 700); }, 2200);
            return;
        }
        setTimeout(passo, 230);
    };
    eixo.style.transition = 'transform .2s linear';
    passo();
}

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
    animarImpressora();

    const [rSite, rEu] = await Promise.allSettled([
        fetch('/api/site', { credentials: 'same-origin' }).then(async r => ({ status: r.status, dados: await r.json().catch(() => ({})) })),
        fetch('/api/conta/eu', { credentials: 'same-origin' }).then(async r => r.ok ? (await r.json()).usuario : null)
    ]);
    estado.usuario = rEu.status === 'fulfilled' ? rEu.value : null;

    if (rSite.status !== 'fulfilled' || (rSite.value.status !== 200 && rSite.value.status !== 401)) {
        $('#grade-pecas').innerHTML = '<div class="vazio"><strong>Não foi possível carregar as peças.</strong>Atualize a página em instantes.</div>';
        return;
    }
    if (rSite.value.status === 401) { mostrarPortao(rSite.value.dados.config || {}); return; }

    Object.assign(estado, rSite.value.dados);
    aplicarConfig();
    aplicarUsuario();
    renderFaixa();
    renderPassos();
    renderDestaques();
    renderFiltros();
    renderGrade();
    renderFilamentos();
    renderDepoimentos();
    renderFaq();
    lerHash();
    if (location.hash === '#sob-medida') setTimeout(() => $('#sob-medida').scrollIntoView(), 100);
}

document.addEventListener('DOMContentLoaded', iniciar);
