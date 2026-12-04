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
