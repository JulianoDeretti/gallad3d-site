'use strict';
const $ = (s) => document.querySelector(s);
const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];
const STATUS = { 'novo': 'Recebido', 'em-conversa': 'Em conversa', 'fechado': 'Fechado', 'arquivado': 'Arquivado' };
let eu = null;

function esc(v) { return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('visivel'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('visivel'), 2800); }

async function api(metodo, caminho, corpo) {
    const op = { method: metodo, credentials: 'same-origin', headers: { 'X-Gallad': 'site' } };
    if (corpo !== undefined) { op.headers['Content-Type'] = 'application/json'; op.body = JSON.stringify(corpo); }
    const r = await fetch('/api' + caminho, op);
    const d = await r.json().catch(() => ({}));
    if (r.status === 401 && d.login) { location.replace('/entrar?voltar=/conta'); throw new Error('Entre de novo'); }
    if (!r.ok) throw new Error(d.erro || 'Algo deu errado');
    return d;
}

function preencher() {
    $('#conta-nome').textContent = eu.nome.split(' ')[0];
    $('#aviso-trocar').hidden = !eu.trocarSenha;
    $('#d-nome').value = eu.nome || '';
    $('#d-email').value = eu.email || '';
    $('#d-whats').value = eu.whatsapp || '';
    $('#d-cep').value = eu.cep || '';
    $('#d-cidade').value = eu.cidade || '';
    $('#d-uf').value = eu.uf || '';
    const e = eu.endereco || {};
    $('#d-rua').value = e.rua || ''; $('#d-numero').value = e.numero || ''; $('#d-bairro').value = e.bairro || ''; $('#d-comp').value = e.complemento || '';
    $('#d-novidades').checked = Boolean(eu.novidades);
    if (eu.senhaPeloPainel) {
        $('#form-dados').innerHTML = '<p class="secao-sub">Esta é a conta principal da equipe. Os dados e a senha dela são configurados na Vercel.</p><a class="botao botao-ouro" href="/admin">Abrir o painel</a>';
        $('#form-senha').innerHTML = '<p class="secao-sub">A senha desta conta é a variável ADMIN_SENHA na Vercel.</p>';
        $('#btn-excluir').hidden = true;
    }
}

async function carregarPedidos() {
    const { pedidos } = await api('GET', '/conta/pedidos');
    $('#lista-pedidos').innerHTML = pedidos.length ? pedidos.map(p => `
        <article class="pedido-cliente">
            <div class="pedido-cliente-topo">
                <strong>${esc(p.pecaNome || 'Pedido sob medida')}</strong>
                <span class="selo-status s-${esc(p.status)}">${esc(STATUS[p.status] || p.status)}</span>
            </div>
            <small>${new Date(p.criadoEm).toLocaleString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}${p.filamento ? ' · ' + esc(p.filamento) : ''}${p.cor ? ' · ' + esc(p.cor) : ''}${p.quantidade ? ' · ' + esc(p.quantidade) + ' un.' : ''}</small>
            <p>${esc(p.descricao)}</p>
        </article>`).join('') : '<p class="secao-sub">Você ainda não fez pedidos. <a class="ouro" href="/#pecas" style="font-weight:700">Ver peças →</a></p>';
}

document.addEventListener('DOMContentLoaded', async () => {
    $('#d-uf').innerHTML = UFS.map(u => `<option>${u}</option>`).join('');
    try { eu = (await api('GET', '/conta/eu')).usuario; } catch { return; }
    preencher();
    carregarPedidos().catch(e => { $('#lista-pedidos').textContent = e.message; });

    $('#form-dados').addEventListener('submit', async (e) => {
        e.preventDefault();
        $('#erro-dados').textContent = '';
        try {
            const r = await api('PUT', '/conta/eu', {
                nome: $('#d-nome').value, whatsapp: $('#d-whats').value, cep: $('#d-cep').value, cidade: $('#d-cidade').value, uf: $('#d-uf').value,
                endereco: { rua: $('#d-rua').value, numero: $('#d-numero').value, bairro: $('#d-bairro').value, complemento: $('#d-comp').value },
                novidades: $('#d-novidades').checked
            });
            eu = r.usuario; preencher(); toast('Dados salvos ✦');
        } catch (err) { $('#erro-dados').textContent = err.message; }
    });

    $('#form-senha').addEventListener('submit', async (e) => {
        e.preventDefault();
        $('#erro-senha').textContent = '';
        if ($('#s-nova').value !== $('#s-nova2').value) { $('#erro-senha').textContent = 'As senhas novas não são iguais.'; return; }
        try {
            const r = await api('POST', '/conta/senha', { atual: $('#s-atual').value, nova: $('#s-nova').value });
            e.target.reset(); eu.trocarSenha = false; preencher(); toast(r.mensagem);
        } catch (err) { $('#erro-senha').textContent = err.message; }
    });

    $('#btn-sair-todos').addEventListener('click', async () => {
        if (!confirm('Encerrar a sessão em todos os aparelhos, inclusive este?')) return;
        try { await api('POST', '/conta/sair-todos'); location.replace('/entrar'); } catch (err) { toast(err.message); }
    });

    $('#btn-sair').addEventListener('click', async () => {
        try { await fetch('/api/conta/sair', { method: 'POST', credentials: 'same-origin', headers: { 'X-Gallad': 'site' } }); } catch { /* ok */ }
        location.replace('/entrar');
    });

    $('#btn-baixar').addEventListener('click', async () => {
        try {
            const dados = await api('GET', '/conta/dados');
            const url = URL.createObjectURL(new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' }));
            const a = document.createElement('a'); a.href = url; a.download = 'meus-dados-gallad3d.json';
            document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
        } catch (err) { toast(err.message); }
    });

    $('#btn-excluir').addEventListener('click', () => { $('#form-excluir').hidden = !$('#form-excluir').hidden; });
    $('#form-excluir').addEventListener('submit', async (e) => {
        e.preventDefault();
        $('#erro-excluir').textContent = '';
        if (!confirm('Tem certeza? Sua conta e seus pedidos serão apagados para sempre.')) return;
        try { await api('POST', '/conta/excluir', { senha: $('#x-senha').value }); alert('Sua conta foi excluída.'); location.replace('/'); }
        catch (err) { $('#erro-excluir').textContent = err.message; }
    });
});
