'use strict';
/* ══════════════════════════════════════════════════════════════
   GALLAD 3D — site público
   Tudo vem de /api/site (editado pelo painel /admin).
   ══════════════════════════════════════════════════════════════ */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const estado = {
    config: {}, categorias: [], cores: [], pecas: [], depoimentos: [], faq: [],
    filtro: { cat: 'todas', cor: null, busca: '' },
    orcPeca: null
};

const icones = {
    fechar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    esq: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    dir: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
    whats: '<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" stroke="none" d="M16 3a13 13 0 0 0-11.2 19.6L3 29l6.6-1.7A13 13 0 1 0 16 3zm0 23.7a10.7 10.7 0 0 1-5.5-1.5l-.4-.2-3.9 1 1-3.8-.2-.4A10.7 10.7 0 1 1 16 26.7zm5.9-8c-.3-.2-1.9-.9-2.2-1s-.5-.2-.7.2-.8 1-1 1.2-.4.2-.7 0a8.8 8.8 0 0 1-4.4-3.8c-.3-.6.3-.5.9-1.7.1-.2 0-.4 0-.5l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6a1.2 1.2 0 0 0-.9.4 3.6 3.6 0 0 0-1.1 2.7 6.3 6.3 0 0 0 1.3 3.3 14.4 14.4 0 0 0 5.5 4.9c2 .9 2.8 1 3.9.8a3.3 3.3 0 0 0 2.2-1.5 2.7 2.7 0 0 0 .2-1.5c-.1-.2-.3-.3-.6-.4z"/></svg>',
    insta: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".6" fill="currentColor"/></svg>',
    email: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
    compartilhar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5"/></svg>'
};

// ══════════ Utilitários ══════════

function esc(v) {
    if (v === null || v === undefined) return '';
    return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
const normalizar = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const urlImg = (id) => '/api/imagens/' + encodeURIComponent(id);
const urlMini = (id) => urlImg(id) + '/m';
const inicioPagina = performance.now();
const DISP = { pronta: ['Pronta entrega', 'verde'], encomenda: ['Sob encomenda', ''] };
const moeda = (n) => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const corPorId = (id) => estado.cores.find(c => c.id === id);
const catPorId = (id) => estado.categorias.find(c => c.id === id);
const fundoCor = (c) => c.hex2 ? `linear-gradient(135deg, ${c.hex} 0%, ${c.hex} 45%, ${c.hex2} 55%, ${c.hex2} 100%)` : c.hex;
const ehSeda = (c) => /seda|silk|brilh/i.test(`${c.acabamento || ''} ${c.nome}`);

function linkWhats(mensagem) {
    const n = String(estado.config.whatsapp || '').replace(/\D/g, '');
    return `https://wa.me/${n}?text=${encodeURIComponent(mensagem || '')}`;
}

function precoHtml(p, classe = 'peca-preco') {
    if (p.preco === null || p.preco === undefined) return `<span class="${classe} consulta">Sob consulta</span>`;
    return `<span class="${classe}">${p.precoAPartir ? '<small>a partir de</small>' : ''}${moeda(p.preco)}</span>`;
}

let toastTimer;
function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('visivel');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('visivel'), 2600);
}

// ══════════ Configurações do site ══════════

function aplicarConfig() {
    const c = estado.config;
    $$('[data-cfg]').forEach(el => { const v = c[el.dataset.cfg]; if (v) el.textContent = v; });
    $$('[data-whats]').forEach(a => { a.href = linkWhats(c.mensagemWhatsapp); a.target = '_blank'; a.rel = 'noopener'; });

    const paragrafos = String(c.sobreTexto || '').split(/\n\s*\n/).filter(Boolean);
    $('#sobre-texto').innerHTML = paragrafos.map(p => `<p>${esc(p)}</p>`).join('');

    if (c.logoId) {
        const img = `<img src="${urlImg(c.logoId)}" alt="${esc(c.nomeEmpresa || 'Gallad 3D')}">`;
        $('#marca').innerHTML = img;
        $('#sobre-logo').innerHTML = img;
    }

    // Contato
    const botoes = [`<a class="botao botao-ouro" href="${linkWhats(c.mensagemWhatsapp)}" target="_blank" rel="noopener">${icones.whats} Chamar no WhatsApp</a>`];
    if (c.instagram) botoes.push(`<a class="botao botao-contorno" href="https://instagram.com/${encodeURIComponent(c.instagram)}" target="_blank" rel="noopener">${icones.insta} @${esc(c.instagram)}</a>`);
    if (c.email) botoes.push(`<a class="botao botao-contorno" href="mailto:${esc(c.email)}">${icones.email} E-mail</a>`);
    $('#contato-botoes').innerHTML = botoes.join('');

    $('#ano').textContent = new Date().getFullYear();
}

// ══════════ Faixa, passos, paleta, depoimentos, FAQ ══════════

function renderFaixa() {
    const nomes = estado.categorias.map(c => c.nome);
    const itens = (nomes.length ? nomes : ['Decoração', 'Presentes', 'Sob medida', 'Protótipos']);
    const html = itens.map(n => `<span>${esc(n)}</span>`).join('');
    $('#faixa').innerHTML = html + html + html + html;
}

function renderPassos() {
    $('#passos').innerHTML = (estado.config.passos || []).map(p => `<li class="passo"><h3>${esc(p.titulo)}</h3><p>${esc(p.texto)}</p></li>`).join('');
}

function renderPaleta() {
    const cores = estado.cores.filter(c => c.disponivel !== false);
    $('#cores-secao').hidden = !cores.length;
    $('#paleta').innerHTML = cores.map(c => `
        <div class="cor-cartao">
            <div class="cor-amostra ${ehSeda(c) ? 'seda' : ''}" style="background:${fundoCor(c)}"></div>
            <div class="cor-nome">${esc(c.nome)}${c.acabamento ? `<small>${esc(c.acabamento)}</small>` : ''}</div>
        </div>`).join('');
}

function renderDepoimentos() {
    const d = estado.depoimentos;
    $('#depoimentos-secao').hidden = !d.length;
    $('#depoimentos').innerHTML = d.map(x => `
        <figure class="depo">
            <blockquote>${esc(x.texto)}</blockquote>
            <figcaption class="depo-autor">
                ${x.fotoId ? `<img src="${urlImg(x.fotoId)}" alt="" loading="lazy">` : `<span class="inicial">${esc((x.nome || '?')[0].toUpperCase())}</span>`}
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
    const cores = (p.cores || []).map(corPorId).filter(Boolean);
    const foto = p.fotos && p.fotos[0]
        ? `<img src="${urlMini(p.fotos[0])}" alt="${esc(p.nome)}" loading="lazy" decoding="async">`
        : `<div class="sem-foto"><span class="sem-foto-letra">${esc((p.nome || '?')[0].toUpperCase())}</span><small>${esc(cat ? cat.nome : 'Gallad 3D')}</small></div>`;
    const mostrar = cores.slice(0, 5);
    return `
        <article class="peca" data-peca="${esc(p.id)}" tabindex="0" role="button" aria-label="${esc(p.nome)}">
            <div class="peca-foto">
                ${foto}
                <div class="selos">${DISP[p.disponibilidade] ? `<span class="selo ${DISP[p.disponibilidade][1]}">${DISP[p.disponibilidade][0]}</span>` : ''}${p.personalizavel ? '<span class="selo">Personalizável</span>' : ''}</div>
                ${p.fotos && p.fotos.length > 1 ? `<span class="qtd-fotos">${p.fotos.length} fotos</span>` : ''}
            </div>
            <div class="peca-info">
                ${cat ? `<div class="peca-cat">${esc(cat.nome)}</div>` : ''}
                <h3 class="peca-nome">${esc(p.nome)}</h3>
                <div class="peca-rodape">
                    ${precoHtml(p)}
                    ${mostrar.length ? `<span class="bolinhas-mini" aria-label="${cores.length} cores">${mostrar.map(c => `<span style="background:${fundoCor(c)}" title="${esc(c.nome)}"></span>`).join('')}${cores.length > 5 ? `<em>+${cores.length - 5}</em>` : ''}</span>` : ''}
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

    const usadas = new Set(estado.pecas.flatMap(p => p.cores || []));
    const cores = estado.cores.filter(c => usadas.has(c.id) && c.disponivel !== false);
    $('#filtro-cores-bloco').hidden = cores.length < 2;
    $('#filtro-cores').innerHTML =
        (f.cor ? '<button type="button" class="bolinha limpar" data-cor="" aria-label="Todas as cores" title="Todas as cores">✕</button>' : '') +
        cores.map(c => `<button type="button" class="bolinha ${f.cor === c.id ? 'ativo' : ''}" data-cor="${esc(c.id)}" style="background:${fundoCor(c)}" title="${esc(c.nome)}" aria-label="${esc(c.nome)}" aria-pressed="${f.cor === c.id}"></button>`).join('');
}

function renderGrade() {
    const f = estado.filtro;
    let lista = estado.pecas;
    if (f.cat !== 'todas') lista = lista.filter(p => p.categoriaId === f.cat);
    if (f.cor) lista = lista.filter(p => (p.cores || []).includes(f.cor));
    if (f.busca) {
        const termos = normalizar(f.busca).split(/\s+/).filter(Boolean);
        lista = lista.filter(p => {
            const alvo = normalizar([p.nome, p.descricao, p.material, (catPorId(p.categoriaId) || {}).nome].join(' '));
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
        const b = e.target.closest('[data-cor]'); if (!b) return;
        estado.filtro.cor = b.dataset.cor && b.dataset.cor !== estado.filtro.cor ? b.dataset.cor : null;
        renderFiltros(); renderGrade();
    });
    let t;
    $('#busca').addEventListener('input', (e) => {
        clearTimeout(t);
        t = setTimeout(() => { estado.filtro.busca = e.target.value.trim(); renderGrade(); }, 150);
    });
}

// ══════════ Janela da peça ══════════

let abriuPorHash = false;
let escolha = { cor: null, qtd: 1 };

function abrirPeca(id, { viaHash = false } = {}) {
    const p = estado.pecas.find(x => x.id === id);
    if (!p) return;
    if (!viaHash) { abriuPorHash = true; location.hash = 'peca/' + id; return; }
    escolha = { cor: null, qtd: 1, pers: '' };
    renderPeca(p);
    $('#janela-peca').hidden = false;
    document.body.classList.add('travado');
    setTimeout(() => $('.janela-fechar')?.focus(), 50);
}

function fecharPeca() {
    if ($('#janela-peca').hidden) return;
    $('#janela-peca').hidden = true;
    document.body.classList.remove('travado');
    if (location.hash.startsWith('#peca/')) {
        if (abriuPorHash) history.back();
        else history.replaceState(null, '', '#pecas');
    }
    abriuPorHash = false;
}

function mensagemPeca(p) {
    const cor = escolha.cor && corPorId(escolha.cor);
    const linhas = [
        `Olá, Gallad 3D! Tenho interesse nesta peça:`,
        `• ${p.nome}`,
        cor ? `• Cor: ${cor.nome}` : null,
        escolha.pers ? `• Personalização: ${escolha.pers}` : null,
        `• Quantidade: ${escolha.qtd}`,
        p.preco ? `• Preço no site: ${p.precoAPartir ? 'a partir de ' : ''}${moeda(p.preco)}` : null,
        ``,
        `${location.origin}/p/${p.id}`
    ];
    return linhas.filter(l => l !== null).join('\n');
}

function renderPeca(p) {
    const cat = catPorId(p.categoriaId);
    const cores = (p.cores || []).map(corPorId).filter(c => c && c.disponivel !== false);
    const fotos = p.fotos || [];
    const galeria = fotos.length
        ? fotos.map((f, i) => `<div><img src="${urlImg(f)}" alt="${esc(p.nome)} — foto ${i + 1}" ${i ? 'loading="lazy"' : ''}></div>`).join('')
        : `<div><div class="sem-foto"><span class="sem-foto-letra" style="font-size:7rem">${esc(p.nome[0].toUpperCase())}</span><small>Foto em breve</small></div></div>`;
    const ficha = [['Disponibilidade', DISP[p.disponibilidade] && DISP[p.disponibilidade][0]], ['Prazo', p.prazo], ['Material', p.material], ['Tamanho', p.dimensoes], ['Categoria', cat && cat.nome], ['Cores', cores.length ? `${cores.length} opç${cores.length === 1 ? 'ão' : 'ões'}` : (p.personalizavel ? 'Sob consulta' : '')]].filter(([, v]) => v);

    $('#peca-conteudo').innerHTML = `
        <button class="janela-fechar" type="button" data-fechar aria-label="Fechar">${icones.fechar}</button>
        <div class="peca-detalhe">
            <div class="galeria">
                <div class="galeria-trilho" id="galeria-trilho">${galeria}</div>
                ${fotos.length > 1 ? `
                    <button class="galeria-seta esq" type="button" data-galeria="-1" aria-label="Foto anterior">${icones.esq}</button>
                    <button class="galeria-seta dir" type="button" data-galeria="1" aria-label="Próxima foto">${icones.dir}</button>
                    <div class="galeria-pontos">${fotos.map((_, i) => `<button type="button" data-ponto="${i}" class="${i ? '' : 'ativo'}" aria-label="Foto ${i + 1}"></button>`).join('')}</div>` : ''}
            </div>
            <div class="peca-conteudo">
                <div>
                    ${cat ? `<p class="rotulo">${esc(cat.nome)}</p>` : ''}
                    <h2 id="peca-nome">${esc(p.nome)}</h2>
                </div>
                ${precoHtml(p, 'peca-preco-grande')}
                ${p.descricao ? `<p class="peca-descricao">${esc(p.descricao)}</p>` : ''}
                ${ficha.length ? `<div class="ficha">${ficha.map(([k, v]) => `<div><small>${k}</small><span>${esc(v)}</span></div>`).join('')}</div>` : ''}
                ${cores.length ? `
                    <div>
                        <div class="titulo-pequeno"><span>Escolha a cor</span><em id="cor-escolhida">Toque em uma cor</em></div>
                        <div class="escolha-cores">${cores.map(c => `<button type="button" class="bolinha" data-escolher-cor="${esc(c.id)}" style="background:${fundoCor(c)}" title="${esc(c.nome)}" aria-label="${esc(c.nome)}" aria-pressed="false"></button>`).join('')}</div>
                    </div>` : ''}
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
                <div class="peca-acoes">
                    <a class="botao botao-whats botao-largo" id="btn-pedir" href="#" target="_blank" rel="noopener">${icones.whats} Pedir pelo WhatsApp</a>
                    <button type="button" class="botao botao-contorno botao-largo" id="btn-orcar">Pedir orçamento pelo site</button>
                    <button type="button" class="botao botao-texto" id="btn-compartilhar">${icones.compartilhar} Compartilhar esta peça</button>
                </div>
            </div>
        </div>`;

    const caixa = $('#peca-conteudo');
    caixa.scrollTop = 0;
    const atualizarLink = () => { $('#btn-pedir').href = linkWhats(mensagemPeca(p)); };
    atualizarLink();

    $$('[data-escolher-cor]', caixa).forEach(b => b.addEventListener('click', () => {
        escolha.cor = b.dataset.escolherCor;
        $$('[data-escolher-cor]', caixa).forEach(x => { const on = x === b; x.classList.toggle('ativo', on); x.setAttribute('aria-pressed', on); });
        $('#cor-escolhida').textContent = corPorId(escolha.cor).nome;
        atualizarLink();
    }));
    $$('[data-qtd]', caixa).forEach(b => b.addEventListener('click', () => {
        escolha.qtd = Math.max(1, Math.min(999, escolha.qtd + Number(b.dataset.qtd)));
        $('#qtd').textContent = escolha.qtd;
        atualizarLink();
    }));
    $('#campo-pers', caixa)?.addEventListener('input', (e) => { escolha.pers = e.target.value.trim(); atualizarLink(); });

    $('#btn-orcar').addEventListener('click', () => {
        estado.orcPeca = { id: p.id, nome: p.nome, foto: p.fotos && p.fotos[0], cor: escolha.cor && corPorId(escolha.cor).nome, pers: escolha.pers, qtd: escolha.qtd };
        renderOrcPeca();
        fecharPeca();
        setTimeout(() => { $('#sob-medida').scrollIntoView({ behavior: 'smooth' }); setTimeout(() => $('#orc-nome').focus({ preventScroll: true }), 600); }, 80);
    });
    $('#btn-compartilhar').addEventListener('click', async () => {
        const url = `${location.origin}/p/${p.id}`;
        try {
            if (navigator.share) await navigator.share({ title: `${p.nome} — Gallad 3D`, url });
            else { await navigator.clipboard.writeText(url); toast('Link copiado!'); }
        } catch { /* cancelado */ }
    });

    // Galeria
    const trilho = $('#galeria-trilho');
    const pontos = $$('[data-ponto]', caixa);
    const irPara = (i) => trilho.scrollTo({ left: i * trilho.clientWidth, behavior: 'smooth' });
    const atual = () => Math.round(trilho.scrollLeft / Math.max(1, trilho.clientWidth));
    $$('[data-galeria]', caixa).forEach(b => b.addEventListener('click', () => {
        const n = fotos.length;
        irPara((atual() + Number(b.dataset.galeria) + n) % n);
    }));
    pontos.forEach(b => b.addEventListener('click', () => irPara(Number(b.dataset.ponto))));
    trilho.addEventListener('scroll', () => { const i = atual(); pontos.forEach((b, j) => b.classList.toggle('ativo', i === j)); }, { passive: true });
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
        if (!$('#janela-peca').hidden && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) $(`[data-galeria="${e.key === 'ArrowRight' ? 1 : -1}"]`)?.click();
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
    const detalhes = [o.cor && `Cor: ${o.cor}`, o.pers && `Personalização: ${o.pers}`].filter(Boolean).join(' · ');
    $('#orc-peca').innerHTML = `
        ${o.foto ? `<img src="${urlMini(o.foto)}" alt="">` : '<span class="mini"></span>'}
        <div><strong>${esc(o.nome)}</strong><small>${esc(detalhes || 'Cor a combinar')}</small></div>
        <button type="button" aria-label="Remover peça escolhida" id="orc-tirar-peca">×</button>`;
    $('#orc-qtd').value = o.qtd > 1 ? o.qtd : $('#orc-qtd').value;
    $('#orc-tirar-peca').addEventListener('click', () => { estado.orcPeca = null; renderOrcPeca(); });
}

function comprimir(arquivo, max = 1280, limite = 900 * 1024) {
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
    const whats = $('#orc-whats');

    whats.addEventListener('input', () => {
        const d = whats.value.replace(/\D/g, '').slice(0, 11);
        let f = d;
        if (d.length > 2) f = `(${d.slice(0, 2)}) ${d.slice(2)}`;
        if (d.length > 7) f = `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
        whats.value = f;
    });

    $('#orc-imagem').addEventListener('change', async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        try {
            imagemOrc = await comprimir(f);
            $('#orc-upload').innerHTML = `<img src="${imagemOrc}" alt=""><span>Imagem escolhida · toque para trocar</span>`;
        } catch (err) { erro.textContent = err.message; }
    });

    form.addEventListener('input', (e) => { if (e.target.hasAttribute('aria-invalid')) e.target.removeAttribute('aria-invalid'); erro.textContent = ''; });

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        erro.textContent = '';
        const nome = $('#orc-nome'), desc = $('#orc-desc');
        const problemas = [];
        if (!nome.value.trim()) { nome.setAttribute('aria-invalid', 'true'); problemas.push(nome); }
        if (whats.value.replace(/\D/g, '').length < 10) { whats.setAttribute('aria-invalid', 'true'); problemas.push(whats); }
        if (!desc.value.trim() && !estado.orcPeca) { desc.setAttribute('aria-invalid', 'true'); problemas.push(desc); }
        if (problemas.length) {
            erro.textContent = 'Preencha seu nome, o WhatsApp com DDD e conte o que você precisa.';
            problemas[0].focus();
            return;
        }
        if (!$('#orc-consent').checked) {
            erro.textContent = 'Para enviar, marque que concorda com a Política de Privacidade.';
            $('#orc-consent').focus();
            return;
        }

        const o = estado.orcPeca;
        const descricao = desc.value.trim() || `Quero a peça "${o.nome}".`;
        const corpo = {
            nome: nome.value.trim(),
            whatsapp: whats.value,
            email: $('#orc-email').value.trim(),
            quantidade: $('#orc-qtd').value.trim(),
            descricao: o && o.pers ? `${descricao}\nPersonalização: ${o.pers}` : descricao,
            link: $('#orc-link').value.trim(),
            pecaId: o ? o.id : null,
            pecaNome: o ? o.nome : '',
            cor: o && o.cor ? o.cor : '',
            imagem: imagemOrc,
            consentimento: true,
            tempo: Math.round(performance.now() - inicioPagina),
            site: form.site.value
        };

        const btn = $('#orc-enviar');
        btn.disabled = true;
        btn.textContent = 'Enviando…';
        try {
            const r = await fetch('/api/orcamentos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
            const d = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(d.erro || 'Não foi possível enviar agora.');

            const msg = [
                `Olá, Gallad 3D! Sou ${corpo.nome} e acabei de pedir um orçamento pelo site.`,
                corpo.pecaNome ? `Peça: ${corpo.pecaNome}${corpo.cor ? ` (${corpo.cor})` : ''}` : null,
                corpo.quantidade ? `Quantidade: ${corpo.quantidade}` : null,
                `Pedido: ${corpo.descricao}`
            ].filter(Boolean).join('\n');
            $('#orc-continuar').href = linkWhats(msg);
            form.hidden = true;
            $('#orc-sucesso').hidden = false;
            $('#orc-sucesso').scrollIntoView({ behavior: 'smooth', block: 'center' });
        } catch (err) {
            erro.innerHTML = `${esc(err.message)} Se preferir, <a href="${linkWhats(estado.config.mensagemWhatsapp)}" target="_blank" rel="noopener" style="text-decoration:underline">chame no WhatsApp</a>.`;
        }
        btn.disabled = false;
        btn.textContent = 'Enviar pedido de orçamento';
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
    if (!camadas || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        if (camadas) for (let y = 356; y > 150; y -= 5) camadas.insertAdjacentHTML('beforeend', `<rect x="100" y="${y}" width="200" height="4.2" fill="url(#g-ouro)" opacity="${.55 + ((y / 5) % 2) * .35}"/>`);
        return;
    }
    let y = 356;
    const passo = () => {
        camadas.insertAdjacentHTML('beforeend', `<rect x="100" y="${y}" width="200" height="4.2" fill="url(#g-ouro)" opacity="${.55 + ((y / 5) % 2) * .35}"/>`);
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

// ══════════ Início ══════════

async function iniciar() {
    iniciarTopo();
    iniciarFiltros();
    iniciarJanela();
    iniciarOrcamento();
    animarImpressora();

    try {
        const r = await fetch('/api/site');
        if (!r.ok) throw new Error();
        Object.assign(estado, await r.json());
    } catch {
        $('#grade-pecas').innerHTML = '<div class="vazio"><strong>Não foi possível carregar as peças.</strong>Atualize a página em instantes.</div>';
        return;
    }

    aplicarConfig();
    renderFaixa();
    renderPassos();
    renderDestaques();
    renderFiltros();
    renderGrade();
    renderPaleta();
    renderDepoimentos();
    renderFaq();
    lerHash();
}

document.addEventListener('DOMContentLoaded', iniciar);
