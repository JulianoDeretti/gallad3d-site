'use strict';
const $ = (s) => document.querySelector(s);
const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];
const inicio = performance.now();

// Só aceita voltar para páginas deste site (evita redirecionamento malicioso)
function destino() {
    const v = new URLSearchParams(location.search).get('voltar') || '/';
    return /^\/(?!\/)[\w\-./#?=&%]*$/.test(v) && !v.includes('\\') ? v : '/';
}

async function post(caminho, corpo) {
    const r = await fetch('/api' + caminho, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Gallad': 'site' }, body: JSON.stringify(corpo) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.erro || 'Algo deu errado. Tente de novo.'), { dados: d });
    return d;
}

function mostrarAba(qual) {
    const entrar = qual === 'entrar';
    $('#aba-entrar').setAttribute('aria-selected', entrar);
    $('#aba-criar').setAttribute('aria-selected', !entrar);
    $('#form-entrar').hidden = !entrar;
    $('#form-criar').hidden = entrar;
    history.replaceState(null, '', location.pathname + location.search + (entrar ? '' : '#criar'));
    (entrar ? $('#ent-email') : $('#cad-nome')).focus({ preventScroll: true });
}

function mascaraTelefone(el) {
    el.addEventListener('input', () => {
        const d = el.value.replace(/\D/g, '').slice(0, 11);
        let f = d;
        if (d.length > 2) f = `(${d.slice(0, 2)}) ${d.slice(2)}`;
        if (d.length > 7) f = `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
        el.value = f;
    });
}

function forcaSenha(s) {
    let p = 0;
    if (s.length >= 8) p++;
    if (s.length >= 12) p++;
    if (/[a-z]/.test(s) && /[A-Z]/.test(s)) p++;
    if (/\d/.test(s)) p++;
    if (/[^A-Za-z0-9]/.test(s)) p++;
    return Math.min(4, p);
}


// ─── Entrar com Google ───
let credencialGoogle = null, perfilGoogle = null;

function irDepoisDeEntrar(usuario) {
    location.replace(usuario.papel === 'admin' && destino() === '/' ? '/admin' : (usuario.trocarSenha ? '/conta#seguranca' : destino()));
}

function mostrarFormGoogle(modo, dados) {
    $('#bloco-google').hidden = true;
    $('.auth-abas').hidden = true;
    $('#form-entrar').hidden = true;
    $('#form-criar').hidden = true;
    $('#form-google').hidden = false;
    const novo = modo === 'novo';
    $('#google-campos').hidden = !novo;
    $('#goo-bloco-2fa').hidden = novo;
    $('#google-titulo').textContent = novo ? 'Falta pouco!' : 'Verificação em duas etapas';
    $('#google-sub').hidden = !novo;
    $('#btn-goo').textContent = novo ? 'Criar minha conta' : 'Entrar';
    if (novo) {
        $('#google-email').textContent = dados.email || '';
        $('#goo-nome').value = dados.nome || '';
        ($('#goo-nome').value ? $('#goo-whats') : $('#goo-nome')).focus();
    } else {
        $('#goo-codigo').focus();
    }
}

async function enviarGoogle(extra) {
    const r = await post('/conta/google', { credencial: credencialGoogle, ...extra });
    if (r.novo) { mostrarFormGoogle('novo', r); return; }
    irDepoisDeEntrar(r.usuario);
}

async function respostaGoogle(resp) {
    const erro = $('#erro-google');
    erro.textContent = '';
    credencialGoogle = resp && resp.credential;
    if (!credencialGoogle) { erro.textContent = 'Não foi possível entrar com o Google. Tente de novo.'; return; }
    try { await enviarGoogle({}); }
    catch (err) {
        if (err.dados && err.dados.precisa2fa) { mostrarFormGoogle('2fa'); return; }
        erro.textContent = err.message;
    }
}

async function ligarGoogle() {
    let clientId = null;
    try { const r = await fetch('/api/conta/google', { credentials: 'same-origin' }); clientId = (await r.json()).clientId; } catch { return; }
    if (!clientId) return;
    const sc = document.createElement('script');
    sc.src = 'https://accounts.google.com/gsi/client';
    sc.async = true;
    sc.onload = () => {
        try {
            google.accounts.id.initialize({ client_id: clientId, callback: respostaGoogle, ux_mode: 'popup', context: 'signin', auto_select: false, itp_support: true });
            const caixa = $('#btn-google');
            const largura = Math.max(220, Math.min(400, Math.round(caixa.getBoundingClientRect().width || 320)));
            google.accounts.id.renderButton(caixa, { type: 'standard', theme: 'filled_black', size: 'large', shape: 'pill', text: 'continue_with', logo_alignment: 'center', locale: 'pt-BR', width: largura });
            $('#bloco-google').hidden = false;
        } catch { /* sem Google: segue só com e-mail */ }
    };
    document.head.appendChild(sc);
}

document.addEventListener('DOMContentLoaded', async () => {
    // Já está logado? vai direto
    try {
        const r = await fetch('/api/conta/eu', { credentials: 'same-origin' });
        if (r.ok) { location.replace(destino()); return; }
    } catch { /* segue */ }

    $('#goo-uf').innerHTML = '<option value="">UF</option>' + UFS.map(u => `<option ${u === 'SC' ? 'selected' : ''}>${u}</option>`).join('');
    mascaraTelefone($('#goo-whats'));
    ligarGoogle();
    $('#btn-goo-cancelar').addEventListener('click', () => {
        credencialGoogle = null;
        $('#form-google').hidden = true;
        $('.auth-abas').hidden = false;
        $('#bloco-google').hidden = false;
        mostrarAba('entrar');
    });
    $('#form-google').addEventListener('submit', async (e) => {
        e.preventDefault();
        const erro = $('#erro-goo');
        erro.textContent = '';
        const v = (id) => $(id).value.trim();
        const novo = !$('#google-campos').hidden;
        const extra = {};
        if (novo) {
            const faltando = ['#goo-nome', '#goo-whats', '#goo-cidade', '#goo-uf'].find(id => !v(id));
            if (faltando) { erro.textContent = 'Preencha todos os campos com *.'; $(faltando).focus(); return; }
            if (!$('#goo-aceite').checked) { erro.textContent = 'Para criar a conta, aceite os Termos e a Política de Privacidade.'; return; }
            extra.perfil = { nome: v('#goo-nome'), whatsapp: v('#goo-whats'), cidade: v('#goo-cidade'), uf: v('#goo-uf'), novidades: $('#goo-novidades').checked, aceite: true };
        } else {
            if (!v('#goo-codigo')) { erro.textContent = 'Digite o código de 6 números.'; return; }
            extra.codigo = v('#goo-codigo');
        }
        const btn = $('#btn-goo'), texto = btn.textContent;
        btn.disabled = true; btn.textContent = 'Entrando…';
        try { await enviarGoogle(extra); return; }
        catch (err) {
            if (err.dados && err.dados.precisa2fa && novo) { mostrarFormGoogle('2fa'); }
            erro.textContent = err.message;
            if (/Google/.test(err.message) && /confirmar/.test(err.message)) erro.textContent += ' Clique em Voltar e entre com o Google de novo.';
        }
        btn.disabled = false; btn.textContent = texto;
    });

    $('#cad-uf').innerHTML = '<option value="">UF</option>' + UFS.map(u => `<option ${u === 'SC' ? 'selected' : ''}>${u}</option>`).join('');
    $('#aba-entrar').addEventListener('click', () => mostrarAba('entrar'));
    $('#aba-criar').addEventListener('click', () => mostrarAba('criar'));
    if (location.hash === '#criar') mostrarAba('criar');
    mascaraTelefone($('#cad-whats'));

    document.querySelectorAll('[data-ver]').forEach(b => b.addEventListener('click', () => {
        const i = document.getElementById(b.dataset.ver);
        i.type = i.type === 'password' ? 'text' : 'password';
        b.setAttribute('aria-label', i.type === 'password' ? 'Mostrar senha' : 'Esconder senha');
    }));

    // Esqueci a senha → WhatsApp da Gallad
    $('#btn-esqueci').addEventListener('click', async () => {
        $('#aviso-esqueci').hidden = !$('#aviso-esqueci').hidden;
        let numero = '5547996211147';
        try { const r = await fetch('/api/site', { credentials: 'same-origin' }); const d = await r.json(); if (d.config && d.config.whatsapp) numero = d.config.whatsapp; } catch { /* usa padrão */ }
        const email = $('#ent-email').value.trim();
        $('#link-whats-esqueci').href = `https://wa.me/${numero}?text=${encodeURIComponent(`Olá, Gallad 3D! Esqueci a senha da minha conta no site.${email ? ' Meu e-mail: ' + email : ''}`)}`;
    });

    // Senha: força
    $('#cad-senha').addEventListener('input', (e) => {
        const f = forcaSenha(e.target.value);
        const cores = ['#e26767', '#e26767', '#e0a24f', '#d9ab4f', '#3ecf7a'];
        const textos = ['Muito fraca', 'Fraca', 'Razoável', 'Boa', 'Forte'];
        $('#forca-barra').style.width = `${(f + 1) * 20}%`;
        $('#forca-barra').style.background = cores[f];
        $('#forca-texto').textContent = e.target.value ? `Senha ${textos[f].toLowerCase()}. Mínimo 8 caracteres, com letras e números.` : 'Mínimo 8 caracteres, com letras e números.';
    });

    // CEP → preenche endereço (ViaCEP)
    $('#cad-cep').addEventListener('input', async (e) => {
        const d = e.target.value.replace(/\D/g, '').slice(0, 8);
        e.target.value = d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
        if (d.length !== 8) return;
        try {
            const r = await fetch(`https://viacep.com.br/ws/${d}/json/`);
            const j = await r.json();
            if (j.erro) return;
            if (j.logradouro) $('#cad-rua').value = j.logradouro;
            if (j.bairro) $('#cad-bairro').value = j.bairro;
            if (j.localidade) $('#cad-cidade').value = j.localidade;
            if (j.uf) $('#cad-uf').value = j.uf;
            $('#cad-numero').focus();
        } catch { /* sem internet: preenche à mão */ }
    });

    // ─── Entrar ───
    $('#form-entrar').addEventListener('submit', async (e) => {
        e.preventDefault();
        const erro = $('#erro-entrar');
        erro.textContent = '';
        const email = $('#ent-email').value.trim(), senha = $('#ent-senha').value;
        if (!email || !senha) { erro.textContent = 'Preencha o e-mail e a senha.'; return; }
        const btn = $('#btn-entrar');
        btn.disabled = true; btn.textContent = 'Entrando…';
        try {
            const corpo = { email, senha };
            if (!$('#bloco-2fa').hidden) corpo.codigo = $('#ent-codigo').value.trim();
            const r = await post('/conta/entrar', corpo);
            irDepoisDeEntrar(r.usuario);
            return;
        } catch (err) {
            if (err.dados && err.dados.precisa2fa) { $('#bloco-2fa').hidden = false; $('#ent-codigo').focus(); }
            erro.textContent = err.message;
        }
        btn.disabled = false; btn.textContent = 'Entrar';
    });

    // ─── Criar conta ───
    $('#form-criar').addEventListener('submit', async (e) => {
        e.preventDefault();
        const erro = $('#erro-criar');
        erro.textContent = '';
        const v = (id) => $(id).value.trim();
        const faltando = ['#cad-nome', '#cad-email', '#cad-whats', '#cad-cidade', '#cad-uf'].find(id => !v(id));
        if (faltando) { erro.textContent = 'Preencha todos os campos com *.'; $(faltando).focus(); return; }
        if ($('#cad-senha').value !== $('#cad-senha2').value) { erro.textContent = 'As senhas não são iguais.'; $('#cad-senha2').focus(); return; }
        if (!$('#cad-aceite').checked) { erro.textContent = 'Para criar a conta, aceite os Termos e a Política de Privacidade.'; return; }
        if (performance.now() - inicio < 2500) { erro.textContent = 'Confira seus dados e tente de novo.'; return; }
        const btn = $('#btn-criar');
        btn.disabled = true; btn.textContent = 'Criando…';
        try {
            await post('/conta/cadastrar', {
                nome: v('#cad-nome'), email: v('#cad-email'), whatsapp: v('#cad-whats'), cidade: v('#cad-cidade'), uf: v('#cad-uf'),
                cep: v('#cad-cep'), endereco: { rua: v('#cad-rua'), numero: v('#cad-numero'), complemento: v('#cad-comp'), bairro: v('#cad-bairro') },
                senha: $('#cad-senha').value, novidades: $('#cad-novidades').checked, aceite: true, site: $('#cad-site').value
            });
            location.replace(destino());
            return;
        } catch (err) { erro.textContent = err.message; }
        btn.disabled = false; btn.textContent = 'Criar minha conta';
    });
});
