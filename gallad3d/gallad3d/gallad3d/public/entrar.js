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

document.addEventListener('DOMContentLoaded', async () => {
    // Já está logado? vai direto
    try {
        const r = await fetch('/api/conta/eu', { credentials: 'same-origin' });
        if (r.ok) { location.replace(destino()); return; }
    } catch { /* segue */ }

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
            location.replace(r.usuario.papel === 'admin' && destino() === '/' ? '/admin' : (r.usuario.trocarSenha ? '/conta#seguranca' : destino()));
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
