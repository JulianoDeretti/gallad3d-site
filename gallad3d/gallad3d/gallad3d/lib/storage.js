// ══════════════════════════════════════════════════════════════
// ARMAZENAMENTO — Gallad 3D
// ══════════════════════════════════════════════════════════════
//  • Na Vercel: Upstash Redis (variáveis KV_REST_API_URL / KV_REST_API_TOKEN).
//    Todas as chaves usam o prefixo "gallad:", então dá para usar o MESMO
//    banco de outro projeto sem misturar nada.
//  • No seu PC (npm run dev): arquivo dados.json.
//
// Estrutura:
//   gallad:c:<colecao>   → hash { id: JSON }   (pecas, cores, categorias, depoimentos, faq, orcamentos)
//   gallad:img:<id>      → imagem (data URL base64)
//   gallad:cfg           → JSON de configurações do site
// ══════════════════════════════════════════════════════════════

const fs = require('fs');
const path = require('path');

const REDIS_URL = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/$/, '');
const REDIS_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
const P = process.env.GALLAD_PREFIXO || 'gallad:';

function criarMotorRedis() {
    async function enviar(url, corpo) {
        const resp = await fetch(url, {
            method: 'POST',
            headers: { Authorization: `Bearer ${REDIS_TOKEN}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(corpo)
        });
        const json = await resp.json().catch(() => null);
        if (!resp.ok || !json) throw new Error('Redis: ' + (json && json.error || resp.status));
        return json;
    }
    const cmd = async (...args) => {
        const j = await enviar(REDIS_URL, args);
        if (j.error) throw new Error('Redis: ' + j.error);
        return j.result;
    };

    const parseHash = (r) => {
        const out = [];
        if (Array.isArray(r)) for (let i = 1; i < r.length; i += 2) { try { out.push(JSON.parse(r[i])); } catch { /* ignora */ } }
        else if (r && typeof r === 'object') for (const v of Object.values(r)) { try { out.push(JSON.parse(v)); } catch { /* ignora */ } }
        return out;
    };

    return {
        tipo: 'nuvem',
        async listar(col) { return parseHash(await cmd('HGETALL', `${P}c:${col}`)); },
        async listarVarias(cols) {
            const j = await enviar(REDIS_URL + '/pipeline', cols.map(c => ['HGETALL', `${P}c:${c}`]));
            const r = {};
            cols.forEach((c, i) => { r[c] = parseHash(j[i] && j[i].result); });
            return r;
        },
        async obter(col, id) { const v = await cmd('HGET', `${P}c:${col}`, String(id)); return v ? JSON.parse(v) : null; },
        async salvar(col, obj) { await cmd('HSET', `${P}c:${col}`, String(obj.id), JSON.stringify(obj)); return obj; },
        async salvarVarios(col, lista) {
            if (!lista.length) return;
            const args = ['HSET', `${P}c:${col}`];
            lista.forEach(o => args.push(String(o.id), JSON.stringify(o)));
            await cmd(...args);
        },
        async remover(col, id) { await cmd('HDEL', `${P}c:${col}`, String(id)); },
        async obterConfig() { const v = await cmd('GET', `${P}cfg`); try { return v ? JSON.parse(v) : null; } catch { return null; } },
        async salvarConfig(cfg) { await cmd('SET', `${P}cfg`, JSON.stringify(cfg)); },
        async obterImagem(id) { return await cmd('GET', `${P}img:${id}`); },
        async salvarImagem(id, dataUrl) { await cmd('SET', `${P}img:${id}`, dataUrl); },
        async removerImagem(id) { await cmd('DEL', `${P}img:${id}`, `${P}img:${id}_m`); },
        // Contador com janela de tempo (limite de tentativas) — atômico no Redis
        async contar(chave, janelaSeg) {
            const k = `${P}rl:${chave}`;
            const j = await enviar(REDIS_URL + '/pipeline', [['SET', k, '0', 'EX', String(janelaSeg), 'NX'], ['INCR', k]]);
            return Number(j[1] && j[1].result) || 0;
        },
        async obterJSON(nome) { const v = await cmd('GET', `${P}x:${nome}`); try { return v ? JSON.parse(v) : null; } catch { return null; } },
        async salvarJSON(nome, valor, ttlSeg) {
            if (ttlSeg) await cmd('SET', `${P}x:${nome}`, JSON.stringify(valor), 'EX', String(ttlSeg));
            else await cmd('SET', `${P}x:${nome}`, JSON.stringify(valor));
        },
        async apagarJSON(nome) { await cmd('DEL', `${P}x:${nome}`); },
        // Arquivos grandes (modelos 3D) em pedaços
        async salvarParte(id, n, base64) { await cmd('SET', `${P}mdl:${id}:${n}`, base64); },
        async obterParte(id, n) { return await cmd('GET', `${P}mdl:${id}:${n}`); },
        async apagarModelo(id, partes) {
            const chaves = Array.from({ length: Math.max(1, partes || 12) }, (_, i) => `${P}mdl:${id}:${i}`);
            await cmd('DEL', ...chaves);
        }
    };
}

function criarMotorArquivo() {
    const ARQ = process.env.GALLAD_DB || path.join(__dirname, '..', 'dados.json');
    const ler = () => {
        if (!fs.existsSync(ARQ)) return { colecoes: {}, imagens: {}, config: null };
        const d = JSON.parse(fs.readFileSync(ARQ, 'utf-8'));
        d.colecoes = d.colecoes || {}; d.imagens = d.imagens || {};
        return d;
    };
    const gravar = (d) => { fs.writeFileSync(ARQ + '.tmp', JSON.stringify(d)); fs.renameSync(ARQ + '.tmp', ARQ); };
    const col = (d, c) => (d.colecoes[c] = d.colecoes[c] || {});
    return {
        tipo: 'arquivo',
        async listar(c) { return Object.values(col(ler(), c)); },
        async listarVarias(cs) { const d = ler(); const r = {}; cs.forEach(c => { r[c] = Object.values(col(d, c)); }); return r; },
        async obter(c, id) { return col(ler(), c)[id] || null; },
        async salvar(c, o) { const d = ler(); col(d, c)[o.id] = o; gravar(d); return o; },
        async salvarVarios(c, l) { const d = ler(); l.forEach(o => { col(d, c)[o.id] = o; }); gravar(d); },
        async remover(c, id) { const d = ler(); delete col(d, c)[id]; gravar(d); },
        async obterConfig() { return ler().config; },
        async salvarConfig(cfg) { const d = ler(); d.config = cfg; gravar(d); },
        async obterImagem(id) { return ler().imagens[id] || null; },
        async salvarImagem(id, u) { const d = ler(); d.imagens[id] = u; gravar(d); },
        async removerImagem(id) { const d = ler(); delete d.imagens[id]; delete d.imagens[id + '_m']; gravar(d); },
        async contar(chave, janelaSeg) {
            const d = ler(); d.limites = d.limites || {};
            const agora = Date.now();
            const l = d.limites[chave];
            if (!l || l.expira < agora) d.limites[chave] = { n: 1, expira: agora + janelaSeg * 1000 };
            else l.n++;
            gravar(d);
            return d.limites[chave].n;
        },
        async obterJSON(nome) {
            const d = ler(); const x = (d.extras || {})[nome];
            if (!x) return null;
            if (x.__expira && x.__expira < Date.now()) return null;
            return x.__expira ? x.v : x;
        },
        async salvarJSON(nome, v, ttlSeg) { const d = ler(); d.extras = d.extras || {}; d.extras[nome] = ttlSeg ? { __expira: Date.now() + ttlSeg * 1000, v } : v; gravar(d); },
        async apagarJSON(nome) { const d = ler(); if (d.extras) delete d.extras[nome]; gravar(d); },
        async salvarParte(id, n, b64) { const d = ler(); d.modelos = d.modelos || {}; d.modelos[`${id}:${n}`] = b64; gravar(d); },
        async obterParte(id, n) { return (ler().modelos || {})[`${id}:${n}`] || null; },
        async apagarModelo(id) { const d = ler(); for (const k of Object.keys(d.modelos || {})) if (k.startsWith(id + ':')) delete d.modelos[k]; gravar(d); }
    };
}

let motor = null;
let erroConfiguracao = null;
if (REDIS_URL && REDIS_TOKEN) motor = criarMotorRedis();
else if (process.env.VERCEL) erroConfiguracao = 'Banco de dados não conectado. Na Vercel: Armazenamento → Upstash → Conectar ao projeto, e depois Reimplantar.';
else motor = criarMotorArquivo();

module.exports = { motor, erroConfiguracao };
