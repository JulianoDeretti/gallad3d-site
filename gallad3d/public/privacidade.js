'use strict';
// Preenche nome, cidade e contatos com o que está no painel
fetch('/api/site').then(r => r.json()).then(({ config: c }) => {
    document.querySelectorAll('[data-cfg]').forEach(el => { const v = c[el.dataset.cfg]; if (v) el.textContent = v; });
    const n = String(c.whatsapp || '').replace(/\D/g, '');
    if (n) {
        document.querySelectorAll('[data-whats-link]').forEach(a => { a.href = `https://wa.me/${n}`; a.target = '_blank'; a.rel = 'noopener'; });
        const local = n.replace(/^55/, '');
        const fmt = local.length === 11 ? `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}` : local;
        document.querySelectorAll('[data-tel]').forEach(el => { el.textContent = fmt; });
    }
    if (c.email) {
        document.querySelectorAll('[data-email-bloco]').forEach(el => { el.hidden = false; });
        document.querySelectorAll('[data-email-link]').forEach(a => { a.href = 'mailto:' + c.email; });
    }
}).catch(() => {});
