// Para testar no computador:  npm install  →  npm run dev  →  http://localhost:3002
// Sem variáveis do Redis, os dados ficam no arquivo dados.json desta pasta.
// Senha do painel no teste local: a de ADMIN_SENHA, ou "gallad-teste-123".
const path = require('path');
const express = require('express');
if (!process.env.ADMIN_SENHA) process.env.ADMIN_SENHA = 'gallad-teste-123';
const api = require('./lib/app');
const { motor } = require('./lib/storage');
const { aplicarCabecalhos } = require('./lib/seguranca');

const PORT = process.env.PORT || 3002;
const servidor = express();
servidor.disable('x-powered-by');
servidor.use(aplicarCabecalhos);
servidor.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'], index: 'index.html' }));
servidor.use(api);
servidor.use((req, res) => res.status(404).sendFile(path.join(__dirname, 'public', '404.html')));
servidor.listen(PORT, () => {
    console.log(`\n  GALLAD 3D  →  http://localhost:${PORT}`);
    console.log(`  Painel     →  http://localhost:${PORT}/admin   (senha: ${process.env.ADMIN_SENHA})`);
    console.log(`  Dados      →  ${motor ? motor.tipo : 'não configurado'}\n`);
});
