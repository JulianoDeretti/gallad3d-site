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
// Partes do site que podem ser ligadas e desligadas
const GRUPOS_VISIVEL = [
    ['Seções da página', [
        ['carregador', 'Tela de carregamento', 'A animação do logo GD ao abrir o site'],
        ['abertura', 'Abertura de cinema', 'A peça sendo "impressa" conforme rola a página'],
        ['faixa', 'Faixa de destaques', 'A faixa dourada com as frases que passam'],
        ['destaques', 'Vitrine de destaques'],
        ['pecas', 'Portfólio (todas as peças)'],
        ['ocasioes', 'Uma peça para cada ocasião'],
        ['filamentos', 'Filamentos e cores'],
        ['comoFunciona', 'Como funciona'],
        ['sobMedida', 'Sob medida / orçamento'],
        ['sobre', 'Quem somos'],
        ['depoimentos', 'Depoimentos'],
        ['duvidas', 'Dúvidas frequentes'],
        ['contato', 'Contato'],
        ['whatsFlutuante', 'Botão flutuante do WhatsApp']
    ]],
    ['Portfólio e cartões das peças', [
        ['busca', 'Campo de busca'],
        ['filtroCategorias', 'Filtro por categoria'],
        ['filtroFilamento', 'Filtro por filamento'],
        ['contagem', 'Quantidade de peças', 'Os números ao lado das categorias (ex.: Natal 6)'],
        ['precoCartao', 'Preço nos cartões'],
        ['coresCartao', 'Bolinhas de cor nos cartões'],
        ['selos', 'Selos (Foto 3D, Giro 360°, Personalizável…)'],
        ['qtdFotos', 'Quantidade de fotos ("3 fotos")']
    ]],
    ['Página de cada peça', [
        ['preco', 'Preço'],
        ['filamento', 'Escolher o filamento'],
        ['quantidade', 'Escolher a quantidade'],
        ['personalizacao', 'Campo de personalização'],
        ['ficha', 'Ficha (material, tamanho, prazo…)'],
        ['botaoWhats', 'Botão "Pedir pelo WhatsApp"'],
        ['botaoOrcamento', 'Botão "Pedir orçamento pelo site"'],
        ['compartilhar', 'Botão compartilhar'],
        ['giro', 'Giro 360° (vídeo)'],
        ['modelo3d', 'Modelo 3D'],
        ['foto3d', 'Foto 3D']
    ]]
];

const ehExemplo = (id) => String(id).startsWith('ex-');
const urlImg = (id) => ehExemplo(id) ? `/exemplos/${encodeURIComponent(id)}.webp` : '/api/imagens/' + encodeURIComponent(id);
const urlMini = (id) => ehExemplo(id) ? `/exemplos/${encodeURIComponent(id)}-m.webp` : urlImg(id) + '/m';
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
            const corpo = { email: $('#login-email').value.trim(), senha: $('#senha').value };
            if (!$('#bloco-2fa').hidden) corpo.codigo = $('#codigo-2fa').value.trim();
            const r = await fetch('/api/conta/entrar', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Gallad': 'painel' }, body: JSON.stringify(corpo) });
            const d = await r.json().catch(() => ({}));
            if (d.precisa2fa) {
                $('#bloco-2fa').hidden = false;
                $('#codigo-2fa').value = '';
                $('#codigo-2fa').focus();
            }
            if (!r.ok) throw new Error(d.erro || 'Não foi possível entrar');
            if (!d.usuario || d.usuario.papel !== 'admin') {
                await fetch('/api/conta/sair', { method: 'POST', credentials: 'same-origin', headers: { 'X-Gallad': 'painel' } });
                throw new Error('Esta conta não tem acesso ao painel. Clientes usam a área “Minha conta” do site.');
            }
            $('#senha').value = '';
            $('#codigo-2fa').value = '';
            $('#bloco-2fa').hidden = true;
            await abrirPainel();
        } catch (err) { $('#login-erro').textContent = err.message; }
        btn.disabled = false; btn.textContent = 'Entrar';
    });
    $('#btn-sair').addEventListener('click', async () => {
        try { await fetch('/api/conta/sair', { method: 'POST', credentials: 'same-origin', headers: { 'X-Gallad': 'painel' } }); } catch { /* ok */ }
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
    ({ pecas: renderPecas, pedidos: renderPedidos, filamentos: renderFilamentos, categorias: renderCategorias, usuarios: renderUsuarios, depoimentos: renderDepoimentos, faq: renderFaq, config: renderConfig })[estado.aba]();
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
        if (['cores', 'categorias', 'filamentos'].includes(col)) await recarregar(); else renderizar();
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
    const { pecas, categorias } = D();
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
        ${exemplos ? `<div class="aviso">✦ <span><strong>${exemplos} peças de exemplo</strong> (peças que vocês já venderam, com fotos tratadas). Confira nome, descrição e <strong>preencha os preços</strong> — estão como “sob consulta”. Ao salvar, a etiqueta “Exemplo” some.</span></div>` : ''}
        <div class="ferramentas">
            <input type="search" id="busca-pecas" placeholder="Buscar peça…" value="${esc(f.busca)}">
            <select id="filtro-cat" class="seletor" aria-label="Categoria">
                <option value="todas">Todas as categorias</option>
                ${categorias.map(c => `<option value="${esc(c.id)}" ${f.cat === c.id ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}
                <option value="sem" ${f.cat === 'sem' ? 'selected' : ''}>Sem categoria</option>
            </select>
        </div>
        ${lista.length ? `<div class="lista">${lista.map((p, i) => {
            return `
            <div class="linha ${p.publicada === false ? 'apagada' : ''}">
                <div class="miniatura">${p.fotos && p.fotos[0] ? `<img src="${urlMini(p.fotos[0])}" alt="" loading="lazy">` : esc(p.nome[0])}</div>
                <div class="linha-info" data-editar-peca="${esc(p.id)}">
                    <strong>${esc(p.nome)}</strong>
                    <small>${esc([catNome(p.categoriaId) || 'Sem categoria', resumoPrecos(p), `${(p.fotos || []).length} foto${(p.fotos || []).length === 1 ? '' : 's'}`].join(' · '))}</small>
                    <div class="etiquetas">
                        ${p.publicada === false ? '<span class="etq vermelha">Oculta</span>' : ''}
                        ${p.destaque ? '<span class="etq ouro-e">Destaque</span>' : ''}
                        ${p.personalizavel ? '<span class="etq azul">Personalizável</span>' : ''}
                        ${p.disponibilidade ? `<span class="etq ${p.disponibilidade === 'pronta' ? 'verde' : ''}">${DISP[p.disponibilidade]}</span>` : ''}
                        ${p.exemplo ? '<span class="etq">Exemplo</span>' : ''}
                        ${!(p.fotos || []).length ? '<span class="etq vermelha">Sem foto</span>' : ''}
                        ${p.modelo ? '<span class="etq ouro-e">3D 360°</span>' : ''}
                        ${(p.giro || []).length ? '<span class="etq ouro-e">Giro 360°</span>' : ''}
                        ${p.escolhaCor === false ? '<span class="etq">Cor fixa</span>' : ''}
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

function resumoPrecos(p) {
    const { filamentos } = D();
    const partes = (p.tipos || []).map(t => {
        const f = filamentos.find(x => x.id === t);
        if (!f) return null;
        const v = (p.precos || {})[t];
        return `${f.nome.split(' ')[0]} ${typeof v === 'number' ? moeda(v) : 'consulta'}`;
    }).filter(Boolean);
    return partes.length ? partes.join(' / ') : 'Sem filamento';
}

function editarPeca(peca) {
    const { categorias, filamentos } = D();
    const p = peca || { publicada: true, tipos: filamentos[0] ? [filamentos[0].id] : [], precos: {}, fotos: [] };
    abrirEditor({
        titulo: peca ? 'Editar peça' : 'Nova peça',
        fotos: p.fotos || [],
        modelo: p.modelo || null,
        html: `
            <div class="campo">
                <span class="rotulo">Fotos</span>
                <span class="dica">A primeira foto é a capa. No site, as fotos aparecem num carrossel 3D giratório.</span>
                <div class="fotos" id="ed-fotos"></div>
            </div>
            <div class="secao-form">
                <h3>🔄 Giro 360° com vídeo do celular</h3>
                <p>Coloque a peça num prato giratório (ou gire devagar com a mão, com o celular parado) e grave um vídeo curto, de 5 a 20 segundos. O site tira as fotos do vídeo sozinho e o cliente gira a peça arrastando o dedo — é a peça real, girando de verdade.</p>
                <div id="ed-giro"></div>
            </div>
            <div class="secao-form">
                <h3>↩️ Foto das costas (opcional)</h3>
                <p>Uma foto da parte de trás da peça, tirada do mesmo jeito que a foto principal (mesma distância e fundo liso). Com ela, a Foto 3D gira 360°: o cliente vê a frente e as costas.</p>
                <div class="fotos" id="ed-costas"></div>
            </div>
            <div class="secao-form">
                <h3>✂️ Foto sem fundo (opcional)</h3>
                <p>Uma foto da peça em PNG com fundo transparente (dá para fazer no remove.bg ou no app de fotos do iPhone). Ela aparece na abertura do site, na vitrine de destaques e na Foto 3D. Sem ela, a Foto 3D separa a peça do fundo sozinha — funciona melhor com fundo liso.</p>
                <div class="fotos" id="ed-recorte"></div>
            </div>
            <div class="secao-form">
                <h3>🧊 Modelo 3D (360°)</h3>
                <p>Envie o arquivo da peça (STL, 3MF, OBJ ou GLB). O cliente gira a peça e vê ela mudar de cor e acabamento conforme o filamento escolhido.</p>
                <div id="ed-modelo"></div>
            </div>
            <div class="campo"><label for="ed-nome">Nome da peça *</label><input type="text" id="ed-nome" maxlength="120" value="${esc(p.nome)}" required></div>
            <div class="campo"><label for="ed-desc">Descrição</label><textarea id="ed-desc" maxlength="3000" rows="4" placeholder="Conte o que é a peça, para que serve, detalhes…">${esc(p.descricao)}</textarea></div>
            <div class="duplo">
                <div class="campo"><label for="ed-cat">Categoria</label>
                    <select id="ed-cat"><option value="">Sem categoria</option>${categorias.map(c => `<option value="${esc(c.id)}" ${p.categoriaId === c.id ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select>
                </div>
                <div class="campo"><label for="ed-dim">Tamanho</label><input type="text" id="ed-dim" maxlength="120" value="${esc(p.dimensoes)}" placeholder="Ex.: 12 cm de altura"></div>
            </div>
            <div class="secao-form">
                <h3>💰 Filamentos e preços</h3>
                <p>Marque em quais filamentos esta peça é feita e o preço em cada um. Deixe o preço vazio para “sob consulta”. As cores aparecem sozinhas, conforme as cores cadastradas em cada filamento.</p>
                ${filamentos.length ? `<div class="precos-tipos">${filamentos.map(f => `
                    <div class="preco-tipo">
                        <label class="interruptor"><input type="checkbox" data-tipo-peca="${esc(f.id)}" ${(p.tipos || []).includes(f.id) ? 'checked' : ''}><span class="trilho"></span><span>${esc(f.nome)}<small>${D().cores.filter(c => c.tipoId === f.id).length} cores</small></span></label>
                        <div class="prefixo"><span>R$</span><input type="text" inputmode="decimal" data-preco-tipo="${esc(f.id)}" value="${typeof (p.precos || {})[f.id] === 'number' ? String(p.precos[f.id]).replace('.', ',') : ''}" placeholder="sob consulta"></div>
                    </div>`).join('')}</div>` : '<span class="dica">Cadastre os tipos de filamento na aba “Filamentos” primeiro.</span>'}
                <label class="interruptor"><input type="checkbox" id="ed-apartir" ${p.precoAPartir ? 'checked' : ''}><span class="trilho"></span><span>Mostrar como “a partir de”<small>Para peças cujo preço varia por tamanho ou personalização</small></span></label>
 ${[['preco', 'Mostrar o preço desta peça'], ['filamento', 'Cliente escolhe o filamento'], ['quantidade', 'Cliente escolhe a quantidade'], ['compartilhar', 'Botão compartilhar']].map(([k, nome]) => `
                <label class="interruptor"><input type="checkbox" data-opcao="${k}" ${(p.opcoes || {})[k] !== false ? 'checked' : ''}><span class="trilho"></span><span>${nome}</span></label>`).join('')}
                <label class="interruptor"><input type="checkbox" id="ed-escolhacor" ${p.escolhaCor !== false ? 'checked' : ''}><span class="trilho"></span><span>Cliente escolhe a cor desta peça<small>Desligue para peças pintadas à mão ou com cores fixas — o site mostra “feita com as cores da foto”.${D().config.clienteEscolheCor === false || D().config.mostrarCores === false ? ' <strong>Atenção: a escolha de cor está desligada para o site todo em Configurações.</strong>' : ''}</small></span></label>
            </div>
            <div class="duplo">
                <div class="campo"><label for="ed-disp">Disponibilidade</label>
                    <select id="ed-disp">${Object.entries(DISP).map(([k, n]) => `<option value="${k}" ${(p.disponibilidade || '') === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
                </div>
                <div class="campo"><label for="ed-prazo">Prazo de produção</label><input type="text" id="ed-prazo" maxlength="80" value="${esc(p.prazo)}" placeholder="Ex.: 3 a 5 dias úteis"></div>
            </div>
            <div class="campo"><label for="ed-mat">Observação de material (opcional)</label><input type="text" id="ed-mat" maxlength="80" list="lista-materiais" value="${esc(p.material)}" placeholder="Ex.: PLA com base de PETG"><datalist id="lista-materiais">${MATERIAIS.map(m => `<option value="${esc(m)}">`).join('')}</datalist></div>
            <div class="secao-form">
                <label class="interruptor"><input type="checkbox" id="ed-pub" ${p.publicada !== false ? 'checked' : ''}><span class="trilho"></span><span>Mostrar no site<small>Desligue para esconder sem apagar</small></span></label>
                <label class="interruptor"><input type="checkbox" id="ed-dest" ${p.destaque ? 'checked' : ''}><span class="trilho"></span><span>Destaque<small>Aparece em “As queridinhas do momento”</small></span></label>
                <label class="interruptor"><input type="checkbox" id="ed-pers" ${p.personalizavel ? 'checked' : ''}><span class="trilho"></span><span>Personalizável<small>O cliente pode escrever um nome ou frase no pedido</small></span></label>
            </div>`,
        aoAbrir: () => {
            editor.giro = [...(p.giro || [])];
            editor.giroCompleto = Boolean(p.giroCompleto);
            editor.recorte = p.recorte || null;
            editor.fotoCostas = p.fotoCostas || null;
            editor.extras = new Set();
            desenharGiro();
            desenharRecorte();
            desenharCostas();
            desenharModelo();
            $$('[data-preco-tipo]').forEach(i => i.addEventListener('input', () => { const c = $(`[data-tipo-peca="${i.dataset.precoTipo}"]`); if (i.value.trim()) c.checked = true; }));
        },
        aoSalvar: async (fotos) => {
            const tipos = $$('[data-tipo-peca]:checked').map(c => c.dataset.tipoPeca);
            const precos = {};
            for (const t of tipos) {
                const v = $(`[data-preco-tipo="${t}"]`).value.trim().replace(/\./g, '').replace(',', '.');
                precos[t] = v === '' ? null : v;
            }
            const corpo = {
                nome: $('#ed-nome').value,
                descricao: $('#ed-desc').value,
                categoriaId: $('#ed-cat').value,
                material: $('#ed-mat').value,
                dimensoes: $('#ed-dim').value,
                tipos, precos,
                precoAPartir: $('#ed-apartir').checked,
                disponibilidade: $('#ed-disp').value,
                prazo: $('#ed-prazo').value,
                fotos,
                modeloId: editor.modelo ? editor.modelo.id : null,
                giro: editor.giro,
                giroCompleto: editor.giroCompleto,
                recorte: editor.recorte,
                fotoCostas: editor.fotoCostas,
                escolhaCor: $('#ed-escolhacor').checked,
                opcoes: Object.fromEntries($$('[data-opcao]').map(el => [el.dataset.opcao, el.checked])),
                publicada: $('#ed-pub').checked,
                destaque: $('#ed-dest').checked,
                personalizavel: $('#ed-pers').checked
            };
            if (!corpo.nome.trim()) { $('#ed-nome').focus(); throw new Error('Dê um nome para a peça'); }
            if (!tipos.length) throw new Error('Marque pelo menos um filamento');
            const r = peca ? await api('PUT', `/admin/pecas/${peca.id}`, corpo) : await api('POST', '/admin/pecas', corpo);
            if (peca) Object.assign(peca, r.item); else D().pecas.unshift(r.item);
            toast(peca ? 'Peça atualizada' : 'Peça adicionada ao portfólio ✦');
        }
    });
}

// ─── Giro 360°: tira as fotos de um vídeo, direto no navegador ───
function desenharGiro() {
    const caixa = $('#ed-giro');
    if (!caixa || !editor) return;
    const g = editor.giro;
    if (editor.extraindo) { caixa.innerHTML = `<div class="modelo-status"><span class="girador-mini"></span><span id="giro-progresso">${esc(editor.extraindo)}</span></div>`; return; }
    caixa.innerHTML = g.length ? `
        <div class="giro-previa" id="giro-previa" title="Arraste para girar"><img src="${urlImg(g[0])}" alt="Prévia do giro" draggable="false"></div>
        <div class="modelo-info">
            <span>✅ <strong>${g.length} quadros</strong> · arraste a prévia para testar</span>
            <span class="mini-botoes"><label class="botao botao-contorno pequeno">Trocar vídeo<input type="file" accept="video/*" hidden id="input-giro"></label><button type="button" class="botao botao-texto pequeno" id="tirar-giro">Remover</button></span>
        </div>
        <label class="interruptor"><input type="checkbox" id="giro-completo" ${editor.giroCompleto ? 'checked' : ''}><span class="trilho"></span><span>O vídeo dá a volta completa na peça<small>Ligado: o giro continua sem parar. Desligado: vai e volta.</small></span></label>`
        : `<label class="foto-add modelo-add"><span>🔄</span>Enviar vídeo da peça girando<small>MP4 ou MOV · até 2 minutos</small><input type="file" accept="video/*" hidden id="input-giro"></label>
           <div class="campo" style="margin-top:8px"><label for="giro-qtd">Quantidade de quadros</label><select id="giro-qtd"><option value="24">24 — mais leve</option><option value="36" selected>36 — recomendado</option><option value="48">48 — mais suave</option></select></div>`;
    $('#tirar-giro')?.addEventListener('click', () => { editor.giro = []; desenharGiro(); });
    $('#giro-completo')?.addEventListener('change', (e) => { editor.giroCompleto = e.target.checked; });
    $('#input-giro')?.addEventListener('change', (e) => { const f = e.target.files[0]; if (f) enviarGiro(f, Number(($('#giro-qtd') || {}).value || 36)); });
    const prev = $('#giro-previa');
    if (prev) {
        let arr = false;
        const ver = (x) => { const r = prev.getBoundingClientRect(); const k = Math.floor(Math.max(0, Math.min(.999, (x - r.left) / r.width)) * g.length); $('img', prev).src = urlImg(g[k]); };
        prev.addEventListener('pointerdown', (e) => { arr = true; prev.setPointerCapture(e.pointerId); ver(e.clientX); });
        prev.addEventListener('pointermove', (e) => { if (arr || e.pointerType === 'mouse') ver(e.clientX); });
        prev.addEventListener('pointerup', () => { arr = false; });
    }
}

function quadroParaDataUrl(canvas) {
    let d = canvas.toDataURL('image/webp', 0.8);
    if (!d.startsWith('data:image/webp')) d = canvas.toDataURL('image/jpeg', 0.82);
    return d;
}

async function extrairQuadros(arquivo, n, aviso) {
    const url = URL.createObjectURL(arquivo);
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    try {
        await new Promise((ok, falha) => { v.onloadeddata = ok; v.onerror = () => falha(new Error('Não consegui abrir este vídeo. Grave em MP4 (Android) ou MOV/H.264 (iPhone, em “Mais compatível”).')); });
        const dur = v.duration;
        if (!isFinite(dur) || dur < 1) throw new Error('Vídeo curto demais.');
        if (dur > 125) throw new Error('Vídeo longo demais — use até 2 minutos.');
        const e = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(v.videoWidth * e); c.height = Math.round(v.videoHeight * e);
        const ctx = c.getContext('2d');
        const quadros = [];
        for (let i = 0; i < n; i++) {
            const t = Math.min(dur - 0.05, dur * (0.01 + 0.98 * i / (n - 1)));
            await new Promise((ok) => { v.onseeked = ok; v.currentTime = t; });
            ctx.drawImage(v, 0, 0, c.width, c.height);
            quadros.push(quadroParaDataUrl(c));
            aviso(`Tirando fotos do vídeo… ${i + 1}/${n}`);
        }
        return quadros;
    } finally { URL.revokeObjectURL(url); }
}

async function enviarGiro(arquivo, n) {
    const ed = editor;
    const progresso = (t) => { ed.extraindo = t; if (editor === ed) { const el = $('#giro-progresso'); if (el) el.textContent = t; else desenharGiro(); } };
    try {
        if (arquivo.size > 400 * 1024 * 1024) throw new Error('Vídeo grande demais (máximo 400 MB).');
        progresso('Abrindo o vídeo…');
        const quadros = await extrairQuadros(arquivo, n, progresso);
        const ids = [];
        for (let i = 0; i < quadros.length; i++) {
            progresso(`Enviando quadros… ${Math.round((i / quadros.length) * 100)}%`);
            const r = await api('POST', '/admin/imagens', { dataUrl: quadros[i] });
            ids.push(r.id); ed.extras.add(r.id);
        }
        ed.giro = ids;
        toast('Giro 360° pronto ✦ Arraste a prévia para testar');
    } catch (e) { toast(e.message || 'Não consegui usar este vídeo', true); }
    ed.extraindo = null;
    if (editor === ed) desenharGiro();
}

// ─── Foto sem fundo (mantém a transparência) ───
function comprimirComAlfa(arquivo, max = 1000) {
    return new Promise((ok, falha) => {
        const url = URL.createObjectURL(arquivo);
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(url);
            const e = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
            const c = document.createElement('canvas');
            c.width = Math.round(img.naturalWidth * e); c.height = Math.round(img.naturalHeight * e);
            const ctx = c.getContext('2d');
            ctx.drawImage(img, 0, 0, c.width, c.height);
            const d = ctx.getImageData(0, 0, c.width, c.height).data;
            let transparentes = 0;
            for (let i = 3; i < d.length; i += 4 * 7) if (d[i] < 20) transparentes++;
            if (transparentes < d.length / 4 / 7 * 0.05) return falha(new Error('Esta imagem não tem fundo transparente. Use um PNG sem fundo.'));
            let r = c.toDataURL('image/webp', 0.88);
            if (!r.startsWith('data:image/webp') || r.length > 1000 * 1024) r = c.toDataURL('image/png');
            if (r.length > 1400 * 1024) return falha(new Error('Imagem grande demais. Diminua e tente de novo.'));
            ok(r);
        };
        img.onerror = () => { URL.revokeObjectURL(url); falha(new Error('Não consegui abrir a imagem')); };
        img.src = url;
    });
}

function desenharRecorte() {
    const caixa = $('#ed-recorte');
    if (!caixa || !editor) return;
    const id = editor.recorte;
    caixa.innerHTML = editor.enviandoRecorte ? '<div class="foto enviando">Enviando…</div>' : id
        ? `<div class="foto foto-xadrez"><img src="${urlImg(id)}" alt="Foto sem fundo" style="object-fit:contain"><div class="foto-acoes"><span></span><button type="button" id="tirar-recorte" aria-label="Remover">✕</button></div></div>`
        : `<label class="foto-add"><span>+</span>PNG sem fundo<input type="file" accept="image/png,image/webp" hidden id="input-recorte"></label>`;
    $('#tirar-recorte')?.addEventListener('click', () => { editor.recorte = null; desenharRecorte(); });
    $('#input-recorte')?.addEventListener('change', async (e) => {
        const f = e.target.files[0]; if (!f) return;
        const ed = editor; ed.enviandoRecorte = true; desenharRecorte();
        try {
            const dataUrl = await comprimirComAlfa(f);
            const r = await api('POST', '/admin/imagens', { dataUrl });
            ed.extras.add(r.id); ed.recorte = r.id;
        } catch (err) { toast(err.message, true); }
        ed.enviandoRecorte = false;
        if (editor === ed) desenharRecorte();
    });
}

// ─── Foto das costas ───
function desenharCostas() {
    const caixa = $('#ed-costas');
    if (!caixa || !editor) return;
    const id = editor.fotoCostas;
    caixa.innerHTML = editor.enviandoCostas ? '<div class="foto enviando">Enviando…</div>' : id
        ? `<div class="foto"><img src="${urlMini(id)}" alt="Foto das costas"><div class="foto-acoes"><span></span><button type="button" id="tirar-costas" aria-label="Remover">✕</button></div></div>`
        : `<label class="foto-add"><span>+</span>Foto das costas<input type="file" accept="image/*" hidden id="input-costas"></label>`;
    $('#tirar-costas')?.addEventListener('click', () => { editor.fotoCostas = null; desenharCostas(); });
    $('#input-costas')?.addEventListener('change', async (e) => {
        const f = e.target.files[0]; if (!f) return;
        const ed = editor; ed.enviandoCostas = true; desenharCostas();
        try { const id2 = await enviarImagem(f); ed.extras.add(id2); ed.fotoCostas = id2; } catch (err) { toast(err.message, true); }
        ed.enviandoCostas = false;
        if (editor === ed) desenharCostas();
    });
}

// ─── Modelo 3D no editor ───
let visorAdmin = null;
function desenharModelo() {
    const caixa = $('#ed-modelo');
    if (!caixa || !editor) return;
    if (visorAdmin) { visorAdmin.destruir(); visorAdmin = null; }
    const m = editor.modelo;
    if (editor.enviandoModelo) {
        caixa.innerHTML = `<div class="modelo-status"><span class="girador-mini"></span><span id="modelo-progresso">${esc(editor.enviandoModelo)}</span></div>`;
        return;
    }
    caixa.innerHTML = m ? `
        <div class="visor-admin" id="visor-admin"><span class="dica" style="padding:20px">Carregando prévia…</span></div>
        <div class="modelo-info">
            <span>✅ <strong>${esc(m.nomeArquivo || 'Modelo 3D')}</strong> · ${Number(m.triangulos || 0).toLocaleString('pt-BR')} triângulos${m.medidas ? ` · ${m.medidas.map(n => String(n).replace('.', ',')).join(' × ')} (unid. do arquivo)` : ''}</span>
            <span class="mini-botoes"><label class="botao botao-contorno pequeno">Trocar<input type="file" accept=".stl,.3mf,.obj,.glb" hidden id="input-modelo"></label><button type="button" class="botao botao-texto pequeno" id="tirar-modelo">Remover</button></span>
        </div>`
        : `<label class="foto-add modelo-add"><span>🧊</span>Enviar arquivo 3D<small>STL · 3MF · OBJ · GLB</small><input type="file" accept=".stl,.3mf,.obj,.glb" hidden id="input-modelo"></label>`;
    $('#tirar-modelo')?.addEventListener('click', () => { editor.modelo = null; desenharModelo(); });
    $('#input-modelo')?.addEventListener('change', (e) => { const f = e.target.files[0]; if (f) enviarModelo(f); });
    if (m) mostrarPreviaModelo(m);
}

async function mostrarPreviaModelo(m) {
    try {
        const visor = await import('/js/visor3d.min.js?v=7');
        if (!visor.suportaWebGL()) throw new Error('sem WebGL');
        const buf = await visor.baixarModelo(m);
        const caixa = $('#visor-admin');
        if (!caixa || !editor || editor.modelo !== m) return;
        caixa.innerHTML = '';
        visorAdmin = visor.criarVisor(caixa, visor.decodificar(buf), { cor: '#d9ab4f', acabamento: 'seda' });
    } catch { if ($('#visor-admin')) $('#visor-admin').innerHTML = '<span class="dica" style="padding:20px">Prévia indisponível neste navegador.</span>'; }
}

function paraBase64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
}

async function enviarModelo(arquivo) {
    const ed = editor;
    const progresso = (t) => { ed.enviandoModelo = t; if (editor === ed) { const el = $('#modelo-progresso'); if (el) el.textContent = t; else desenharModelo(); } };
    try {
        if (arquivo.size > 150 * 1024 * 1024) throw new Error('Arquivo grande demais (máximo 150 MB).');
        progresso('Lendo e otimizando o arquivo 3D… (arquivos grandes podem levar alguns segundos)');
        await new Promise(r => setTimeout(r, 60));
        const mod = await import('/js/modelo3d.min.js');
        const r = await mod.processarArquivo(arquivo);
        const TAM = 1100 * 1024;
        const partes = Math.ceil(r.dados.length / TAM);
        if (partes > 10) throw new Error('Mesmo otimizado, o modelo ficou grande demais. Exporte com menos detalhes e tente de novo.');
        const { id } = await api('POST', '/admin/modelos', { partes, bytes: r.dados.length, triangulos: r.triangulos, medidas: r.medidas, nomeArquivo: arquivo.name });
        for (let i = 0; i < partes; i++) {
            progresso(`Enviando modelo… ${Math.round((i / partes) * 100)}%`);
            await api('PUT', `/admin/modelos/${id}/${i}`, { dados: paraBase64(r.dados.subarray(i * TAM, (i + 1) * TAM)) });
        }
        const { modelo } = await api('POST', `/admin/modelos/${id}/concluir`);
        ed.novosModelos = [...(ed.novosModelos || []), id];
        ed.modelo = modelo;
        if (r.simplificado) toast(`Modelo otimizado: ${r.triangulosOriginais.toLocaleString('pt-BR')} → ${r.triangulos.toLocaleString('pt-BR')} triângulos`);
        else toast('Modelo 3D enviado ✦');
        if (editor === ed && !$('#ed-dim').value.trim() && r.medidas) {
            const [l, a, p] = r.medidas;
            if (a > 0 && a < 2000) $('#ed-dim').value = `${String(Math.round(a) / 10).replace('.', ',')} cm de altura`;
        }
    } catch (e) {
        toast(e.message || 'Não consegui processar este arquivo', true);
    }
    ed.enviandoModelo = null;
    if (editor === ed) desenharModelo();
}

// ══════════ FILAMENTOS E CORES ══════════

const VISUAIS = { fosco: 'Fosco', seda: 'Seda / metalizado', translucido: 'Translúcido' };

function renderFilamentos() {
    const { filamentos, cores, pecas } = D();
    $('#conteudo').innerHTML = `
        <div class="cabeca"><div><h1>Filamentos e cores</h1><p>Cada tipo de filamento tem suas cores e características. O preço de cada peça é definido por tipo.</p></div>
            <button class="botao botao-ouro" type="button" id="novo-tipo">+ Novo tipo</button></div>
        ${filamentos.length ? filamentos.map((f, i) => {
            const suas = cores.filter(c => c.tipoId === f.id);
            const usos = pecas.filter(p => (p.tipos || []).includes(f.id)).length;
            return `
            <section class="tipo-admin">
                <div class="tipo-admin-cabeca">
                    <div><h2>${esc(f.nome)}</h2><small>${esc(VISUAIS[f.visual] || '')} · ${suas.length} cores · usado em ${usos} peça${usos === 1 ? '' : 's'}</small></div>
                    <div class="acoes">
                        ${botoesOrdem('filamentos', f, i, filamentos.length)}
                        <button type="button" class="botao-icone" data-editar-tipo="${esc(f.id)}" aria-label="Editar tipo">✏️</button>
                        <button type="button" class="botao-icone perigo" data-excluir-tipo="${esc(f.id)}" aria-label="Excluir tipo">🗑️</button>
                    </div>
                </div>
                ${f.descricao ? `<p class="dica">${esc(f.descricao)}</p>` : ''}
                <div class="grade-cores">
                    ${suas.map(c => `
                        <div class="cor-item ${c.disponivel === false ? 'indisponivel' : ''}">
                            <div class="cor-amostra ${f.visual}" style="background:${fundoCor(c)}" data-editar-cor="${esc(c.id)}" title="Editar"></div>
                            <div><strong>${esc(c.nome)}</strong><small>${c.disponivel === false ? 'Em falta' : 'Disponível'}</small></div>
                            <div class="acoes">
                                <label class="interruptor" title="Disponível"><input type="checkbox" data-disp-cor="${esc(c.id)}" ${c.disponivel !== false ? 'checked' : ''}><span class="trilho"></span></label>
                                <span><button type="button" class="botao-icone" data-editar-cor="${esc(c.id)}" aria-label="Editar">✏️</button><button type="button" class="botao-icone perigo" data-excluir-cor="${esc(c.id)}" aria-label="Excluir">🗑️</button></span>
                            </div>
                        </div>`).join('')}
                    <button type="button" class="foto-add cor-add" data-nova-cor="${esc(f.id)}"><span>+</span>Nova cor</button>
                </div>
            </section>`;
        }).join('') : '<div class="vazio"><strong>Nenhum tipo de filamento</strong>Crie tipos como “Padrão (PLA)”, “Seda” e “PETG”.</div>'}`;
    const raiz = $('#conteudo');
    $('#novo-tipo').addEventListener('click', () => editarTipo(null));
    $$('[data-editar-tipo]', raiz).forEach(b => b.addEventListener('click', () => editarTipo(filamentos.find(f => f.id === b.dataset.editarTipo))));
    $$('[data-excluir-tipo]', raiz).forEach(b => b.addEventListener('click', () => { const f = filamentos.find(x => x.id === b.dataset.excluirTipo); excluir('filamentos', f, f.nome); }));
    $$('[data-nova-cor]', raiz).forEach(b => b.addEventListener('click', () => editarCor(null, b.dataset.novaCor)));
    $$('[data-editar-cor]', raiz).forEach(b => b.addEventListener('click', () => editarCor(cores.find(c => c.id === b.dataset.editarCor))));
    $$('[data-excluir-cor]', raiz).forEach(b => b.addEventListener('click', () => { const c = cores.find(x => x.id === b.dataset.excluirCor); excluir('cores', c, c.nome); }));
    $$('[data-disp-cor]', raiz).forEach(i => i.addEventListener('change', async () => {
        const c = cores.find(x => x.id === i.dataset.dispCor);
        try { const r = await api('PUT', `/admin/cores/${c.id}`, { ...c, disponivel: i.checked }); Object.assign(c, r.item); renderFilamentos(); toast(i.checked ? `${c.nome}: disponível` : `${c.nome}: em falta (some do site)`); }
        catch (e) { toast(e.message, true); i.checked = !i.checked; }
    }));
    ligarOrdem(raiz);
}

function seletorNota(id, rotulo, valor) {
    return `<div class="campo"><label for="${id}">${rotulo}</label><select id="${id}"><option value="">—</option>${[1, 2, 3, 4, 5].map(n => `<option value="${n}" ${valor === n ? 'selected' : ''}>${'●'.repeat(n)}${'○'.repeat(5 - n)}</option>`).join('')}</select></div>`;
}

function editarTipo(tipo) {
    const t = tipo || { visual: 'fosco' };
    abrirEditor({
        titulo: tipo ? 'Editar tipo de filamento' : 'Novo tipo de filamento',
        html: `
            <div class="campo"><label for="ed-nome">Nome *</label><input type="text" id="ed-nome" maxlength="60" value="${esc(t.nome)}" placeholder="Ex.: Seda / Metalizado"></div>
            <div class="campo"><label for="ed-desc">Descrição para o cliente</label><textarea id="ed-desc" maxlength="500" rows="3" placeholder="O que esse filamento tem de especial?">${esc(t.descricao)}</textarea></div>
            <div class="campo"><label for="ed-visual">Aparência no modelo 3D</label>
                <select id="ed-visual">${Object.entries(VISUAIS).map(([k, n]) => `<option value="${k}" ${t.visual === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
                <span class="dica">Define como a peça aparece no visualizador 3D: fosca, brilhante metalizada ou translúcida.</span>
            </div>
            <div class="duplo">${seletorNota('ed-dur', 'Durabilidade', t.durabilidade)}${seletorNota('ed-bri', 'Brilho', t.brilho)}</div>
            <div class="duplo">${seletorNota('ed-tra', 'Transparência', t.transparencia)}${seletorNota('ed-res', 'Resistência ao calor', t.resistencia)}</div>`,
        aoSalvar: async () => {
            const corpo = { nome: $('#ed-nome').value, descricao: $('#ed-desc').value, visual: $('#ed-visual').value, durabilidade: $('#ed-dur').value, brilho: $('#ed-bri').value, transparencia: $('#ed-tra').value, resistencia: $('#ed-res').value };
            const r = tipo ? await api('PUT', `/admin/filamentos/${tipo.id}`, corpo) : await api('POST', '/admin/filamentos', corpo);
            if (tipo) Object.assign(tipo, r.item); else D().filamentos.push(r.item);
            toast('Filamento salvo');
        }
    });
}

function editarCor(cor, tipoInicial) {
    const { filamentos } = D();
    const c = cor || { hex: '#d9ab4f', disponivel: true, tipoId: tipoInicial };
    abrirEditor({
        titulo: cor ? 'Editar cor' : 'Nova cor',
        html: `
            <div class="cor-amostra" id="ed-previa" style="height:90px;background:${fundoCor(c)}"></div>
            <div class="campo"><label for="ed-tipo">Tipo de filamento *</label>
                <select id="ed-tipo">${filamentos.map(f => `<option value="${esc(f.id)}" ${c.tipoId === f.id ? 'selected' : ''}>${esc(f.nome)}</option>`).join('')}</select>
            </div>
            <div class="campo"><label for="ed-nome">Nome da cor *</label><input type="text" id="ed-nome" maxlength="60" value="${esc(c.nome)}" placeholder="Ex.: Dourado seda"></div>
            <div class="campo"><label for="ed-hex">Cor</label>
                <div class="seletor-cor"><input type="color" id="ed-hex-picker" value="${esc(c.hex)}" aria-label="Escolher cor"><input type="text" id="ed-hex" value="${esc(c.hex)}" maxlength="7"></div>
            </div>
            <label class="interruptor"><input type="checkbox" id="ed-bicolor" ${c.hex2 ? 'checked' : ''}><span class="trilho"></span><span>Duas cores (bicolor / degradê)</span></label>
            <div class="campo" id="bloco-hex2" ${c.hex2 ? '' : 'hidden'}><label for="ed-hex2">Segunda cor</label>
                <div class="seletor-cor"><input type="color" id="ed-hex2-picker" value="${esc(c.hex2 || '#ffffff')}" aria-label="Escolher segunda cor"><input type="text" id="ed-hex2" value="${esc(c.hex2 || '#ffffff')}" maxlength="7"></div>
            </div>
            <label class="interruptor"><input type="checkbox" id="ed-disp" ${c.disponivel !== false ? 'checked' : ''}><span class="trilho"></span><span>Disponível<small>Desligue quando o filamento acabar — some do site sem perder o cadastro</small></span></label>`,
        aoAbrir: () => {
            const previa = () => { $('#ed-previa').style.background = fundoCor({ hex: $('#ed-hex').value, hex2: $('#ed-bicolor').checked ? $('#ed-hex2').value : null }); };
            const ligar = (picker, texto) => {
                $(picker).addEventListener('input', () => { $(texto).value = $(picker).value; previa(); });
                $(texto).addEventListener('input', () => { if (/^#[0-9a-f]{6}$/i.test($(texto).value)) { $(picker).value = $(texto).value; previa(); } });
            };
            ligar('#ed-hex-picker', '#ed-hex'); ligar('#ed-hex2-picker', '#ed-hex2');
            $('#ed-bicolor').addEventListener('change', () => { $('#bloco-hex2').hidden = !$('#ed-bicolor').checked; previa(); });
        },
        aoSalvar: async () => {
            const corpo = { tipoId: $('#ed-tipo').value, nome: $('#ed-nome').value, hex: $('#ed-hex').value, hex2: $('#ed-bicolor').checked ? $('#ed-hex2').value : null, disponivel: $('#ed-disp').checked };
            const r = cor ? await api('PUT', `/admin/cores/${cor.id}`, corpo) : await api('POST', '/admin/cores', corpo);
            if (cor) Object.assign(cor, r.item); else D().cores.push(r.item);
            toast('Cor salva');
        }
    });
}

// ══════════ USUÁRIOS ══════════

let filtroUsuarios = '';
async function renderUsuarios() {
    $('#conteudo').innerHTML = '<div class="cabeca"><div><h1>Usuários</h1><p>Carregando…</p></div></div>';
    let usuarios;
    try { usuarios = (await api('GET', '/admin/usuarios')).usuarios; } catch (e) { $('#conteudo').innerHTML = `<div class="vazio">${esc(e.message)}</div>`; return; }
    if (estado.aba !== 'usuarios') return;
    const lista = filtroUsuarios ? usuarios.filter(u => normalizar([u.nome, u.email, u.cidade, u.whatsapp].join(' ')).includes(normalizar(filtroUsuarios))) : usuarios;
    const data = (iso) => iso ? new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: '2-digit' }) : '—';
    $('#conteudo').innerHTML = `
        <div class="cabeca"><div><h1>Usuários</h1><p>${usuarios.filter(u => u.papel === 'cliente').length} clientes · ${usuarios.filter(u => u.papel === 'admin').length} da equipe</p></div></div>
        <div class="aviso">🔒 Clientes só conseguem ver as peças, pedir orçamentos e mexer nos próprios dados. Só contas da <strong>equipe</strong> entram neste painel.</div>
        <div class="ferramentas"><input type="search" id="busca-usuarios" placeholder="Buscar por nome, e-mail, cidade…" value="${esc(filtroUsuarios)}"></div>
        <div class="lista">${lista.map(u => `
            <div class="linha ${u.bloqueado ? 'apagada' : ''}">
                <div class="miniatura" style="font-style:normal;font-size:1rem">${esc((u.nome || '?')[0].toUpperCase())}</div>
                <div class="linha-info" style="cursor:default">
                    <strong>${esc(u.nome)}</strong>
                    <small>${esc(u.email)}${u.whatsapp ? ' · ' + esc(formatarTel(u.whatsapp)) : ''}${u.cidade ? ' · ' + esc(u.cidade) + '/' + esc(u.uf || '') : ''}</small>
                    <div class="etiquetas">
                        <span class="etq ${u.papel === 'admin' ? 'ouro-e' : ''}">${u.papel === 'admin' ? 'Equipe' : 'Cliente'}</span>
                        ${u.bloqueado ? '<span class="etq vermelha">Bloqueado</span>' : ''}
                        ${u.totpAtivo ? '<span class="etq verde">2FA</span>' : ''}
                        <span class="etq">${u.pedidos} pedido${u.pedidos === 1 ? '' : 's'}</span>
                        <span class="etq">Desde ${data(u.criadoEm)}</span>
                        <span class="etq">Último acesso ${data(u.ultimoAcesso)}</span>
                    </div>
                </div>
                ${u.senhaPeloPainel || u.id === D().eu.id ? '<div class="acoes"><span class="dica">Sua conta</span></div>' : `
                <div class="acoes">
                    ${u.whatsapp ? `<a class="botao-icone" href="https://wa.me/${u.whatsapp.length <= 11 ? '55' : ''}${esc(u.whatsapp)}" target="_blank" rel="noopener" title="WhatsApp" aria-label="WhatsApp">💬</a>` : ''}
                    <button type="button" class="botao-icone" data-senha-temp="${esc(u.id)}" title="Gerar senha temporária" aria-label="Gerar senha temporária">🔑</button>
                    <button type="button" class="botao-icone" data-bloquear="${esc(u.id)}" title="${u.bloqueado ? 'Desbloquear' : 'Bloquear'}" aria-label="${u.bloqueado ? 'Desbloquear' : 'Bloquear'}">${u.bloqueado ? '🔓' : '⛔'}</button>
                    <button type="button" class="botao-icone" data-papel="${esc(u.id)}" title="${u.papel === 'admin' ? 'Tirar da equipe' : 'Tornar da equipe'}" aria-label="Mudar papel">${u.papel === 'admin' ? '👤' : '⭐'}</button>
                    <button type="button" class="botao-icone perigo" data-excluir-usuario="${esc(u.id)}" title="Excluir" aria-label="Excluir">🗑️</button>
                </div>`}
            </div>`).join('') || '<div class="vazio">Nenhum usuário encontrado.</div>'}</div>`;
    const raiz = $('#conteudo');
    let t;
    $('#busca-usuarios').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(async () => { filtroUsuarios = e.target.value.trim(); await renderUsuarios(); const b = $('#busca-usuarios'); b.focus(); b.setSelectionRange(b.value.length, b.value.length); }, 300); });
    const achar = (id) => usuarios.find(u => u.id === id);
    $$('[data-bloquear]', raiz).forEach(b => b.addEventListener('click', async () => {
        const u = achar(b.dataset.bloquear);
        if (!await confirmar(u.bloqueado ? `Desbloquear ${u.nome}?` : `Bloquear ${u.nome}? A pessoa é desconectada na hora e não consegue mais entrar.`)) return;
        try { await api('PATCH', `/admin/usuarios/${u.id}`, { bloqueado: !u.bloqueado }); toast(u.bloqueado ? 'Desbloqueado' : 'Bloqueado'); renderUsuarios(); } catch (e) { toast(e.message, true); }
    }));
    $$('[data-papel]', raiz).forEach(b => b.addEventListener('click', async () => {
        const u = achar(b.dataset.papel);
        const novo = u.papel === 'admin' ? 'cliente' : 'admin';
        if (!await confirmar(novo === 'admin' ? `Dar acesso TOTAL ao painel para ${u.nome}? Ela poderá mudar peças, preços e ver dados de clientes.` : `Tirar ${u.nome} da equipe?`)) return;
        try { await api('PATCH', `/admin/usuarios/${u.id}`, { papel: novo }); toast('Papel alterado'); renderUsuarios(); } catch (e) { toast(e.message, true); }
    }));
    $$('[data-senha-temp]', raiz).forEach(b => b.addEventListener('click', async () => {
        const u = achar(b.dataset.senhaTemp);
        if (!await confirmar(`Gerar uma senha temporária para ${u.nome}? A senha atual deixa de funcionar.`)) return;
        try {
            const r = await api('POST', `/admin/usuarios/${u.id}/senha-temporaria`);
            const msg = `Olá, ${u.nome.split(' ')[0]}! Aqui é da Gallad 3D. Sua senha temporária do site é: ${r.senhaTemporaria} — ao entrar, você vai criar uma senha nova.`;
            abrirEditor({
                titulo: 'Senha temporária', html: `
                    <p>Envie esta senha para <strong>${esc(u.nome)}</strong>. Ela só aparece agora.</p>
                    <div class="senha-temp" id="senha-temp">${esc(r.senhaTemporaria)}</div>
                    ${u.whatsapp ? `<a class="botao botao-whats" href="https://wa.me/${u.whatsapp.length <= 11 ? '55' : ''}${esc(u.whatsapp)}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Enviar pelo WhatsApp</a>` : ''}`,
                aoSalvar: async () => {}
            });
            $('#btn-salvar').textContent = 'Fechar';
        } catch (e) { toast(e.message, true); }
    }));
    $$('[data-excluir-usuario]', raiz).forEach(b => b.addEventListener('click', async () => {
        const u = achar(b.dataset.excluirUsuario);
        if (!await confirmar(`Excluir a conta de ${u.nome} e todos os pedidos dela? Isso não pode ser desfeito.`)) return;
        try { await api('DELETE', `/admin/usuarios/${u.id}`); toast('Usuário excluído'); await recarregar(); } catch (e) { toast(e.message, true); }
    }));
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
                ${(o.pecaNome || o.cor || o.quantidade || o.filamento || o.cidade) ? `<div class="pedido-dados">
                    ${o.pecaNome ? `<span>Peça: <b>${esc(o.pecaNome)}</b></span>` : ''}
                    ${o.filamento ? `<span>Filamento: <b>${esc(o.filamento)}</b></span>` : ''}
                    ${o.cor ? `<span>Cor: <b>${esc(o.cor)}</b></span>` : ''}
                    ${o.cidade ? `<span>Cidade: <b>${esc(o.cidade)}</b></span>` : ''}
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
                <h3>Acesso ao site</h3>
                <label class="interruptor"><input type="checkbox" id="cfg-exigir" ${c.exigirLogin ? 'checked' : ''}><span class="trilho"></span><span>Exigir cadastro para ver o site<small>Ligado: só quem tem conta vê as peças. Desligado (recomendado): qualquer pessoa navega e vê tudo; o cadastro é pedido só para pedir ou mandar mensagem.</small></span></label>
                <label class="interruptor"><input type="checkbox" id="cfg-login-pedir" ${c.loginParaPedir !== false ? 'checked' : ''}><span class="trilho"></span><span>Pedir cadastro para fazer pedido<small>O botão "Pedir pelo WhatsApp" de cada peça leva primeiro para o cadastro grátis (e volta para a peça).</small></span></label>
                <label class="interruptor"><input type="checkbox" id="cfg-login-whats" ${c.loginParaWhats !== false ? 'checked' : ''}><span class="trilho"></span><span>Pedir cadastro para mandar mensagem<small>Os botões gerais do WhatsApp (topo, botão flutuante e contato) levam primeiro para o cadastro grátis.</small></span></label>
            </section>
            <section class="secao-form">
                <h3>👁️ O que aparece no site</h3>
                <p>Ligue ou desligue cada parte do site. Desligado = some para os clientes (nada é apagado; é só ligar de novo).</p>
                ${GRUPOS_VISIVEL.map(([titulo, itens]) => `
                    <h4 class="sub-vis">${titulo}</h4>
                    <div class="grade-vis">${itens.map(([k, nome, dica]) => `
                        <label class="interruptor"><input type="checkbox" data-vis="${k}" ${(c.visivel || {})[k] !== false ? 'checked' : ''}><span class="trilho"></span><span>${nome}${dica ? `<small>${dica}</small>` : ''}</span></label>`).join('')}
                    </div>`).join('')}
            </section>
            <section class="secao-form">
                <h3>🎨 Cores</h3>
                <p>Quais cores existem hoje vocês controlam na aba “Filamentos” (cada cor tem o botão de disponível). Aqui vocês decidem o que o cliente vê.</p>
                <label class="interruptor"><input type="checkbox" id="cfg-mostrarcores" ${c.mostrarCores !== false ? 'checked' : ''}><span class="trilho"></span><span>Mostrar as cores ao público<small>Desligado: o site não mostra nenhuma cor — nem na seção de filamentos, nem nas peças. A cor é combinada no WhatsApp.</small></span></label>
                <label class="interruptor"><input type="checkbox" id="cfg-notas" ${c.mostrarNotas !== false ? 'checked' : ''}><span class="trilho"></span><span>Mostrar as notas dos filamentos<small>As barrinhas de durabilidade, brilho, transparência e resistência ao calor na seção "Filamentos e cores".</small></span></label>
                <label class="interruptor"><input type="checkbox" id="cfg-escolhacor" ${c.clienteEscolheCor !== false ? 'checked' : ''}><span class="trilho"></span><span>Cliente pode escolher a cor no pedido<small>Desligado: o cliente vê as cores disponíveis, mas não escolhe na página da peça. Dá para desligar também só em algumas peças (no editor da peça).</small></span></label>
            </section>
            <section class="secao-form">
                <h3>🎬 Abertura do site</h3>
                <p>A peça que aparece sendo “impressa” quando o cliente rola a página. Funciona melhor com uma peça que tenha foto sem fundo.</p>
                <div class="campo"><label for="cfg-heroi">Peça da abertura</label>
                    <select id="cfg-heroi"><option value="">Automático (primeiro destaque com foto sem fundo)</option>${D().pecas.filter(p => p.recorte || (p.fotos || []).length).map(p => `<option value="${esc(p.id)}" ${c.heroPecaId === p.id ? 'selected' : ''}>${esc(p.nome)}${p.recorte ? '' : ' (sem foto sem fundo)'}</option>`).join('')}</select>
                </div>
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
        corpo.exigirLogin = $('#cfg-exigir').checked;
        corpo.loginParaPedir = $('#cfg-login-pedir').checked;
        corpo.loginParaWhats = $('#cfg-login-whats').checked;
        corpo.mostrarCores = $('#cfg-mostrarcores').checked;
        corpo.mostrarNotas = $('#cfg-notas').checked;
        corpo.visivel = Object.fromEntries($$('[data-vis]').map(el => [el.dataset.vis, el.checked]));
        corpo.clienteEscolheCor = $('#cfg-escolhacor').checked;
        corpo.heroPecaId = $('#cfg-heroi').value || null;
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

function abrirEditor({ titulo, html, aoSalvar, aoAbrir, fotos = null, maxFotos = 12, modelo = null }) {
    if (editor) fecharEditor(true);
    editor = { aoSalvar, fotos: fotos ? [...fotos] : null, novas: new Set(), maxFotos, enviando: 0, modelo, modeloOriginal: modelo, novosModelos: [] };
    $('#btn-salvar').textContent = 'Salvar';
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
    // Quadros do giro e fotos sem fundo enviados e não usados
    const extrasFicaram = cancelado ? new Set() : new Set([...(editor.giro || []), editor.recorte, editor.fotoCostas].filter(Boolean));
    for (const id of editor.extras || []) if (!extrasFicaram.has(id)) api('DELETE', `/admin/imagens/${id}`).catch(() => {});
    // Modelos 3D enviados e não usados são apagados (o servidor só apaga se nenhuma peça usar)
    const modeloFicou = !cancelado && editor.modelo ? editor.modelo.id : null;
    for (const id of editor.novosModelos || []) if (id !== modeloFicou) api('DELETE', `/admin/modelos/${id}`).catch(() => {});
    if (visorAdmin) { visorAdmin.destruir(); visorAdmin = null; }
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
        if (editor.enviando || editor.enviandoModelo || editor.extraindo || editor.enviandoRecorte || editor.enviandoCostas) { $('#editor-erro').textContent = 'Espere o envio terminar.'; return; }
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
