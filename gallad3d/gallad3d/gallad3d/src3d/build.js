// Gera public/js/visor3d.min.js e public/js/modelo3d.min.js (só precisa rodar se mudar src3d/)
// Uso:  npm run build:3d
const path = require('path');
require('esbuild').buildSync({
    entryPoints: { visor3d: path.join(__dirname, 'visor3d.js'), modelo3d: path.join(__dirname, 'modelo3d.js') },
    outdir: path.join(__dirname, '..', 'public', 'js'),
    entryNames: '[name].min',
    bundle: true, minify: true, format: 'esm', target: ['es2020'], legalComments: 'eof',
    nodePaths: [process.env.NODE_PATH_3D || path.join(__dirname, '..', 'node_modules')]
});
console.log('Visualizador 3D compilado.');
