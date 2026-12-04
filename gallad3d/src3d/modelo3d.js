// ══════════════════════════════════════════════════════════════
// Processa o arquivo 3D no navegador do administrador (STL, 3MF, OBJ, GLB):
// junta as partes, centraliza, simplifica se for pesado demais e comprime.
// Assim o arquivo enviado fica pequeno e o site carrega rápido.
// Compilado para public/js/modelo3d.min.js com:  npm run build:3d
// ══════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { ThreeMFLoader } from 'three/examples/jsm/loaders/3MFLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const EXTENSOES = ['stl', '3mf', 'obj', 'glb'];

async function carregar(arquivo) {
    const ext = arquivo.name.split('.').pop().toLowerCase();
    if (!EXTENSOES.includes(ext)) throw new Error('Formato não suportado. Use STL, 3MF, OBJ ou GLB.');
    const buf = await arquivo.arrayBuffer();
    let objeto;
    if (ext === 'stl') objeto = new THREE.Mesh(new STLLoader().parse(buf));
    else if (ext === 'obj') objeto = new OBJLoader().parse(new TextDecoder().decode(buf));
    else if (ext === '3mf') objeto = new ThreeMFLoader().parse(buf);
    else objeto = (await new GLTFLoader().parseAsync(buf, '')).scene;
    return { objeto, zParaCima: ext === 'stl' || ext === '3mf' };
}

function juntarPosicoes(objeto) {
    objeto.updateMatrixWorld(true);
    const blocos = [];
    let total = 0;
    objeto.traverse((o) => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        let g = o.geometry.clone();
        g.applyMatrix4(o.matrixWorld);
        if (g.index) g = g.toNonIndexed();
        const p = g.attributes.position;
        const arr = new Float32Array(p.count * 3);
        for (let i = 0; i < p.count; i++) { arr[i * 3] = p.getX(i); arr[i * 3 + 1] = p.getY(i); arr[i * 3 + 2] = p.getZ(i); }
        blocos.push(arr); total += arr.length;
        g.dispose();
    });
    if (!total) throw new Error('Não encontrei nenhuma malha 3D neste arquivo.');
    const tudo = new Float32Array(total);
    let o = 0;
    for (const b of blocos) { tudo.set(b, o); o += b.length; }
    return tudo;
}

// Agrupa vértices numa grade (16 bits); se passar do limite, engrossa a grade
function indexar(pos, maxTri) {
    const nTriOrig = pos.length / 9;
    let shift = 0;
    while (true) {
        const mapa = new Map();
        const soma = [];
        const cont = [];
        const indices = [];
        const idTri = [0, 0, 0];
        for (let t = 0; t < nTriOrig; t++) {
            for (let k = 0; k < 3; k++) {
                const b = (t * 3 + k) * 3;
                const qx = Math.round(pos[b] * 32767) + 32768, qy = Math.round(pos[b + 1] * 32767) + 32768, qz = Math.round(pos[b + 2] * 32767) + 32768;
                const chave = (qx >> shift) * 4294967296 + (qy >> shift) * 65536 + (qz >> shift);
                let id = mapa.get(chave);
                if (id === undefined) { id = cont.length; mapa.set(chave, id); soma.push(0, 0, 0); cont.push(0); }
                soma[id * 3] += pos[b]; soma[id * 3 + 1] += pos[b + 1]; soma[id * 3 + 2] += pos[b + 2]; cont[id]++;
                idTri[k] = id;
            }
            if (idTri[0] !== idTri[1] && idTri[1] !== idTri[2] && idTri[0] !== idTri[2]) indices.push(idTri[0], idTri[1], idTri[2]);
        }
        if (indices.length / 3 <= maxTri || shift >= 9) {
            const n = cont.length;
            const q = new Int16Array(n * 3);
            for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) q[i * 3 + k] = Math.max(-32767, Math.min(32767, Math.round((soma[i * 3 + k] / cont[i]) * 32767)));
            return { posicoes: q, indices, simplificado: shift > 0, nTriOrig };
        }
        shift++;
    }
}

function empacotar({ posicoes, indices }) {
    const nVert = posicoes.length / 3;
    const bytesIdx = nVert > 65535 ? 4 : 2;
    const posBytes = posicoes.byteLength;
    const pad = (4 - (posBytes % 4)) % 4;
    const total = 16 + posBytes + pad + indices.length * bytesIdx;
    const buf = new ArrayBuffer(total);
    const dv = new DataView(buf);
    'G3D1'.split('').forEach((c, i) => dv.setUint8(i, c.charCodeAt(0)));
    dv.setUint32(4, nVert, true);
    dv.setUint32(8, indices.length, true);
    dv.setUint8(12, bytesIdx);
    new Int16Array(buf, 16, posicoes.length).set(posicoes);
    const ini = 16 + posBytes + pad;
    if (bytesIdx === 2) new Uint16Array(buf, ini, indices.length).set(indices);
    else new Uint32Array(buf, ini, indices.length).set(indices);
    return buf;
}

async function gzip(buf) {
    const fluxo = new Blob([buf]).stream().pipeThrough(new CompressionStream('gzip'));
    return new Uint8Array(await new Response(fluxo).arrayBuffer());
}

export async function processarArquivo(arquivo, { maxTriangulos = 220000 } = {}) {
    const { objeto, zParaCima } = await carregar(arquivo);
    const pos = juntarPosicoes(objeto);
    // Z para cima (STL/3MF) → Y para cima (padrão da tela)
    if (zParaCima) for (let i = 0; i < pos.length; i += 3) { const y = pos[i + 1]; pos[i + 1] = pos[i + 2]; pos[i + 2] = -y; }
    // Centraliza e normaliza para o cubo [-1, 1]
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { const v = pos[i + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
    const centro = [0, 1, 2].map(k => (min[k] + max[k]) / 2);
    const meio = Math.max(...[0, 1, 2].map(k => (max[k] - min[k]) / 2)) || 1;
    for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) pos[i + k] = (pos[i + k] - centro[k]) / meio;

    const r = indexar(pos, maxTriangulos);
    const dados = await gzip(empacotar(r));
    return {
        dados,
        triangulos: r.indices.length / 3,
        triangulosOriginais: r.nTriOrig,
        simplificado: r.simplificado,
        medidas: [0, 1, 2].map(k => Math.round((max[k] - min[k]) * 10) / 10)
    };
}
