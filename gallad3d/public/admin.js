'use strict';
/* ══════════════════════════════════════════════════════════════
   GALLAD 3D — painel de administração
   ══════════════════════════════════════════════════════════════ */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const estado = {
    dados: null,
    aba: 'pecas',
    filtroPecas: { busca: '', cat: 'todas' },
    filtroPedidos: 'novo'
};

const STATUS_PEDIDO = {
    'novo': ['Novo', 'ouro-e'],
    'em-conversa': ['Em conversa', 'azul'],
    'fechado': ['Fechado', 'verde'],
    'arquivado': ['Arquivado', '']
};
const MATERIAIS = ['PLA', 'PLA seda', 'PLA fosco', 'PETG', 'ABS', 'TPU (flexível)', 'Resina', 'PLA / PETG'];
const ACABAMENTOS = ['Fosco', 'Seda', 'Brilho', 'Glitter', 'Mármore', 'Madeira', 'Transparente', 'Brilha no escuro', 'Bicolor', 'Degradê'];

// ══════════ Utilitários ══════════

function esc(v) {
    if (v === null || v === undefined) return '';
    return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
const normalizar = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const urlImg = (id) => '/api/imagens/' + encodeURIComponent(id);
const urlMini = (id) => urlImg(id) + '/m';
const DISP = { '': 'Não informar', pronta: 'Pronta entrega', encomenda: 'Sob encomenda' };
const moeda = (n) => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fundoCor = (c) => c.hex2 ? `linear-gradient(135deg, ${c.hex} 0%, ${c.hex} 45%, ${c.hex2} 55%, ${c.hex2} 100%)` : c.hex;
const dataHora = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const D = () => estado.dados;

let toastT;
function toast(msg, erro = false) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.toggle('erro-t', erro);
    t.classList.add('visivel');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('visivel'), 2800);
}

// A sessão fica num cookie protegido (HttpOnly) — nenhum script consegue lê-lo.
// O cabeçalho X-Gallad + a checagem de origem no servidor bloqueiam ataques CSRF.
async function api(metodo, caminho, corpo) {
    const opcoes = { method: metodo, credentials: 'same-origin', headers: { 'X-Gallad': 'painel' } };
    if (corpo !== undefined) { opcoes.headers['Content-Type'] = 'application/json'; opcoes.body = JSON.stringify(corpo); }
    let r;
    try { r = await fetch('/api' + caminho, opcoes); } catch { throw new Error('Sem conexão com o servidor'); }
    const d = await r.json().catch(() => ({}));
    if (r.status === 401 && d.login) { mostrarLogin(); throw new Error(d.erro); }
    if (!r.ok) throw new Error(d.erro || 'Algo deu errado');
    return d;
}

function comprimir(arquivo, max = 1600, limite = 1100 * 1024) {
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
            let q = .86, d = c.toDataURL('image/jpeg', q);
            while (d.length > limite && q > .35) { q -= .08; d = c.toDataURL('image/jpeg', q); }
            ok(d);
        };
        img.onerror = () => { URL.revokeObjectURL(url); falha(new Error(`Não consegui abrir "${arquivo.name}"`)); };
        img.src = url;
    });
}

async function enviarImagem(arquivo) {
    const dataUrl = await comprimir(arquivo);
    const miniatura = await comprimir(arquivo, 520, 190 * 1024);
    const r = await api('POST', '/admin/imagens', { dataUrl, miniatura });
    return r.id;
}

function confirmar(msg) { return Promise.resolve(window.confirm(msg)); }

// ══════════ Login ══════════

function mostrarLogin() {
    $('#tela-painel').hidden = true;
    $('#tela-login').hidden = false;
    fecharEditor(true);
    setTimeout(() => $('#senha').focus(), 50);
}

function iniciarLogin() {
    $('#form-login').addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = $('#btn-entrar');
        $('#login-erro').textContent = '';
        btn.disabled = true; btn.textContent = 'Entrando…';
        try {
            const corpo = { senha: $('#senha').value };
            if (!$('#bloco-2fa').hidden) corpo.codigo = $('#codigo-2fa').value.trim();
            const r = await fetch('/api/admin/login', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Gallad': 'painel' }, body: JSON.stringify(corpo) });
            const d = await r.json().catch(() => ({}));
            if (d.precisa2fa) {
                $('#bloco-2fa').hidden = false;
                $('#codigo-2fa').value = '';
                $('#codigo-2fa').focus();
            }
            if (!r.ok) throw new Error(d.erro || 'Não foi possível entrar');
            $('#senha').value = '';
            $('#codigo-2fa').value = '';
            $('#bloco-2fa').hidden = true;
            await abrirPainel();
        } catch (err) { $('#login-erro').textContent = err.message; }
        btn.disabled = false; btn.textContent = 'Entrar';
    });
    $('#btn-sair').addEventListener('click', async () => {
        try { await fetch('/api/admin/sair', { method: 'POST', credentials: 'same-origin', headers: { 'X-Gallad': 'painel' } }); } catch { /* ok */ }
        estado.dados = null;
        mostrarLogin();
    });
}

async function abrirPainel() {
    estado.dados = await api('GET', '/admin/tudo');
    $('#tela-login').hidden = true;
    $('#tela-painel').hidden = false;
    renderizar();
}

async function recarregar() {
    estado.dados = await api('GET', '/admin/tudo');
    renderizar();
}

// ══════════ Abas ══════════

function iniciarAbas() {
    $('#abas').addEventListener('click', (e) => {
        const b = e.target.closest('[data-aba]');
        if (!b) return;
        estado.aba = b.dataset.aba;
        renderizar();
        window.scrollTo({ top: 0 });
    });
}

function renderizar() {
    $$('#abas [data-aba]').forEach(b => b.classList.toggle('ativo', b.dataset.aba === estado.aba));
    const novos = D().orcamentos.filter(o => o.status === 'novo').length;
    $('#contador-pedidos').hidden = !novos;
    $('#contador-pedidos').textContent = novos;
    ({ pecas: renderPecas, pedidos: renderPedidos, cores: renderCores, categorias: renderCategorias, depoimentos: renderDepoimentos, faq: renderFaq, config: renderConfig })[estado.aba]();
}

// Botões ↑ ↓ para ordenar
async function mover(col, id, dir) {
    const lista = D()[col];
    const i = lista.findIndex(x => x.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= lista.length) return;
    [lista[i], lista[j]] = [lista[j], lista[i]];
    lista.forEach((x, k) => { x.ordem = k; });
    renderizar();
    try { await api('PUT', `/admin/ordem/${col}`, { ids: lista.map(x => x.id) }); } catch (e) { toast(e.message, true); }
}

async function excluir(col, item, nome) {
    if (!await confirmar(`Excluir "${nome}"? Isso não pode ser desfeito.`)) return;
    try {
        await api('DELETE', `/admin/${col}/${item.id}`);
        D()[col] = D()[col].filter(x => x.id !== item.id);
        if (col === 'cores' || col === 'categorias') await recarregar(); else renderizar();
        toast('Excluído');
    } catch (e) { toast(e.message, true); }
}

const botoesOrdem = (col, item, i, total) => `
    <button type="button" class="botao-icone" data-mover="-1" data-col="${col}" data-id="${esc(item.id)}" aria-label="Subir" ${i === 0 ? 'disabled' : ''}>↑</button>
    <button type="button" class="botao-icone" data-mover="1" data-col="${col}" data-id="${esc(item.id)}" aria-label="Descer" ${i === total - 1 ? 'disabled' : ''}>↓</button>`;

function ligarOrdem(raiz) {
    $$('[data-mover]', raiz).forEach(b => b.addEventListener('click', () => mover(b.dataset.col, b.dataset.id, Number(b.dataset.mover))));
}

// ══════════ PEÇAS ══════════

function renderPecas() {
    const { pecas, categorias, cores } = D();
    const f = estado.filtroPecas;
    let lista = pecas;
    if (f.cat !== 'todas') lista = lista.filter(p => (f.cat === 'sem' ? !p.categoriaId : p.categoriaId === f.cat));
    if (f.busca) lista = lista.filter(p => normalizar(p.nome).includes(normalizar(f.busca)));
    const filtrando = f.cat !== 'todas' || f.busca;
    const exemplos = pecas.filter(p => p.exemplo).length;
    const catNome = (id) => (categorias.find(c => c.id === id) || {}).nome;

    $('#conteudo').innerHTML = `
        <div class="cabeca">
            <div><h1>Peças</h1><p>${pecas.length} no portfólio · ${pecas.filter(p => p.publicada === false).length} ocultas</p></div>
            <button class="botao botao-ouro" type="button" id="nova-peca">+ Nova peça</button>
        </div>
        ${exemplos ? `<div class="aviso">✦ <span><strong>${exemplos} peças de exemplo</strong> foram criadas com base no Instagram, ainda sem fotos. Toque em cada uma para adicionar as fotos e ajustar os dados, ou exclua as que não quiser.</span></div>` : ''}
        <div class="ferramentas">
            <input type="search" id="busca-pecas" placeholder="Buscar peça…" value="${esc(f.busca)}">
            <select id="filtro-cat" class="seletor" aria-label="Categoria">
                <option value="todas">Todas as categorias</option>
                ${categorias.map(c => `<option value="${esc(c.id)}" ${f.cat === c.id ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}
                <option value="sem" ${f.cat === 'sem' ? 'selected' : ''}>Sem categoria</option>
            </select>
        </div>
        ${lista.length ? `<div class="lista">${lista.map((p, i) => {
            const qtdCores = (p.cores || []).length;
            return `
            <div class="linha ${p.publicada === false ? 'apagada' : ''}">
                <div class="miniatura">${p.fotos && p.fotos[0] ? `<img src="${urlMini(p.fotos[0])}" alt="" loading="lazy">` : esc(p.nome[0])}</div>
                <div class="linha-info" data-editar-peca="${esc(p.id)}">
                    <strong>${esc(p.nome)}</strong>
                    <small>${esc([catNome(p.categoriaId) || 'Sem categoria', p.preco != null ? (p.precoAPartir ? 'a partir de ' : '') + moeda(p.preco) : 'Sob consulta', `${qtdCores} cor${qtdCores === 1 ? '' : 'es'}`, `${(p.fotos || []).length} foto${(p.fotos || []).length === 1 ? '' : 's'}`].join(' · '))}</small>
                    <div class="etiquetas">
                        ${p.publicada === false ? '<span class="etq vermelha">Oculta</span>' : ''}
                        ${p.destaque ? '<span class="etq ouro-e">Destaque</span>' : ''}
                        ${p.personalizavel ? '<span class="etq azul">Personalizável</span>' : ''}
                        ${p.disponibilidade ? `<span class="etq ${p.disponibilidade === 'pronta' ? 'verde' : ''}">${DISP[p.disponibilidade]}</span>` : ''}
                        ${p.exemplo ? '<span class="etq">Exemplo</span>' : ''}
                        ${!(p.fotos || []).length ? '<span class="etq vermelha">Sem foto</span>' : ''}
                    </div>
                </div>
                <div class="acoes">
                    ${filtrando ? '' : botoesOrdem('pecas', p, i, lista.length)}
                    <button type="button" class="botao-icone" data-visivel="${esc(p.id)}" aria-label="${p.publicada === false ? 'Mostrar no site' : 'Ocultar do site'}" title="${p.publicada === false ? 'Mostrar no site' : 'Ocultar do site'}">${p.publicada === false ? '🙈' : '👁️'}</button>
                    <button type="button" class="botao-icone" data-editar-peca="${esc(p.id)}" aria-label="Editar">✏️</button>
                    <button type="button" class="botao-icone perigo" data-excluir="${esc(p.id)}" aria-label="Excluir">🗑️</button>
                </div>
            </div>`;
        }).join('')}</div>` : `<div class="vazio"><strong>Nenhuma peça ${filtrando ? 'encontrada' : 'ainda'}</strong>${filtrando ? 'Tente outro filtro.' : 'Toque em “+ Nova peça” para começar.'}</div>`}`;

    const raiz = $('#conteudo');
    $('#nova-peca').addEventListener('click', () => editarPeca(null));
    let t;
    $('#busca-pecas').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { f.busca = e.target.value.trim(); renderPecas(); $('#busca-pecas').focus(); const v = $('#busca-pecas').value; $('#busca-pecas').setSelectionRange(v.length, v.length); }, 250); });
    $('#filtro-cat').addEventListener('change', (e) => { f.cat = e.target.value; renderPecas(); });
    $$('[data-editar-peca]', raiz).forEach(b => b.addEventListener('click', () => editarPeca(pecas.find(p => p.id === b.dataset.editarPeca))));
    $$('[data-excluir]', raiz).forEach(b => b.addEventListener('click', () => { const p = pecas.find(x => x.id === b.dataset.excluir); excluir('pecas', p, p.nome); }));
    $$('[data-visivel]', raiz).forEach(b => b.addEventListener('click', async () => {
        const p = pecas.find(x => x.id === b.dataset.visivel);
        try {
            const r = await api('PUT', `/admin/pecas/${p.id}`, { ...p, publicada: p.publicada === false, manterExemplo: true });
            Object.assign(p, r.item);
            renderPecas();
            toast(p.publicada ? 'Peça visível no site' : 'Peça ocultada do site');
        } catch (e) { toast(e.message, true); }
    }));
    ligarOrdem(raiz);
}

function editarPeca(peca) {
    const { categorias, cores } = D();
    const p = peca || { publicada: true, cores: [], fotos: [] };
    abrirEditor({
        titulo: peca ? 'Editar peça' : 'Nova peça',
        fotos: p.fotos || [],
        html: `
            <div class="campo">
                <span class="rotulo">Fotos</span>
                <span class="dica">A primeira foto é a capa. Use as setas para mudar a ordem.</span>
                <div class="fotos" id="ed-fotos"></div>
            </div>
            <div class="campo"><label for="ed-nome">Nome da peça *</label><input type="text" id="ed-nome" maxlength="120" value="${esc(p.nome)}" required></div>
            <div class="campo"><label for="ed-desc">Descrição</label><textarea id="ed-desc" maxlength="3000" rows="4" placeholder="Conte o que é a peça, para que serve, detalhes…">${esc(p.descricao)}</textarea></div>
            <div class="duplo">
                <div class="campo"><label for="ed-cat">Categoria</label>
                    <select id="ed-cat"><option value="">Sem categoria</option>${categorias.map(c => `<option value="${esc(c.id)}" ${p.categoriaId === c.id ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select>
                </div>
                <div class="campo"><label for="ed-mat">Material</label><input type="text" id="ed-mat" maxlength="80" list="lista-materiais" value="${esc(p.material)}" placeholder="PLA"><datalist id="lista-materiais">${MATERIAIS.map(m => `<option value="${esc(m)}">`).join('')}</datalist></div>
            </div>
            <div class="duplo">
                <div class="campo"><label for="ed-dim">Tamanho</label><input type="text" id="ed-dim" maxlength="120" value="${esc(p.dimensoes)}" placeholder="Ex.: 12 cm de altura"></div>
                <div class="campo"><label for="ed-preco">Preço</label>
                    <div class="prefixo"><span>R$</span><input type="text" id="ed-preco" inputmode="decimal" value="${p.preco != null ? String(p.preco).replace('.', ',') : ''}" placeholder="Vazio = sob consulta"></div>
                </div>
            </div>
            <label class="interruptor"><input type="checkbox" id="ed-apartir" ${p.precoAPartir ? 'checked' : ''}><span class="trilho"></span><span>Mostrar como “a partir de”<small>Para peças com preço que varia por tamanho ou personalização</small></span></label>
            <div class="duplo">
                <div class="campo"><label for="ed-disp">Disponibilidade</label>
                    <select id="ed-disp">${Object.entries(DISP).map(([k, n]) => `<option value="${k}" ${(p.disponibilidade || '') === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
                </div>
                <div class="campo"><label for="ed-prazo">Prazo de produção</label><input type="text" id="ed-prazo" maxlength="80" value="${esc(p.prazo)}" placeholder="Ex.: 3 a 5 dias úteis"></div>
            </div>
            <div class="campo">
                <span class="rotulo">Cores disponíveis para esta peça</span>
                ${cores.length ? `
                    <div class="mini-botoes"><button type="button" id="ed-todas">Marcar todas</button><button type="button" id="ed-nenhuma">Desmarcar todas</button></div>
                    <div class="selecionar-cores">${cores.map(c => `<label class="op-cor"><input type="checkbox" value="${esc(c.id)}" ${(p.cores || []).includes(c.id) ? 'checked' : ''}><i style="background:${fundoCor(c)}"></i>${esc(c.nome)}</label>`).join('')}</div>`
                    : '<span class="dica">Cadastre as cores na aba “Cores” primeiro.</span>'}
            </div>
            <div class="secao-form">
                <label class="interruptor"><input type="checkbox" id="ed-pub" ${p.publicada !== false ? 'checked' : ''}><span class="trilho"></span><span>Mostrar no site<small>Desligue para esconder sem apagar</small></span></label>
                <label class="interruptor"><input type="checkbox" id="ed-dest" ${p.destaque ? 'checked' : ''}><span class="trilho"></span><span>Destaque<small>Aparece em “As queridinhas do momento”</small></span></label>
                <label class="interruptor"><input type="checkbox" id="ed-pers" ${p.personalizavel ? 'checked' : ''}><span class="trilho"></span><span>Personalizável<small>O cliente pode escrever um nome ou frase no pedido</small></span></label>
            </div>`,
        aoAbrir: () => {
            $('#ed-todas')?.addEventListener('click', () => $$('.op-cor input').forEach(c => { c.checked = true; }));
            $('#ed-nenhuma')?.addEventListener('click', () => $$('.op-cor input').forEach(c => { c.checked = false; }));
        },
        aoSalvar: async (fotos) => {
            const precoTxt = $('#ed-preco').value.trim().replace(/\./g, '').replace(',', '.');
            const corpo = {
                nome: $('#ed-nome').value,
                descricao: $('#ed-desc').value,
                categoriaId: $('#ed-cat').value,
                material: $('#ed-mat').value,
                dimensoes: $('#ed-dim').value,
                preco: precoTxt === '' ? null : precoTxt,
                precoAPartir: $('#ed-apartir').checked,
                disponibilidade: $('#ed-disp').value,
                prazo: $('#ed-prazo').value,
                cores: $$('.op-cor input:checked').map(c => c.value),
                fotos,
                publicada: $('#ed-pub').checked,
                destaque: $('#ed-dest').checked,
                personalizavel: $('#ed-pers').checked
            };
            if (!corpo.nome.trim()) { $('#ed-nome').focus(); throw new Error('Dê um nome para a peça'); }
            const r = peca ? await api('PUT', `/admin/pecas/${peca.id}`, corpo) : await api('POST', '/admin/pecas', corpo);
            if (peca) Object.assign(peca, r.item); else D().pecas.unshift(r.item);
            toast(peca ? 'Peça atualizada' : 'Peça adicionada ao portfólio ✦');
        }
    });
}

// ══════════ PEDIDOS ══════════

function linkWhatsCliente(o) {
    let n = String(o.whatsapp || '').replace(/\D/g, '');
    if (n.length <= 11) n = '55' + n;
    const primeiro = String(o.nome || '').split(' ')[0];
    const msg = `Olá, ${primeiro}! Aqui é da Gallad 3D 😊 Recebemos seu pedido de orçamento${o.pecaNome ? ` da peça "${o.pecaNome}"` : ''} pelo site.`;
    return `https://wa.me/${n}?text=${encodeURIComponent(msg)}`;
}

function formatarTel(d) {
    d = String(d || '').replace(/\D/g, '');
    if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
    if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return d;
}

function renderPedidos() {
    const todos = D().orcamentos;
    const f = estado.filtroPedidos;
    const lista = f === 'todos' ? todos : todos.filter(o => o.status === f);
    const contar = (s) => todos.filter(o => o.status === s).length;

    $('#conteudo').innerHTML = `
        <div class="cabeca"><div><h1>Pedidos de orçamento</h1><p>Chegam pelo formulário “Sob medida” do site</p></div>
            <button class="botao botao-contorno pequeno" type="button" id="atualizar-pedidos">↻ Atualizar</button></div>
        <div class="chips">
            ${[...Object.entries(STATUS_PEDIDO).map(([k, [n]]) => [k, n]), ['todos', 'Todos']].map(([k, n]) => `<button type="button" class="chip ${f === k ? 'ativo' : ''}" data-filtro="${k}">${n} (${k === 'todos' ? todos.length : contar(k)})</button>`).join('')}
        </div>
        ${lista.length ? `<div class="lista">${lista.map(o => `
            <article class="pedido ${o.status === 'novo' ? 'novo' : ''}">
                <div class="pedido-topo">
                    <div><strong>${esc(o.nome)}</strong><small>${dataHora(o.criadoEm)} · ${esc(formatarTel(o.whatsapp))}${o.email ? ' · ' + esc(o.email) : ''}</small></div>
                    <span class="etq ${STATUS_PEDIDO[o.status][1]}">${STATUS_PEDIDO[o.status][0]}</span>
                </div>
                ${(o.pecaNome || o.cor || o.quantidade) ? `<div class="pedido-dados">
                    ${o.pecaNome ? `<span>Peça: <b>${esc(o.pecaNome)}</b></span>` : ''}
                    ${o.cor ? `<span>Cor: <b>${esc(o.cor)}</b></span>` : ''}
                    ${o.quantidade ? `<span>Quantidade: <b>${esc(o.quantidade)}</b></span>` : ''}
                </div>` : ''}
                <div class="pedido-desc">${esc(o.descricao)}</div>
                ${o.link ? `<div class="pedido-dados"><span>Link: <a href="${esc(o.link)}" target="_blank" rel="noopener noreferrer"><b>${esc(o.link.length > 60 ? o.link.slice(0, 60) + '…' : o.link)}</b></a></span></div>` : ''}
                ${o.imagemId ? `<a href="${urlImg(o.imagemId)}" target="_blank" rel="noopener"><img class="pedido-img" src="${urlImg(o.imagemId)}" alt="Imagem de referência" loading="lazy"></a>` : ''}
                <div class="pedido-acoes">
                    <a class="botao botao-whats pequeno" href="${linkWhatsCliente(o)}" target="_blank" rel="noopener">Responder no WhatsApp</a>
                    <select class="seletor" data-status="${esc(o.id)}" aria-label="Status do pedido">
                        ${Object.entries(STATUS_PEDIDO).map(([k, [n]]) => `<option value="${k}" ${o.status === k ? 'selected' : ''}>${n}</option>`).join('')}
                    </select>
                    <button type="button" class="botao-icone perigo" data-excluir-pedido="${esc(o.id)}" aria-label="Excluir pedido">🗑️</button>
                </div>
            </article>`).join('')}</div>`
        : `<div class="vazio"><strong>Nenhum pedido ${f === 'todos' ? 'ainda' : 'aqui'}</strong>Quando alguém pedir orçamento pelo site, aparece nesta tela.</div>`}`;

    const raiz = $('#conteudo');
    $('#atualizar-pedidos').addEventListener('click', async () => { try { await recarregar(); toast('Atualizado'); } catch (e) { toast(e.message, true); } });
    $$('[data-filtro]', raiz).forEach(b => b.addEventListener('click', () => { estado.filtroPedidos = b.dataset.filtro; renderPedidos(); }));
    $$('[data-status]', raiz).forEach(s => s.addEventListener('change', async () => {
        const o = todos.find(x => x.id === s.dataset.status);
        try { const r = await api('PATCH', `/admin/orcamentos/${o.id}`, { status: s.value }); Object.assign(o, r.item); renderizar(); toast('Status atualizado'); }
        catch (e) { toast(e.message, true); }
    }));
    $$('[data-excluir-pedido]', raiz).forEach(b => b.addEventListener('click', () => { const o = todos.find(x => x.id === b.dataset.excluirPedido); excluir('orcamentos', o, `pedido de ${o.nome}`); }));
}

// ══════════ CORES ══════════

function renderCores() {
    const { cores, pecas } = D();
    const uso = (id) => pecas.filter(p => (p.cores || []).includes(id)).length;
    $('#conteudo').innerHTML = `
        <div class="cabeca"><div><h1>Cores</h1><p>Os filamentos que vocês têm. Aparecem no site em “Escolha a sua cor” e em cada peça.</p></div>
            <button class="botao botao-ouro" type="button" id="nova-cor">+ Nova cor</button></div>
        ${cores.length ? `<div class="grade-cores">${cores.map((c, i) => `
            <div class="cor-item ${c.disponivel === false ? 'indisponivel' : ''}">
                <div class="cor-amostra" style="background:${fundoCor(c)}" data-editar-cor="${esc(c.id)}" title="Editar"></div>
                <div><strong>${esc(c.nome)}</strong><small>${esc([c.acabamento, c.disponivel === false ? 'Em falta' : null, `${uso(c.id)} peça${uso(c.id) === 1 ? '' : 's'}`].filter(Boolean).join(' · '))}</small></div>
                <div class="acoes">
                    <span>${botoesOrdem('cores', c, i, cores.length)}</span>
                    <span>
                        <button type="button" class="botao-icone" data-editar-cor="${esc(c.id)}" aria-label="Editar">✏️</button>
                        <button type="button" class="botao-icone perigo" data-excluir-cor="${esc(c.id)}" aria-label="Excluir">🗑️</button>
                    </span>
                </div>
            </div>`).join('')}</div>` : '<div class="vazio"><strong>Nenhuma cor ainda</strong>Toque em “+ Nova cor”.</div>'}`;
    const raiz = $('#conteudo');
    $('#nova-cor').addEventListener('click', () => editarCor(null));
    $$('[data-editar-cor]', raiz).forEach(b => b.addEventListener('click', () => editarCor(cores.find(c => c.id === b.dataset.editarCor))));
    $$('[data-excluir-cor]', raiz).forEach(b => b.addEventListener('click', () => { const c = cores.find(x => x.id === b.dataset.excluirCor); excluir('cores', c, c.nome); }));
    ligarOrdem(raiz);
}

function editarCor(cor) {
    const c = cor || { hex: '#d9ab4f', disponivel: true };
    abrirEditor({
        titulo: cor ? 'Editar cor' : 'Nova cor',
        html: `
            <div class="cor-amostra" id="ed-previa" style="height:90px;background:${fundoCor(c)}"></div>
            <div class="campo"><label for="ed-nome">Nome da cor *</label><input type="text" id="ed-nome" maxlength="60" value="${esc(c.nome)}" placeholder="Ex.: Rosa pink"></div>
            <div class="campo"><label for="ed-hex">Cor</label>
                <div class="seletor-cor"><input type="color" id="ed-hex-picker" value="${esc(c.hex)}" aria-label="Escolher cor"><input type="text" id="ed-hex" value="${esc(c.hex)}" maxlength="7"></div>
            </div>
            <label class="interruptor"><input type="checkbox" id="ed-bicolor" ${c.hex2 ? 'checked' : ''}><span class="trilho"></span><span>Duas cores (bicolor / degradê)</span></label>
            <div class="campo" id="bloco-hex2" ${c.hex2 ? '' : 'hidden'}><label for="ed-hex2">Segunda cor</label>
                <div class="seletor-cor"><input type="color" id="ed-hex2-picker" value="${esc(c.hex2 || '#ffffff')}" aria-label="Escolher segunda cor"><input type="text" id="ed-hex2" value="${esc(c.hex2 || '#ffffff')}" maxlength="7"></div>
            </div>
            <div class="campo"><label for="ed-acab">Acabamento (opcional)</label><input type="text" id="ed-acab" maxlength="40" list="lista-acab" value="${esc(c.acabamento)}" placeholder="Ex.: Seda"><datalist id="lista-acab">${ACABAMENTOS.map(a => `<option value="${a}">`).join('')}</datalist></div>
            <label class="interruptor"><input type="checkbox" id="ed-disp" ${c.disponivel !== false ? 'checked' : ''}><span class="trilho"></span><span>Disponível<small>Desligue quando o filamento acabar — some do site sem perder o cadastro</small></span></label>`,
        aoAbrir: () => {
            const ligar = (picker, texto) => {
                $(picker).addEventListener('input', () => { $(texto).value = $(picker).value; previa(); });
                $(texto).addEventListener('input', () => { if (/^#[0-9a-f]{6}$/i.test($(texto).value)) { $(picker).value = $(texto).value; previa(); } });
            };
            const previa = () => { $('#ed-previa').style.background = fundoCor({ hex: $('#ed-hex').value, hex2: $('#ed-bicolor').checked ? $('#ed-hex2').value : null }); };
            ligar('#ed-hex-picker', '#ed-hex');
            ligar('#ed-hex2-picker', '#ed-hex2');
            $('#ed-bicolor').addEventListener('change', () => { $('#bloco-hex2').hidden = !$('#ed-bicolor').checked; previa(); });
        },
        aoSalvar: async () => {
            const corpo = { nome: $('#ed-nome').value, hex: $('#ed-hex').value, hex2: $('#ed-bicolor').checked ? $('#ed-hex2').value : null, acabamento: $('#ed-acab').value, disponivel: $('#ed-disp').checked };
            const r = cor ? await api('PUT', `/admin/cores/${cor.id}`, corpo) : await api('POST', '/admin/cores', corpo);
            if (cor) Object.assign(cor, r.item); else D().cores.push(r.item);
            toast('Cor salva');
        }
    });
}

// ══════════ CATEGORIAS, DEPOIMENTOS, PERGUNTAS (listas simples) ══════════

function renderListaSimples({ col, titulo, sub, botao, vazio, linha, editar, nomeDe }) {
    const lista = D()[col];
    $('#conteudo').innerHTML = `
        <div class="cabeca"><div><h1>${titulo}</h1><p>${sub}</p></div><button class="botao botao-ouro" type="button" id="novo-item">${botao}</button></div>
        ${lista.length ? `<div class="lista">${lista.map((x, i) => `
            <div class="linha">
                ${linha(x)}
                <div class="acoes">
                    ${botoesOrdem(col, x, i, lista.length)}
                    <button type="button" class="botao-icone" data-editar="${esc(x.id)}" aria-label="Editar">✏️</button>
                    <button type="button" class="botao-icone perigo" data-excluir="${esc(x.id)}" aria-label="Excluir">🗑️</button>
                </div>
            </div>`).join('')}</div>` : `<div class="vazio">${vazio}</div>`}`;
    const raiz = $('#conteudo');
    $('#novo-item').addEventListener('click', () => editar(null));
    $$('[data-editar]', raiz).forEach(b => b.addEventListener('click', () => editar(lista.find(x => x.id === b.dataset.editar))));
    $$('.linha-info', raiz).forEach((el, i) => el.addEventListener('click', () => editar(lista[i])));
    $$('[data-excluir]', raiz).forEach(b => b.addEventListener('click', () => { const x = lista.find(y => y.id === b.dataset.excluir); excluir(col, x, nomeDe(x)); }));
    ligarOrdem(raiz);
}

function renderCategorias() {
    const uso = (id) => D().pecas.filter(p => p.categoriaId === id).length;
    renderListaSimples({
        col: 'categorias', titulo: 'Categorias', sub: 'Viram os filtros da galeria no site (só aparecem as que têm peças).', botao: '+ Nova categoria',
        vazio: '<strong>Nenhuma categoria</strong>Crie categorias como “Decoração” ou “Geek”.',
        linha: (c) => `<div class="linha-info"><strong>${esc(c.nome)}</strong><small>${uso(c.id)} peça${uso(c.id) === 1 ? '' : 's'}</small></div>`,
        nomeDe: (c) => c.nome,
        editar: (cat) => abrirEditor({
            titulo: cat ? 'Editar categoria' : 'Nova categoria',
            html: `<div class="campo"><label for="ed-nome">Nome *</label><input type="text" id="ed-nome" maxlength="60" value="${esc(cat && cat.nome)}"></div>`,
            aoSalvar: async () => {
                const r = cat ? await api('PUT', `/admin/categorias/${cat.id}`, { nome: $('#ed-nome').value }) : await api('POST', '/admin/categorias', { nome: $('#ed-nome').value });
                if (cat) Object.assign(cat, r.item); else D().categorias.push(r.item);
                toast('Categoria salva');
            }
        })
    });
}

function renderDepoimentos() {
    renderListaSimples({
        col: 'depoimentos', titulo: 'Depoimentos', sub: 'O que os clientes falaram. A seção só aparece no site quando houver pelo menos um.', botao: '+ Novo depoimento',
        vazio: '<strong>Nenhum depoimento ainda</strong>Copie aqui elogios reais que chegaram pelo WhatsApp ou Instagram (com a autorização do cliente).',
        linha: (d) => `<div class="miniatura">${d.fotoId ? `<img src="${urlMini(d.fotoId)}" alt="">` : esc(d.nome[0])}</div><div class="linha-info"><strong>${esc(d.nome)}${d.detalhe ? ` · <span style="font-weight:500;color:var(--texto-2)">${esc(d.detalhe)}</span>` : ''}</strong><small>${esc(d.texto)}</small></div>`,
        nomeDe: (d) => `depoimento de ${d.nome}`,
        editar: (dep) => abrirEditor({
            titulo: dep ? 'Editar depoimento' : 'Novo depoimento',
            fotos: dep && dep.fotoId ? [dep.fotoId] : [],
            maxFotos: 1,
            html: `
                <div class="campo"><span class="rotulo">Foto do cliente ou da peça (opcional)</span><div class="fotos" id="ed-fotos"></div></div>
                <div class="campo"><label for="ed-nome">Nome do cliente *</label><input type="text" id="ed-nome" maxlength="80" value="${esc(dep && dep.nome)}"></div>
                <div class="campo"><label for="ed-detalhe">Detalhe (opcional)</label><input type="text" id="ed-detalhe" maxlength="80" value="${esc(dep && dep.detalhe)}" placeholder="Ex.: Comprou o Presépio luminoso"></div>
                <div class="campo"><label for="ed-texto">Depoimento *</label><textarea id="ed-texto" maxlength="1200" rows="5">${esc(dep && dep.texto)}</textarea></div>`,
            aoSalvar: async (fotos) => {
                const corpo = { nome: $('#ed-nome').value, detalhe: $('#ed-detalhe').value, texto: $('#ed-texto').value, fotoId: fotos[0] || null };
                const r = dep ? await api('PUT', `/admin/depoimentos/${dep.id}`, corpo) : await api('POST', '/admin/depoimentos', corpo);
                if (dep) Object.assign(dep, r.item); else D().depoimentos.push(r.item);
                toast('Depoimento salvo');
            }
        })
    });
}

function renderFaq() {
    renderListaSimples({
        col: 'faq', titulo: 'Perguntas frequentes', sub: 'Aparecem na seção “Dúvidas” do site.', botao: '+ Nova pergunta',
        vazio: '<strong>Nenhuma pergunta</strong>A seção some do site enquanto estiver vazia.',
        linha: (f) => `<div class="linha-info"><strong>${esc(f.pergunta)}</strong><small>${esc(f.resposta)}</small></div>`,
        nomeDe: (f) => f.pergunta,
        editar: (item) => abrirEditor({
            titulo: item ? 'Editar pergunta' : 'Nova pergunta',
            html: `
                <div class="campo"><label for="ed-perg">Pergunta *</label><input type="text" id="ed-perg" maxlength="200" value="${esc(item && item.pergunta)}"></div>
                <div class="campo"><label for="ed-resp">Resposta *</label><textarea id="ed-resp" maxlength="2000" rows="6">${esc(item && item.resposta)}</textarea></div>`,
            aoSalvar: async () => {
                const corpo = { pergunta: $('#ed-perg').value, resposta: $('#ed-resp').value };
                const r = item ? await api('PUT', `/admin/faq/${item.id}`, corpo) : await api('POST', '/admin/faq', corpo);
                if (item) Object.assign(item, r.item); else D().faq.push(r.item);
                toast('Pergunta salva');
            }
        })
    });
}

// ══════════ CONFIGURAÇÕES ══════════

let logoTemp = undefined;

function renderConfig() {
    const c = D().config;
    logoTemp = undefined;
    const passos = [...(c.passos || [])];
    while (passos.length < 4) passos.push({ titulo: '', texto: '' });
    const campo = (id, rotulo, valor, { max = 200, area = false, dica = '', placeholder = '', tipo = 'text' } = {}) => `
        <div class="campo"><label for="${id}">${rotulo}</label>
            ${area ? `<textarea id="${id}" maxlength="${max}" rows="${max > 1000 ? 8 : 3}">${esc(valor)}</textarea>` : `<input type="${tipo}" id="${id}" maxlength="${max}" value="${esc(valor)}" placeholder="${esc(placeholder)}">`}
            ${dica ? `<span class="dica">${dica}</span>` : ''}
        </div>`;

    $('#conteudo').innerHTML = `
        <div class="cabeca"><div><h1>Configurações</h1><p>Textos e contatos que aparecem no site.</p></div></div>
        <form id="form-config" class="lista" style="gap:14px">
            <section class="secao-form">
                <h3>Marca</h3>
                <div class="campo"><span class="rotulo">Logo (opcional)</span>
                    <span class="dica">Sem logo, o site mostra “GALLAD 3D” em prata e dourado. Use uma imagem com fundo transparente ou preto.</span>
                    <div class="fotos" id="cfg-logo"></div>
                </div>
                <div class="duplo">${campo('cfg-nome', 'Nome da empresa', c.nomeEmpresa, { max: 60 })}${campo('cfg-slogan', 'Slogan', c.slogan, { max: 120 })}</div>
            </section>
            <section class="secao-form">
                <h3>Contato</h3>
                <div class="duplo">
                    ${campo('cfg-whats', 'WhatsApp com DDD', formatarTel(String(c.whatsapp || '').replace(/^55/, '')), { max: 20, tipo: 'tel', placeholder: '(47) 99621-1147' })}
                    ${campo('cfg-insta', 'Instagram', c.instagram, { max: 60, placeholder: 'gallad3d.oficial' })}
                </div>
                <div class="duplo">${campo('cfg-email', 'E-mail (opcional)', c.email, { max: 120, tipo: 'email' })}${campo('cfg-cidade', 'Cidade', c.cidade, { max: 80 })}</div>
                ${campo('cfg-msg', 'Mensagem pronta do WhatsApp', c.mensagemWhatsapp, { max: 300, area: true, dica: 'Texto que já aparece escrito quando o cliente toca em “Chamar no WhatsApp”.' })}
            </section>
            <section class="secao-form">
                <h3>Topo do site</h3>
                ${campo('cfg-htit', 'Título principal', c.heroTitulo, { max: 140 })}
                ${campo('cfg-htxt', 'Texto abaixo do título', c.heroTexto, { max: 400, area: true })}
            </section>
            <section class="secao-form">
                <h3>Quem somos</h3>
                ${campo('cfg-stit', 'Título', c.sobreTitulo, { max: 160 })}
                ${campo('cfg-stxt', 'Texto', c.sobreTexto, { max: 5000, area: true, dica: 'Deixe uma linha em branco entre os parágrafos.' })}
            </section>
            <section class="secao-form">
                <h3>Como funciona</h3>
                <p>Os passos do processo. Deixe o título vazio para remover um passo.</p>
                ${passos.slice(0, 6).map((p, i) => `
                    <div class="duplo" style="grid-template-columns:1fr 2fr">
                        ${campo(`cfg-p${i}t`, `Passo ${i + 1}`, p.titulo, { max: 60 })}
                        ${campo(`cfg-p${i}x`, 'Descrição', p.texto, { max: 300 })}
                    </div>`).join('')}
            </section>
            <p class="erro" id="cfg-erro"></p>
            <div><button type="submit" class="botao botao-ouro" id="cfg-salvar">Salvar configurações</button></div>
        </form>
        <div class="cabeca" style="margin-top:40px"><div><h1>Segurança</h1><p>Proteções do painel e cópia dos dados.</p></div></div>
        <div id="seguranca" class="lista" style="gap:14px"><div class="vazio">Carregando…</div></div>`;

    // Logo
    const desenharLogo = () => {
        const id = logoTemp === undefined ? c.logoId : logoTemp;
        $('#cfg-logo').innerHTML = id
            ? `<div class="foto" style="background:#000"><img src="${urlImg(id)}" alt="Logo" style="object-fit:contain"><div class="foto-acoes"><span></span><button type="button" id="tirar-logo" aria-label="Remover logo">✕</button></div></div>`
            : `<label class="foto-add"><span>+</span>Enviar logo<input type="file" accept="image/*" hidden id="input-logo"></label>`;
        $('#tirar-logo')?.addEventListener('click', () => { logoTemp = null; desenharLogo(); });
        $('#input-logo')?.addEventListener('change', async (e) => {
            const f = e.target.files[0]; if (!f) return;
            $('#cfg-logo').innerHTML = '<div class="foto enviando">Enviando…</div>';
            try { logoTemp = await enviarImagem(f); } catch (err) { toast(err.message, true); }
            desenharLogo();
        });
    };
    desenharLogo();

    renderSeguranca();

    $('#form-config').addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = $('#cfg-salvar');
        btn.disabled = true; $('#cfg-erro').textContent = '';
        const corpo = {
            nomeEmpresa: $('#cfg-nome').value, slogan: $('#cfg-slogan').value,
            whatsapp: $('#cfg-whats').value, instagram: $('#cfg-insta').value, email: $('#cfg-email').value, cidade: $('#cfg-cidade').value,
            mensagemWhatsapp: $('#cfg-msg').value, heroTitulo: $('#cfg-htit').value, heroTexto: $('#cfg-htxt').value,
            sobreTitulo: $('#cfg-stit').value, sobreTexto: $('#cfg-stxt').value,
            passos: passos.slice(0, 6).map((_, i) => ({ titulo: $(`#cfg-p${i}t`).value, texto: $(`#cfg-p${i}x`).value }))
        };
        if (logoTemp !== undefined) corpo.logoId = logoTemp;
        try {
            const antigoLogo = c.logoId;
            const r = await api('PUT', '/admin/config', corpo);
            D().config = r.config;
            if (logoTemp !== undefined && antigoLogo && antigoLogo !== logoTemp) api('DELETE', `/admin/imagens/${antigoLogo}`).catch(() => {});
            renderConfig();
            toast('Configurações salvas ✦');
        } catch (err) { $('#cfg-erro').textContent = err.message; }
        btn.disabled = false;
    });
}

// ══════════ SEGURANÇA ══════════

async function renderSeguranca() {
    const caixa = $('#seguranca');
    if (!caixa) return;
    let s;
    try { s = await api('GET', '/admin/seguranca'); } catch (e) { caixa.innerHTML = `<div class="vazio">${esc(e.message)}</div>`; return; }
    if (!$('#seguranca')) return;

    caixa.innerHTML = `
        <section class="secao-form">
            <h3>🔐 Verificação em duas etapas ${s.totpAtivo ? '<span class="etq verde">Ativada</span>' : '<span class="etq vermelha">Desativada</span>'}</h3>
            <p>Além da senha, o painel pede um código de 6 dígitos que muda a cada 30 segundos no celular (Google Authenticator, Microsoft Authenticator ou Authy). Mesmo que alguém descubra a senha, não consegue entrar.</p>
            ${s.totpDesativadoPorVariavel ? '<div class="aviso">⚠️ A verificação está desligada pela variável <strong>GALLAD_DESATIVAR_2FA</strong> na Vercel. Remova essa variável e reimplante assim que possível.</div>' : ''}
            <div id="area-2fa">
                ${s.totpAtivo
                    ? '<button type="button" class="botao botao-perigo pequeno" id="btn-desativar-2fa">Desativar</button>'
                    : '<button type="button" class="botao botao-ouro" id="btn-iniciar-2fa">Ativar verificação em duas etapas</button>'}
            </div>
        </section>
        <section class="secao-form">
            <h3>🕒 Últimos acessos ao painel</h3>
            <p>Se aparecer um acesso que não foi de vocês, troque a senha (ADMIN_SENHA na Vercel) e toque em “Sair de todos os aparelhos”.</p>
            ${(s.acessos || []).length ? `<div class="lista">${s.acessos.slice(0, 12).map(a => `
                <div class="linha" style="padding:8px 12px">
                    <div class="linha-info" style="cursor:default"><strong>${a.resultado === 'entrou' ? '✅ Entrou' : '⛔ ' + esc(a.resultado)}</strong><small>${dataHora(a.quando)} · IP ${esc(a.ip)} · ${esc(resumoAparelho(a.aparelho))}</small></div>
                </div>`).join('')}</div>` : '<p class="dica">Nenhum acesso registrado ainda.</p>'}
            <div><button type="button" class="botao botao-contorno pequeno" id="btn-sair-todos">Sair de todos os aparelhos</button></div>
        </section>
        <section class="secao-form">
            <h3>📦 Cópia de segurança</h3>
            <p>Baixa um arquivo com peças, cores, categorias, textos e pedidos (as fotos ficam no servidor). Guarde num lugar seguro: ele contém dados de clientes.</p>
            <div><a class="botao botao-contorno pequeno" href="/api/admin/backup" id="btn-backup">⬇️ Baixar backup</a></div>
        </section>`;

    $('#btn-sair-todos').addEventListener('click', async () => {
        if (!await confirmar('Encerrar a sessão em TODOS os aparelhos (inclusive este)?')) return;
        try { await api('POST', '/admin/sair-todos'); toast('Todos os aparelhos foram desconectados'); mostrarLogin(); } catch (e) { toast(e.message, true); }
    });
    $('#btn-backup').addEventListener('click', async (e) => {
        e.preventDefault();
        try {
            const r = await fetch('/api/admin/backup', { credentials: 'same-origin', headers: { 'X-Gallad': 'painel' } });
            if (!r.ok) throw new Error('Não foi possível gerar o backup');
            const url = URL.createObjectURL(await r.blob());
            const a = document.createElement('a');
            a.href = url; a.download = `gallad3d-backup-${new Date().toISOString().slice(0, 10)}.json`;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 2000);
        } catch (err) { toast(err.message, true); }
    });

    $('#btn-iniciar-2fa')?.addEventListener('click', async () => {
        try {
            const r = await api('POST', '/admin/2fa/iniciar');
            let qr = '';
            try { const q = window.qrcode(0, 'M'); q.addData(r.uri); q.make(); qr = q.createSvgTag({ cellSize: 5, margin: 3, scalable: true }); } catch { /* sem QR, usa a chave */ }
            $('#area-2fa').innerHTML = `
                <ol style="padding-left:20px;display:grid;gap:10px;color:var(--texto-2);font-size:.9rem">
                    <li>Instale o <strong>Google Authenticator</strong> (ou Microsoft Authenticator / Authy) no celular.</li>
                    <li>No aplicativo, toque em <strong>+</strong> → <strong>Ler código QR</strong> e aponte para o quadrado abaixo.<br>
                        <span class="dica">Não dá pra ler? Escolha “Inserir chave” e digite: <code style="user-select:all;color:var(--ouro-claro);word-break:break-all">${esc(r.segredo.replace(/(.{4})/g, '$1 ').trim())}</code></span></li>
                    <li>Digite o código de 6 dígitos que apareceu no aplicativo:</li>
                </ol>
                ${qr ? `<div style="background:#fff;border-radius:12px;padding:8px;width:220px;max-width:100%">${qr}</div>` : ''}
                <div class="duplo" style="max-width:420px;align-items:end">
                    <div class="campo"><label for="codigo-ativar">Código</label><input type="text" id="codigo-ativar" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="000000"></div>
                    <button type="button" class="botao botao-ouro" id="btn-confirmar-2fa">Confirmar e ativar</button>
                </div>
                <p class="erro" id="erro-2fa"></p>`;
            $('#btn-confirmar-2fa').addEventListener('click', async () => {
                try { const x = await api('POST', '/admin/2fa/ativar', { codigo: $('#codigo-ativar').value }); toast(x.mensagem + ' 🔐'); renderSeguranca(); }
                catch (err) { $('#erro-2fa').textContent = err.message; }
            });
        } catch (e) { toast(e.message, true); }
    });

    $('#btn-desativar-2fa')?.addEventListener('click', () => {
        $('#area-2fa').innerHTML = `
            <p class="dica">Para desativar, confirme a senha do painel e o código atual do aplicativo.</p>
            <div class="duplo" style="max-width:520px">
                <div class="campo"><label for="desat-senha">Senha do painel</label><input type="password" id="desat-senha" autocomplete="current-password" style="width:100%;min-height:46px;padding:10px 14px;border-radius:12px;background:var(--preto);border:1px solid var(--borda-forte)"></div>
                <div class="campo"><label for="desat-codigo">Código</label><input type="text" id="desat-codigo" inputmode="numeric" maxlength="6"></div>
            </div>
            <div><button type="button" class="botao botao-perigo pequeno" id="btn-confirmar-desativar">Desativar verificação</button></div>
            <p class="erro" id="erro-2fa"></p>`;
        $('#btn-confirmar-desativar').addEventListener('click', async () => {
            try { const x = await api('POST', '/admin/2fa/desativar', { senha: $('#desat-senha').value, codigo: $('#desat-codigo').value }); toast(x.mensagem); renderSeguranca(); }
            catch (err) { $('#erro-2fa').textContent = err.message; }
        });
    });
}

function resumoAparelho(ua) {
    ua = String(ua || '');
    const so = /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Outro';
    const nav = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Navegador';
    return `${nav} · ${so}`;
}

// ══════════ EDITOR (gaveta reutilizável) ══════════

let editor = null;

function abrirEditor({ titulo, html, aoSalvar, aoAbrir, fotos = null, maxFotos = 12 }) {
    editor = { aoSalvar, fotos: fotos ? [...fotos] : null, novas: new Set(), maxFotos, enviando: 0 };
    $('#editor-titulo').textContent = titulo;
    $('#editor-corpo').innerHTML = html;
    $('#editor-erro').textContent = '';
    $('#gaveta').hidden = false;
    document.body.classList.add('travado');
    if (editor.fotos) desenharFotos();
    if (aoAbrir) aoAbrir();
    $('#editor-corpo').scrollTop = 0;
    setTimeout(() => { if (matchMedia('(hover: hover)').matches) $('#editor-corpo input[type="text"]')?.focus(); }, 80);
}

function desenharFotos() {
    const caixa = $('#ed-fotos');
    if (!caixa) return;
    const f = editor.fotos;
    caixa.innerHTML = f.map((id, i) => `
        <div class="foto">
            <img src="${urlMini(id)}" alt="Foto ${i + 1}">
            ${i === 0 && editor.maxFotos > 1 ? '<span class="capa">Capa</span>' : ''}
            <div class="foto-acoes">
                ${editor.maxFotos > 1 ? `<button type="button" data-foto-mover="-1" data-i="${i}" aria-label="Mover para a esquerda" ${i === 0 ? 'disabled' : ''}>←</button>` : '<span></span>'}
                <button type="button" data-foto-tirar="${i}" aria-label="Remover foto">✕</button>
                ${editor.maxFotos > 1 ? `<button type="button" data-foto-mover="1" data-i="${i}" aria-label="Mover para a direita" ${i === f.length - 1 ? 'disabled' : ''}>→</button>` : ''}
            </div>
        </div>`).join('') +
        Array.from({ length: editor.enviando }, () => '<div class="foto enviando">Enviando…</div>').join('') +
        (f.length + editor.enviando < editor.maxFotos ? `<label class="foto-add"><span>+</span>${editor.maxFotos > 1 ? 'Adicionar fotos' : 'Escolher foto'}<input type="file" accept="image/*" ${editor.maxFotos > 1 ? 'multiple' : ''} hidden id="input-fotos"></label>` : '');

    $$('[data-foto-mover]', caixa).forEach(b => b.addEventListener('click', () => {
        const i = Number(b.dataset.i), j = i + Number(b.dataset.fotoMover);
        [f[i], f[j]] = [f[j], f[i]];
        desenharFotos();
    }));
    $$('[data-foto-tirar]', caixa).forEach(b => b.addEventListener('click', () => { f.splice(Number(b.dataset.fotoTirar), 1); desenharFotos(); }));
    $('#input-fotos', caixa)?.addEventListener('change', async (e) => {
        const arquivos = [...e.target.files].slice(0, editor.maxFotos - f.length);
        const ed = editor;
        ed.enviando += arquivos.length;
        desenharFotos();
        for (const arq of arquivos) {
            try {
                const id = await enviarImagem(arq);
                ed.novas.add(id);
                if (editor === ed) ed.fotos.push(id); else api('DELETE', `/admin/imagens/${id}`).catch(() => {});
            } catch (err) { toast(err.message, true); }
            ed.enviando--;
            if (editor === ed) desenharFotos();
        }
    });
}

function fecharEditor(cancelado) {
    if (!editor) return;
    // Fotos enviadas nesta edição que não ficaram salvas são apagadas
    const ficaram = cancelado ? new Set() : new Set(editor.fotos || []);
    for (const id of editor.novas) if (!ficaram.has(id)) api('DELETE', `/admin/imagens/${id}`).catch(() => {});
    editor = null;
    $('#gaveta').hidden = true;
    document.body.classList.remove('travado');
}

function iniciarEditor() {
    document.addEventListener('click', (e) => { if (e.target.closest('[data-fechar-gaveta]')) fecharEditor(true); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && editor) fecharEditor(true); });
    $('#form-editor').addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!editor) return;
        if (editor.enviando) { $('#editor-erro').textContent = 'Espere as fotos terminarem de enviar.'; return; }
        const btn = $('#btn-salvar');
        btn.disabled = true; btn.textContent = 'Salvando…';
        $('#editor-erro').textContent = '';
        try {
            await editor.aoSalvar(editor.fotos ? [...editor.fotos] : []);
            fecharEditor(false);
            renderizar();
        } catch (err) { $('#editor-erro').textContent = err.message; }
        btn.disabled = false; btn.textContent = 'Salvar';
    });
}

// ══════════ Início ══════════

async function iniciar() {
    iniciarLogin();
    iniciarAbas();
    iniciarEditor();
    try { await abrirPainel(); } catch (e) { if ($('#tela-login').hidden) { mostrarLogin(); if (!/Sessão/.test(e.message)) $('#login-erro').textContent = e.message; } }
}

document.addEventListener('DOMContentLoaded', iniciar);
