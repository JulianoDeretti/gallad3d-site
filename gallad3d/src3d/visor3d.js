// ══════════════════════════════════════════════════════════════
// Visualizador 3D da Gallad — mostra a peça girando 360°, com a cor
// e o acabamento do filamento escolhido (fosco, seda ou translúcido).
// Compilado para public/js/visor3d.min.js com:  npm run build:3d
// ══════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// Lê o formato compacto "G3D1" gerado pelo painel
export function decodificar(buffer) {
    const dv = new DataView(buffer);
    const magia = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
    if (magia !== 'G3D1') throw new Error('Arquivo 3D inválido');
    const nVert = dv.getUint32(4, true);
    const nIdx = dv.getUint32(8, true);
    const bytesIdx = dv.getUint8(12);
    const posBytes = nVert * 6;
    const inicioIdx = 16 + posBytes + ((4 - (posBytes % 4)) % 4);
    const pos = new Int16Array(buffer.slice(16, 16 + posBytes));
    const idx = bytesIdx === 2 ? new Uint16Array(buffer.slice(inicioIdx, inicioIdx + nIdx * 2)) : new Uint32Array(buffer.slice(inicioIdx, inicioIdx + nIdx * 4));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3, true));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
}

export async function baixarModelo(modelo) {
    const partes = await Promise.all(Array.from({ length: modelo.partes }, (_, i) =>
        fetch(`/api/modelos/${encodeURIComponent(modelo.id)}/${i}`).then(r => { if (!r.ok) throw new Error('Falha ao baixar o modelo'); return r.arrayBuffer(); })));
    const blob = new Blob(partes);
    const fluxo = blob.stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(fluxo).arrayBuffer();
}

function criarMaterial(hex = '#d9ab4f', acabamento = 'fosco') {
    const cor = new THREE.Color(hex);
    if (acabamento === 'seda') {
        return new THREE.MeshPhysicalMaterial({ color: cor, metalness: 0.55, roughness: 0.26, clearcoat: 0.7, clearcoatRoughness: 0.18 });
    }
    if (acabamento === 'translucido') {
        return new THREE.MeshPhysicalMaterial({ color: cor, metalness: 0, roughness: 0.12, transmission: 0.72, thickness: 0.8, ior: 1.52, attenuationColor: cor, attenuationDistance: 1.2, side: THREE.DoubleSide });
    }
    return new THREE.MeshStandardMaterial({ color: cor, metalness: 0.02, roughness: 0.62 });
}

export function suportaWebGL() {
    try { const c = document.createElement('canvas'); return Boolean(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch { return false; }
}

export function criarVisor(container, geometria, { cor, acabamento } = {}) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const cena = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    cena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 100);
    camera.position.set(0, 0.55, 3.6);

    cena.add(new THREE.HemisphereLight(0xffffff, 0x2a2418, 0.55));
    const chave = new THREE.DirectionalLight(0xfff1d6, 1.6); chave.position.set(2.5, 3, 2.5); cena.add(chave);
    const contra = new THREE.DirectionalLight(0xf6dc96, 1.2); contra.position.set(-3, 1.5, -2.5); cena.add(contra);
    const frio = new THREE.DirectionalLight(0xbcd2ff, 0.5); frio.position.set(-2, -1, 3); cena.add(frio);

    // A peça fica normalizada no cubo [-1, 1]; ajusta para caber na tela
    const malha = new THREE.Mesh(geometria, criarMaterial(cor, acabamento));
    const caixa = geometria.boundingBox;
    const tamanho = new THREE.Vector3(); caixa.getSize(tamanho);
    const escala = 1.6 / Math.max(tamanho.x, tamanho.y, tamanho.z);
    malha.scale.setScalar(escala);
    const centro = new THREE.Vector3(); caixa.getCenter(centro);
    malha.position.set(-centro.x * escala, -caixa.min.y * escala - 0.8, -centro.z * escala);
    cena.add(malha);

    // "Mesa da impressora": anel dourado embaixo da peça
    const anel = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.08, 96), new THREE.MeshBasicMaterial({ color: 0xd9ab4f, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    anel.rotation.x = -Math.PI / 2; anel.position.y = -0.805; cena.add(anel);
    const sombra = new THREE.Mesh(new THREE.CircleGeometry(1.05, 64), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35 }));
    sombra.rotation.x = -Math.PI / 2; sombra.position.y = -0.81; cena.add(sombra);

    const controles = new OrbitControls(camera, renderer.domElement);
    controles.target.set(0, 0, 0);
    controles.enableDamping = true;
    controles.enablePan = false;
    controles.minDistance = 1.6;
    controles.maxDistance = 7;
    controles.autoRotate = true;
    controles.autoRotateSpeed = 2.2;
    let retomar;
    controles.addEventListener('start', () => { controles.autoRotate = false; clearTimeout(retomar); });
    controles.addEventListener('end', () => { retomar = setTimeout(() => { controles.autoRotate = true; }, 3500); });

    const ajustar = () => {
        const w = container.clientWidth || 300, h = container.clientHeight || 300;
        renderer.setSize(w, h, false);
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        // Enquadra a peça inteira, em tela deitada ou em pé
        if (!mexeu) {
            const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
            const d = Math.max(1.3 / t, 1.15 / (t * camera.aspect));
            camera.position.normalize().multiplyScalar(d);
            controles.maxDistance = d * 2;
        }
    };
    let mexeu = false;
    controles.addEventListener('start', () => { mexeu = true; });
    const ro = new ResizeObserver(ajustar); ro.observe(container); ajustar();

    let visivel = true, ativo = true;
    const io = new IntersectionObserver(([e]) => { visivel = e.isIntersecting; }); io.observe(container);
    renderer.setAnimationLoop(() => {
        if (!ativo || !visivel || document.hidden) return;
        controles.update();
        renderer.render(cena, camera);
    });

    return {
        definirMaterial(hex, acab) {
            const antigo = malha.material;
            malha.material = criarMaterial(hex, acab);
            antigo.dispose();
        },
        destruir() {
            ativo = false;
            renderer.setAnimationLoop(null);
            ro.disconnect(); io.disconnect();
            controles.dispose();
            malha.material.dispose(); geometria.dispose();
            pmrem.dispose(); renderer.dispose();
            renderer.domElement.remove();
        }
    };
}

// ══════════════════════════════════════════════════════════════
// Foto 3D: transforma uma foto comum em relevo 3D.
// Separa a peça do fundo (fundo liso ou recorte com transparência),
// "infla" a silhueta para ganhar volume e deixa girar ±40°.
// ══════════════════════════════════════════════════════════════

function carregarImagem(url) {
    return new Promise((ok, falha) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => ok(img);
        img.onerror = () => falha(new Error('Não consegui abrir a foto'));
        img.src = url;
    });
}

function mascaraDaFoto(dados, w, h, temAlfa) {
    const n = w * h, m = new Float32Array(n);
    if (temAlfa) {
        for (let i = 0; i < n; i++) m[i] = dados[i * 4 + 3] / 255;
        return m;
    }
    // Cor média da borda = cor do fundo
    const borda = [];
    for (let x = 0; x < w; x++) borda.push(x, (h - 1) * w + x);
    for (let y = 0; y < h; y++) borda.push(y * w, y * w + w - 1);
    const cor = (i) => [dados[i * 4] / 255, dados[i * 4 + 1] / 255, dados[i * 4 + 2] / 255];
    const media = [0, 0, 0];
    borda.forEach(i => { const c = cor(i); media[0] += c[0]; media[1] += c[1]; media[2] += c[2]; });
    media.forEach((_, k) => { media[k] /= borda.length; });
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const fundo = new Uint8Array(n);
    const fila = new Int32Array(n);
    let ini = 0, fim = 0;
    for (const i of borda) if (!fundo[i] && dist(cor(i), media) < 0.24) { fundo[i] = 1; fila[fim++] = i; }
    while (ini < fim) {
        const i = fila[ini++], x = i % w, c = cor(i);
        const viz = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w];
        for (const j of viz) {
            if (j < 0 || j >= n || fundo[j]) continue;
            const cj = cor(j);
            if (dist(cj, c) < 0.055 && dist(cj, media) < 0.32) { fundo[j] = 1; fila[fim++] = j; }
        }
    }
    for (let i = 0; i < n; i++) m[i] = fundo[i] ? 0 : 1;
    return m;
}

function suavizar(a, w, h, r) {
    const t = new Float32Array(a.length), o = new Float32Array(a.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let s = 0, c = 0;
        for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < w) { s += a[y * w + xx]; c++; } }
        t[y * w + x] = s / c;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let s = 0, c = 0;
        for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < h) { s += t[yy * w + x]; c++; } }
        o[y * w + x] = s / c;
    }
    return o;
}

// Distância de cada ponto até a borda da silhueta (chanfro 3-4)
function distanciaBorda(m, w, h) {
    const INF = 1e9, d = new Float32Array(w * h);
    for (let i = 0; i < d.length; i++) d[i] = m[i] > 0.5 ? INF : 0;
    const v = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? 0 : d[y * w + x];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x; if (!d[i]) continue;
        d[i] = Math.min(d[i], v(x - 1, y) + 1, v(x, y - 1) + 1, v(x - 1, y - 1) + 1.414, v(x + 1, y - 1) + 1.414);
    }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
        const i = y * w + x; if (!d[i]) continue;
        d[i] = Math.min(d[i], v(x + 1, y) + 1, v(x, y + 1) + 1, v(x + 1, y + 1) + 1.414, v(x - 1, y + 1) + 1.414);
    }
    return d;
}

export async function criarFoto3D(container, url, { recorte = false } = {}) {
    const img = await carregarImagem(url);
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const G = 190;
    const gw = Math.max(8, Math.round(iw >= ih ? G : G * iw / ih)), gh = Math.max(8, Math.round(ih >= iw ? G : G * ih / iw));
    const pc = document.createElement('canvas'); pc.width = gw; pc.height = gh;
    const pctx = pc.getContext('2d', { willReadFrequently: true });
    pctx.drawImage(img, 0, 0, gw, gh);
    const dados = pctx.getImageData(0, 0, gw, gh).data;
    let m = mascaraDaFoto(dados, gw, gh, recorte);
    let soma = 0; for (const v of m) soma += v;
    const frac = soma / m.length;
    const plano = frac < 0.03 || frac > 0.97;
    if (plano) m = m.map(() => 1);

    // Profundidade: silhueta "inflada" + um pouco do relevo da própria foto
    const d = distanciaBorda(m, gw, gh);
    let dmax = 1; for (const v of d) if (v > dmax) dmax = v;
    const lum = new Float32Array(gw * gh);
    for (let i = 0; i < lum.length; i++) lum[i] = (dados[i * 4] * 0.3 + dados[i * 4 + 1] * 0.59 + dados[i * 4 + 2] * 0.11) / 255;
    const lumB = suavizar(lum, gw, gh, 4);
    let prof = new Float32Array(gw * gh);
    for (let i = 0; i < prof.length; i++) prof[i] = m[i] > 0.5 ? Math.sqrt(d[i] / dmax) + (lum[i] - lumB[i]) * 0.35 : 0;
    prof = suavizar(prof, gw, gh, 1);

    const W = 2 * gw / Math.max(gw, gh), H = 2 * gh / Math.max(gw, gh);
    const PROF = plano ? 0.04 : 0.42;
    const geo = new THREE.PlaneGeometry(W, H, gw - 1, gh - 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, prof[i] * PROF);
    geo.computeVertexNormals();

    // Textura em alta + máscara com borda suave
    const esc = Math.min(1, 1400 / Math.max(iw, ih));
    const tc = document.createElement('canvas'); tc.width = Math.round(iw * esc); tc.height = Math.round(ih * esc);
    tc.getContext('2d').drawImage(img, 0, 0, tc.width, tc.height);
    const mc = document.createElement('canvas'); mc.width = gw; mc.height = gh;
    const mctx = mc.getContext('2d'); const mi = mctx.createImageData(gw, gh);
    const ms = recorte ? m : suavizar(m, gw, gh, 1);
    for (let i = 0; i < ms.length; i++) { const v = Math.round(ms[i] * 255); mi.data[i * 4] = mi.data[i * 4 + 1] = mi.data[i * 4 + 2] = v; mi.data[i * 4 + 3] = 255; }
    mctx.putImageData(mi, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);
    const textura = new THREE.CanvasTexture(tc); textura.colorSpace = THREE.SRGBColorSpace; textura.anisotropy = 4;
    const alfa = new THREE.CanvasTexture(mc);
    const material = new THREE.MeshStandardMaterial({ map: textura, alphaMap: recorte ? null : alfa, alphaTest: 0.5, transparent: false, side: THREE.DoubleSide, roughness: 0.55, metalness: 0, emissive: 0xffffff, emissiveMap: textura, emissiveIntensity: 0.78 });
    const malha = new THREE.Mesh(geo, material);
    const grupo = new THREE.Group(); grupo.add(malha);
    const cena = new THREE.Scene(); cena.add(grupo);
    // Luz suave só para dar volume (a foto já tem a própria iluminação)
    const luz = new THREE.DirectionalLight(0xffffff, 0.55); luz.position.set(1.5, 2, 3); cena.add(luz);
    cena.add(new THREE.AmbientLight(0xffffff, 0.12));
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);

    const ajustar = () => {
        const w = container.clientWidth || 300, h = container.clientHeight || 300;
        renderer.setSize(w, h, false);
        renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
        camera.aspect = w / h; camera.updateProjectionMatrix();
        const t = Math.tan(THREE.MathUtils.degToRad(15));
        camera.position.set(0, 0, Math.max((H / 2) / t, (W / 2) / (t * camera.aspect)) * 1.08 + PROF);
    };
    const ro = new ResizeObserver(ajustar); ro.observe(container); ajustar();

    // Balanço automático + arrastar
    let alvoY = 0, alvoX = 0, yaw = 0, pitch = 0, arrastando = false, px = 0, py = 0, ultimoToque = -1e9;
    const LIM = 0.72;
    const el = renderer.domElement;
    el.style.touchAction = 'pan-y';
    el.addEventListener('pointerdown', (e) => { arrastando = true; px = e.clientX; py = e.clientY; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', (e) => {
        if (!arrastando) return;
        alvoY = Math.max(-LIM, Math.min(LIM, alvoY + (e.clientX - px) * 0.006));
        alvoX = Math.max(-0.3, Math.min(0.3, alvoX + (e.clientY - py) * 0.004));
        px = e.clientX; py = e.clientY; ultimoToque = performance.now();
    });
    const soltar = () => { arrastando = false; ultimoToque = performance.now(); };
    el.addEventListener('pointerup', soltar); el.addEventListener('pointercancel', soltar);
    const reduzir = matchMedia('(prefers-reduced-motion: reduce)').matches;

    let ativo = true, visivel = true;
    const io = new IntersectionObserver(([e]) => { visivel = e.isIntersecting; }); io.observe(container);
    renderer.setAnimationLoop((t) => {
        if (!ativo || !visivel || document.hidden) return;
        if (!arrastando && performance.now() - ultimoToque > 2500 && !reduzir) {
            alvoY = Math.sin(t / 1000 * 0.7) * 0.42;
            alvoX = Math.sin(t / 1000 * 0.45) * 0.08;
        }
        yaw += (alvoY - yaw) * 0.08; pitch += (alvoX - pitch) * 0.08;
        grupo.rotation.y = yaw; grupo.rotation.x = pitch;
        luz.position.set(1.5 - yaw * 2, 2, 3);
        renderer.render(cena, camera);
    });

    return {
        plano,
        destruir() {
            ativo = false;
            renderer.setAnimationLoop(null);
            ro.disconnect(); io.disconnect();
            geo.dispose(); material.dispose(); textura.dispose(); alfa.dispose();
            renderer.dispose(); el.remove();
        }
    };
}
