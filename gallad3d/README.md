# Gallad 3D — site portfólio ✦ (versão 4)

## Novidades da versão 4
- **Abertura de cinema:** tela de carregamento com o GD e uma abertura em que a peça é **"impressa" camada por camada** conforme o cliente rola a página, com régua de camadas e milímetros.
- **Vitrine de destaques** em fundo claro de estúdio: peça grande sem fundo sobre um círculo na cor dela, nome enorme, setas e arrastar para o lado.
- **"Uma peça para cada ocasião":** abas por categoria com a foto de fundo trocando e um cartão de vidro com as peças.
- **Giro 360° real com vídeo do celular:** no painel, envie um vídeo da peça girando — o site tira as fotos sozinho e o cliente gira a peça de verdade arrastando o dedo. Nos cartões, passar o mouse já gira a peça.
- **Foto 3D:** toda foto vira um relevo 3D que balança e pode ser girado (a peça é separada do fundo automaticamente).
- **Controle de cores:** em Configurações → *Cores*: mostrar ou esconder as cores do público e permitir ou não que o cliente escolha a cor. Em cada peça: "Cliente escolhe a cor desta peça" (desligue nas pintadas à mão).
- **12 peças reais** já cadastradas com fotos tratadas (luz e sombra corrigidas, fundo de estúdio) e o fone azul trocado por um **headset gamer preto com RGB**. Os preços estão como "sob consulta" — preencham no painel.
- **Página 404 criativa:** "Peça secreta nº 404 — A Peça Invisível".
- Botão do WhatsApp em pílula: "Vamos falar sobre sua ideia".


Site da **Gallad 3D** (impressão 3D, Jaraguá do Sul — SC), no visual preto, prata e dourado da marca. Tem contas de cliente, um painel para a equipe, peças em **3D girando 360°** e preços por tipo de filamento.

## O que tem no site

- **Contas de cliente:** cadastro com nome, e-mail, WhatsApp, cidade/estado e endereço (opcional, com busca automática pelo CEP), login e a página **Minha conta**. Na conta, o cliente vê os pedidos e o andamento, edita os dados, troca a senha, sai de todos os aparelhos, baixa os dados ou exclui a conta (LGPD).
- **Login obrigatório (opcional):** no painel, em Configurações → *Acesso ao site*, vocês escolhem:
  - **Ligado:** só quem tem conta vê as peças.
  - **Desligado:** todo mundo vê o portfólio, e o login é pedido só na hora do orçamento. Essa opção é melhor para o Google e para quem chega pelo Instagram.
- **Modelo 3D 360°:** quando a peça tem um arquivo 3D, o cliente gira, dá zoom e **vê a peça mudar de cor e de acabamento** (fosco, seda metalizado, PETG translúcido) conforme escolhe.
- **Fotos em 3D:** as fotos aparecem num carrossel 3D giratório (arrastar para girar), e os cartões da galeria inclinam em 3D ao passar o mouse.
- **Filamentos com preço próprio:** cada peça tem um preço por tipo, por exemplo Padrão R$ 8 · Seda R$ 11 · PETG sob consulta. As cores aparecem conforme o filamento escolhido.
- **Seção "Filamentos e cores":** explica cada material com notas de durabilidade, brilho, transparência e resistência ao calor.
- **Pedido pelo WhatsApp:** a mensagem vai pronta com peça, filamento, cor, quantidade e preço.
- **Orçamento sob medida:** ligado à conta do cliente, com foto de referência (privada).
- Também: prévia bonita ao compartilhar no WhatsApp, SEO, Política de Privacidade e Termos de uso.

## O que tem no painel (`/admin`)

| Aba | O que faz |
|---|---|
| 🧩 **Peças** | Fotos, **arquivo 3D (STL, 3MF, OBJ ou GLB)**, preço por filamento, categoria, prazo, pronta entrega/encomenda, destaque, personalizável. |
| 📩 **Pedidos** | Orçamentos com nome, cidade, peça, filamento e cor, e um botão para responder no WhatsApp. |
| 🎨 **Filamentos** | Tipos (Padrão, Seda, PETG… dá para criar outros), com descrição, aparência no 3D e notas. Cada tipo tem as suas cores: liga/desliga "disponível" com um toque quando o filamento acaba. |
| 🗂️ **Categorias** | Os filtros da galeria. |
| 👥 **Usuários** | Lista de clientes. Permite bloquear, gerar senha temporária (para quem esqueceu a senha), excluir ou dar acesso de equipe. |
| 💬 **Depoimentos** / ❓ **Perguntas** | Conteúdo das seções do site. |
| ⚙️ **Configurações** | Textos, contatos, logo, **login obrigatório**, verificação em duas etapas, últimos acessos e backup. |

**Permissões:**
- **Cliente:** vê as peças, faz pedidos e mexe **só nos próprios dados**.
- **Equipe:** acesso total ao painel.

Isso é conferido no servidor, não só na tela.

---

# Como ATUALIZAR o site que já está no ar

Vocês já têm o `gallad3d-site` na Vercel. É só trocar os arquivos e criar uma variável.

### 1. Substituir os arquivos no GitHub
1. Abra o repositório no GitHub e entre na pasta **`gallad3d`** (é onde estão os arquivos hoje).
2. Clique em **Add file** → **Upload files**.
3. No computador, descompacte o zip novo e abra a pasta `gallad3d`.
4. O GitHub aceita **até 100 arquivos por vez**, então são **duas viagens**:
   - **Viagem 1:** arraste tudo de dentro de `gallad3d`, **menos** a pasta `public/exemplos` (mova ela para a Área de Trabalho por um momento). **Commit changes**.
   - **Viagem 2:** no GitHub, entre em `gallad3d` → `public` → **Add file** → **Upload files** e arraste a **pasta `exemplos` inteira** (87 fotos). **Commit changes**.

A Vercel publica sozinha em cerca de 1 minuto. Se não publicar, vá em **Implantações** → **⋯** → **Reimplantar**.

### 2. (Recomendado) Definir o e-mail da equipe
Na Vercel, abra o projeto `gallad3d-site` → **Configurações** → **Variáveis de ambiente** → adicione:
- **Key:** `ADMIN_EMAIL`
- **Value:** o e-mail da Gallad, por exemplo `gallad3d@gmail.com`

Depois faça **Reimplantar**.

> Sem essa variável, a equipe entra com o usuário **`admin`** e a mesma senha de antes (`ADMIN_SENHA`).

### 3. Conferir
- Abra o site. Vai aparecer a tela **"Criar conta grátis / Já tenho conta"**, porque o login vem **ligado**.
- Abra `/admin` e entre com o e-mail (ou `admin`) e a `ADMIN_SENHA`.
- Em **Configurações**, decida se o login fica obrigatório.

> **Os dados antigos são convertidos sozinhos** na primeira abertura: as cores "seda" vão para o tipo Seda, as outras para o Padrão, e o preço antigo vira o preço do Padrão. Confira os preços em cada peça.

---

# Como fazer o Giro 360° com o celular

1. Coloque a peça no centro de um prato giratório (ou de um banquinho que gire), com fundo liso atrás.
2. Celular **parado** (apoiado ou num tripé), na altura da peça. Grave girando a peça devagar — de 10 a 20 segundos para uma volta.
3. No painel: peça → **Giro 360° com vídeo do celular** → escolha 24, 36 ou 48 quadros → envie o vídeo.
4. Arraste a prévia para conferir. Se o vídeo deu a volta completa, ligue **"O vídeo dá a volta completa"** (o giro fica infinito). Clique em **Salvar**.

> Funciona direto no celular. No iPhone, se der erro, vá em Ajustes → Câmera → Formatos → **Mais compatível**.

# Como enviar o modelo 3D de uma peça

1. No painel, abra a peça → **Modelo 3D (360°)** → **Enviar arquivo 3D**.
2. Escolha o **STL**, **3MF**, **OBJ** ou **GLB**. É o mesmo arquivo que vocês fatiam para imprimir.
3. O painel **otimiza e comprime** o arquivo no próprio navegador. Modelos muito detalhados são simplificados para abrir rápido no celular, e o painel avisa quando isso acontece.
4. A prévia aparece girando. Clique em **Salvar**.

**Dicas:**
- Arquivos de até ~150 MB são aceitos. Depois de comprimido, o modelo precisa caber em ~12 MB, o que vale para quase tudo.
- Se a peça aparecer deitada, exporte de novo com o "Z para cima" (padrão dos fatiadores).
- A cor e o brilho no 3D vêm do filamento e da cor que o cliente escolhe. O campo **"Aparência no modelo 3D"** de cada filamento define se ele aparece fosco, metalizado ou translúcido.

---

# Instalação do zero (se for criar outro projeto)

1. **GitHub:** crie um repositório e envie o **conteúdo** da pasta `gallad3d`.
2. **Vercel:** Criar novo → Projeto → Importar o repositório → Predefinição **Outro**. Em Variáveis de ambiente, crie:
   - `ADMIN_SENHA` — **mínimo 10 caracteres**.
   - `ADMIN_EMAIL` — opcional.

   Depois clique em **Implantar**.
3. **Banco:** Armazenamento → abra (ou crie) o banco **Upstash for Redis** → Conectar ao Projeto → **Reimplantar**.
4. **Endereço:** Visão geral → Adicionar Domínio → `nome.vercel.app`.

---

## 🛡️ Segurança

| Proteção | O que impede |
|---|---|
| **Senhas com scrypt** e sal aleatório | Mesmo se o banco vazar, as senhas não podem ser lidas. |
| **Sessões guardadas no servidor** (cookie HttpOnly, Secure, SameSite=Strict) | Roubo de sessão por script. Sair, trocar a senha ou ser bloqueado derruba a sessão **na hora**. |
| **Proteção CSRF** (origem conferida + cabeçalho próprio) | Outro site agindo em nome do usuário. |
| **Permissões conferidas no servidor** | Cliente virar administrador, ver dados de outro cliente ou mexer no painel (testado). |
| **Limite de tentativas** por IP, por conta e no total | Força bruta (a conta trava por 15 min depois de 8 erros) e cadastros em massa. |
| **Verificação em duas etapas** para a equipe | Senha vazada sozinha não basta para entrar no painel. |
| **Política de senha** (mínimo 8 caracteres, letras e números, bloqueia senhas comuns) | Senhas fracas. |
| **Fotos de orçamento privadas** | Só o dono e a equipe veem. |
| **Validação real** de imagens e modelos 3D (confere os bytes) | Arquivos disfarçados. |
| **CSP rígida**, HSTS, X-Frame-Options, nosniff | Injeção de scripts, clickjacking, rebaixamento para HTTP. |
| **Tudo o que o usuário digita é escapado** | XSS (testado com código malicioso no nome). |
| **Nada de senha ou segredo sai na API** (nem no backup) | Vazamento pelo painel. |
| **LGPD**: consentimento, exportar dados, excluir conta | Uso indevido de dados. |

**O que depende de vocês:**
- Ativar a **verificação em duas etapas** no painel (Configurações → Segurança).
- Ativar a verificação em duas etapas também na **Vercel**, no **GitHub** e na **Upstash**.
- Usar uma `ADMIN_SENHA` forte e exclusiva.
- Não compartilhar o arquivo de backup (ele tem dados de clientes).

## Perguntas comuns

**Um cliente esqueceu a senha.**
Painel → **Usuários** → 🔑 → envie a senha temporária pelo WhatsApp. Ao entrar, ele cria uma nova.

**Perdi o celular do código de duas etapas.**
Na Vercel, crie a variável `GALLAD_DESATIVAR_2FA` = `1` → Reimplantar → entre só com a senha → desative e ative de novo → **apague a variável** e reimplante.

**Quero trocar a senha da equipe.**
Na Vercel, edite `ADMIN_SENHA` → Reimplantar.

**Uso comercial.**
O plano grátis da Vercel (Hobby) é para uso pessoal e não comercial. Serve para o piloto. Se o site virar o oficial da empresa, passem para o plano **Pro**.

## Estrutura

```
api/index.js        → função da Vercel (todas as rotas /api)
lib/app.js          → API: site, contas, pedidos, painel, modelos 3D
lib/seguranca.js    → senhas, sessões, CSRF, 2FA, cabeçalhos, validação de arquivos
lib/storage.js      → banco (Upstash Redis na Vercel, dados.json no PC)
public/             → site, entrar, minha conta, privacidade e painel
public/js/          → visualizador 3D e processador de modelos (three.js, MIT)
public/img/         → logos oficiais
src3d/              → código-fonte do 3D (só precisa se for mexer no visualizador: npm run build:3d)
```

## Testar no computador

```bash
npm install
npm run dev
```

O site abre em `http://localhost:3002` e o painel em `/admin` (usuário `admin`, senha `gallad-teste-123`).
