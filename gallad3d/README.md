# Gallad 3D — site portfólio ✦

Site de apresentação da **Gallad 3D** (impressão 3D, Jaraguá do Sul — SC), com o visual preto, prata e dourado do Instagram, e um **painel de administração** para a equipe cadastrar peças, fotos e cores sem mexer em código.

## O que tem no site

- **Topo** com uma animação de impressora 3D construindo uma peça camada por camada.
- **Destaques**: as peças marcadas como destaque no painel.
- **Portfólio**: galeria com busca, filtro por categoria e filtro por cor.
- **Selos de "Pronta entrega" / "Sob encomenda"** e prazo de produção.
- **Links de compartilhamento com prévia**: ao mandar uma peça no WhatsApp, aparece a foto, o nome e o preço.
- **Fotos leves**: a galeria usa miniaturas, então abre rápido no 4G.
- **SEO**: sitemap, robots.txt e dados estruturados de "empresa local" (ajuda a aparecer no Google para "impressão 3D Jaraguá do Sul").
- **Política de Privacidade** (LGPD) em `/privacidade`.
- **Página de cada peça**: fotos em carrossel, preço (ou "sob consulta"), descrição, material, tamanho e escolha de cor. Peças personalizáveis têm um campo para nome ou frase. Tem também quantidade, botão **Pedir pelo WhatsApp** (a mensagem já vai pronta com peça, cor e quantidade), botão para pedir orçamento pelo site e botão de compartilhar.
- **Cores disponíveis**: amostras de todos os filamentos cadastrados.
- **Como funciona**: os passos do processo.
- **Sob medida**: formulário de orçamento com nome, WhatsApp, ideia, quantidade, link e foto de referência. O pedido fica salvo no painel e o cliente continua a conversa no WhatsApp.
- **Quem somos**, **Depoimentos** (aparece só quando houver algum), **Dúvidas** e **Contato**.
- Botão flutuante do WhatsApp em todas as telas.
- Funciona no celular e no computador.

## O que tem no painel (`/admin`)

| Aba | O que faz |
|---|---|
| 🧩 **Peças** | Adicionar, editar, ocultar, excluir e ordenar. Cada peça tem até 12 fotos (a primeira é a capa), nome, descrição, categoria, material, tamanho, preço (opcional, com opção "a partir de"), cores disponíveis, destaque e personalizável. |
| 📩 **Pedidos** | Orçamentos que chegaram pelo site, com botão **Responder no WhatsApp** e status (novo, em conversa, fechado, arquivado). |
| 🎨 **Cores** | Paleta de filamentos: nome, cor, segunda cor (bicolor ou degradê), acabamento (seda, fosco…) e "disponível". Desligue quando o filamento acabar. |
| 🗂️ **Categorias** | Viram os filtros da galeria. |
| 💬 **Depoimentos** | Elogios reais de clientes. |
| ❓ **Perguntas** | Dúvidas frequentes. |
| ⚙️ **Configurações** | Logo, WhatsApp, Instagram, e-mail, cidade, textos do topo, "Quem somos" e passos do "Como funciona". Também tem a parte de **Segurança**: verificação em duas etapas, últimos acessos, sair de todos os aparelhos e backup. |

> **Peças de exemplo:** na primeira vez que o site abre, ele cria 10 peças de exemplo com base no Instagram (boneco de neve tricô, gnomos, caneca Monster etc.), **sem fotos**. No painel elas aparecem com a etiqueta "Exemplo". É só adicionar as fotos e ajustar, ou excluir.

---

# Como colocar no ar (passo a passo)

São 6 partes, uns 15 minutos. Siga na ordem.

## PARTE 1 — Subir os arquivos no GitHub

1. No GitHub, clique no **+** (canto superior direito) → **New repository**.
2. Nome: `gallad3d-site`. Marque **Private**. Clique em **Create repository**.
3. Na página do repositório vazio, clique no link **uploading an existing file**.
4. No computador, descompacte o zip e **abra a pasta `gallad3d`**. Selecione **tudo o que está dentro dela**: as pastas `api`, `lib` e `public`, e os arquivos `package.json`, `vercel.json` etc. Arraste para o GitHub.
   - ⚠️ Arraste o **conteúdo** da pasta, não a pasta `gallad3d` inteira.
5. Clique em **Commit changes**.

✅ **Para conferir:** a primeira tela do repositório deve mostrar direto `api`, `lib`, `public`, `package.json`… e **não** uma pasta `gallad3d`.

## PARTE 2 — Criar o projeto na Vercel (com a senha do painel)

1. Na Vercel, clique em **Criar novo** (canto superior direito) → **Projeto**.
2. Ache o repositório `gallad3d-site` e clique em **Importar**.
3. Na tela de configuração:
   - **Predefinição de estrutura (Framework Preset):** escolha **Outro** (Other).
   - **Diretório raiz:** deixe como está (`./`). Só mude se, na Parte 1, os arquivos tiverem ficado dentro de uma pasta. Nesse caso, escolha a pasta.
   - Abra **Variáveis de ambiente** (Environment Variables) e adicione:
     - **Key:** `ADMIN_SENHA`
     - **Value:** a senha que a equipe vai usar no painel. **Mínimo de 10 caracteres** (o painel recusa senhas mais curtas). Misture letras, números e símbolos, por exemplo `Ouro#Gallad-2026!`. Anote num lugar seguro.
     - Clique em **Add** (Adicionar).
4. Clique em **Deploy** (Implantar).
5. Espere ficar verde (**Ready**). Se você abrir o site agora, vai aparecer um erro de banco de dados. É normal: falta a Parte 3.

## PARTE 3 — Conectar o banco de dados

Dá para **reaproveitar o mesmo banco Upstash da biblioteca**. Os dados não se misturam, porque este site usa as chaves com o prefixo `gallad:`.

1. No menu da esquerda da Vercel, clique em **Armazenamento**.
2. Clique no banco que já existe (`upstash-kv-fuchsia-anchor`).
3. Clique em **Conectar ao Projeto**.
4. Escolha o projeto **gallad3d-site**, deixe Development, Preview e Production marcados, e clique em **Conectar**.

> Se preferir um banco separado: em **Armazenamento** → **Criar banco de dados** → **Upstash for Redis** (não escolha o que se chama só "Redis") → **Free** → **Criar** → conecte ao projeto `gallad3d-site`.

## PARTE 4 — Publicar de novo

1. Abra o projeto **gallad3d-site** → **Implantações**.
2. Na linha verde de cima, clique em **⋯** → **Reimplantar** → **Reimplantar**.
3. Espere ficar verde.

## PARTE 5 — Endereço do site

1. Vá em **Visão geral**. Se aparecer **"Domínio sem produção"**, clique em **Adicionar Domínio**.
2. Escreva, por exemplo, `gallad3d.vercel.app` e clique em **Adicionar**. Se perguntar o ambiente, escolha **Produção**. Se o nome já estiver em uso, tente outro, como `gallad3d-site.vercel.app`.
3. Clique em **Visite**.

✅ **O site abre** com o topo preto e dourado e as peças de exemplo.

## PARTE 6 — Entrar no painel

1. Abra o endereço do site com **`/admin`** no final, por exemplo `https://gallad3d.vercel.app/admin`.
2. Digite a senha que você colocou em `ADMIN_SENHA`.
3. **Primeira coisa a fazer:** vá em **Configurações**, role até **Segurança** e clique em **Ativar verificação em duas etapas**. Siga os 3 passos da tela com o Google Authenticator no celular. A partir daí, além da senha, o painel pede um código que muda a cada 30 segundos.
4. Depois confira o WhatsApp e os textos em **Configurações**, cadastre as **Cores** e, por fim, as **Peças** (com as fotos).

> **Dica:** no celular, abra o `/admin` e use **Adicionar à tela inicial**. Assim a equipe cadastra peças tirando foto direto pelo celular.

---

## Perguntas comuns

**Perdi o celular do código (verificação em duas etapas).**
Na Vercel: **Configurações → Variáveis de ambiente** → crie `GALLAD_DESATIVAR_2FA` com o valor `1` → **Reimplantar**. Entre no painel só com a senha, vá em **Segurança**, desative e ative de novo com o celular novo. Depois **apague a variável** `GALLAD_DESATIVAR_2FA` e reimplante.

**Apareceu um acesso estranho em "Últimos acessos".**
Troque a `ADMIN_SENHA` na Vercel, reimplante e, no painel, toque em **Sair de todos os aparelhos**.

**Esqueci a senha do painel / quero trocar.**
Na Vercel: **Configurações → Variáveis de ambiente** → edite `ADMIN_SENHA` → salve → **Reimplantar**. A senha antiga para de funcionar na hora.

**Aparece "Senha do painel não configurada".**
A variável `ADMIN_SENHA` não foi criada ou faltou o **Reimplantar**. Veja a Parte 2, item 3.

**Aparece "Banco de dados não conectado".**
Faltou a Parte 3 ou a Parte 4.

**Mudei algo no painel e o site não mudou.**
Espere uns 10 segundos e atualize a página.

**Uso comercial.**
O plano grátis da Vercel (Hobby) é para uso pessoal e não comercial. Para o **piloto/apresentação** não tem problema. Se o site virar o oficial da empresa, o certo é passar o projeto para o plano **Pro** da Vercel (ou outra hospedagem).

---

## 🛡️ Segurança do site

O site é público, então foi feito para resistir aos ataques mais comuns:

| Proteção | O que impede |
|---|---|
| **Sessão em cookie HttpOnly, Secure e SameSite=Strict** | Um script malicioso não consegue roubar o acesso ao painel. |
| **Proteção CSRF** (origem conferida + cabeçalho exclusivo do painel) | Outro site não consegue fazer ações no painel "em nome" de quem está logado. |
| **Limite de tentativas** salvo no banco (vale para todos os servidores) | Força bruta: 6 tentativas de senha a cada 15 minutos por IP e 40 por hora no total. |
| **Verificação em duas etapas (TOTP)** | Mesmo com a senha vazada, ninguém entra sem o celular. |
| **Registro dos últimos acessos** e **"Sair de todos os aparelhos"** | Mostra quem entrou e derruba todas as sessões na hora. |
| **Senha mínima de 10 caracteres** | O painel não funciona com senha fraca. |
| **Content-Security-Policy rígida** e outros cabeçalhos (HSTS, X-Frame-Options, nosniff, Permissions-Policy) | Bloqueia scripts injetados, o site aparecendo "dentro" de outro (clickjacking) e o rebaixamento para HTTP. |
| **Tudo que vem do usuário é escapado** antes de aparecer na tela | Injeção de código (XSS) pelo formulário ou pelo painel. |
| **Validação real das imagens** (confere os bytes do arquivo, não só a extensão) | Arquivos disfarçados de imagem. As imagens ainda são servidas com política "sandbox". |
| **Fotos enviadas por clientes ficam privadas** | Só aparecem dentro do painel logado. |
| **Anti-spam no orçamento**: campo-armadilha, tempo mínimo de preenchimento, 5 pedidos por hora por IP e teto diário | Robôs enchendo o banco ou a caixa de pedidos. |
| **Erros sem detalhes internos** e IDs aleatórios impossíveis de adivinhar | Vazamento de informação e "chutar" endereços. |
| **LGPD**: consentimento obrigatório, Política de Privacidade e exclusão de pedidos | Uso indevido de dados de clientes. |

**O que depende de vocês:**
- Ativar a verificação em duas etapas logo no primeiro acesso.
- Usar uma senha forte que não seja usada em nenhum outro lugar.
- Ativar a verificação em duas etapas também nas contas da **Vercel**, do **GitHub** e da **Upstash**. Quem entra nelas controla o site inteiro.
- Não compartilhar o arquivo de backup (ele tem dados de clientes).

---

## Testar no computador (opcional)

```bash
npm install
npm run dev
```

O site abre em `http://localhost:3002` e o painel em `http://localhost:3002/admin` (senha de teste: `gallad-teste-123`). Sem o Redis, os dados ficam no arquivo `dados.json`.

## Estrutura

```
api/index.js      → função da Vercel (todas as rotas /api)
lib/app.js        → API: site, imagens, orçamentos, painel
lib/seguranca.js  → sessão, CSRF, verificação em duas etapas, cabeçalhos, validação de imagens
lib/storage.js    → banco (Upstash Redis na Vercel, dados.json no PC)
public/           → site (index.html, site.css, site.js), privacidade e painel (admin.html, admin.css, admin.js)
public/vendor/    → gerador de QR Code (qrcode-generator, licença MIT)
vercel.json       → configuração da Vercel
```
