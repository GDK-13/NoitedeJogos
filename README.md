# Noite de Jogos — jogos online com amigos

Site estático para jogar com a galera no celular ou no PC, feito para ser publicado no
**GitHub Pages**. Tem onze jogos, salas com código de 6 letras, chat, moderação,
espectadores, ranking Elo e modo prática.

> O GitHub Pages só entrega arquivos estáticos. Para o multiplayer em tempo real, o projeto
> usa o **Firebase Realtime Database** (plano gratuito). Sem a configuração do Firebase, o
> site abre em **modo prática** e todos os jogos continuam funcionando offline.

## O que tem

- **11 jogos, todos para até 12 jogadores:** Jogo da Velha, Termo, Forca, Adedonha,
  Batalha Naval, Sudoku, Caça-Palavras, Sinuca (8-ball americano com física
  realista), Tricky Towers (física peça a peça), **Dominó de arrastar** e
  **Cruzadas (palavras cruzadas)**.
- **Dois formatos de partida:**
  - **Clássico** — todos jogam juntos, pontuação acumulada (Termo, Forca,
    Adedonha, Sudoku, Caça-Palavras, Cruzadas) ou duelo 1x1 (Velha, Batalha,
    Sinuca, Dominó).
  - **Mata-mata / Battle Royale** — nos duelos (Velha, Batalha, Sinuca)
    com 3+ jogadores: duelos sequenciais, quem perde está fora, o vencedor encara
    o próximo até sobrar um campeão. Nos jogos de festa: metade é eliminada a
    cada rodada até restar um sobrevivente.
- **Sinuca com regras americanas (WPA 8-ball):** mesa aberta após a quebra, grupos
  (lisas × listradas) definidos na primeira bola encaçapada legalmente, bola na
  mão nas faltas — atrás da linha de saída nas faltas de quebra —, a 8 na caçapa
  na quebra volta ao spot, e vitória/derrota pela 8 corretas. Física própria com
  atrito de deslizamento/rolamento, puxada (draw), acompanhar (follow), efeito
  lateral com throw, tabelas com restituição dependente da velocidade e caçapas
  com bocas — a bola pode bater na boca e não cair. A simulação é determinística:
  quem assiste vê a mesma tacada recalculada no próprio navegador.
- **Termo com dicionário:** a tentativa precisa ser uma palavra que existe. O
  dicionário aceita **8 mil+ palavras** (dicionário IME-USP + lista de
  frequência) e a palavra secreta sai de uma base curada de **3 mil+ palavras
  comuns** — dá para clicar num quadrado da linha atual para editar a letra
  naquela posição (setas ← → movem o cursor). Para importar mais palavras
  (arquivo `.txt` ou URL), use `scripts/importar-palavras.mjs` (detalhes em
  [Importar palavras do Termo](#importar-palavras-do-termo)).
- **Tricky Towers com física de verdade:** cada peça é um corpo que precisa de
  apoio — dá para balancear peças na beirada e fazer **pontes entre duas
  torres** (o peso se divide entre os apoios). A torre tomba no pivô fraco: só
  a parte desequilibrada cai rolando, o resto fica de pé, e tudo é
  recalculado em cascata. Perto do limite, a torre **balança** avisando que
  está quase caindo.
- **Dominó de arrastar (dupla-seis):** quem tem a maior carroça abre o jogo jogando
  ela; sem pedra que case, compre do monte; monte vazio, passe a vez. Bateu (ficou
  sem pedras) venceu e leva a soma das mãos dos outros; jogo trancado, vence a mão
  mais leve. **Mesas de até 4:** até 4 jogadores dividem a mesma mesa; com mais
  gente a sala se divide em mesas de 4 que jogam ao mesmo tempo (11 → 4+4+3,
  6 → 4+2; ninguém fica sozinho: 5 → 3+2). Quem desconectou na própria vez pode
  ser substituído por uma jogada automática dos colegas de mesa.
- **Cruzadas (palavras cruzadas):** a mesma cruzada para todos — preencha
  pelas dicas antes do relógio zerar. Palavra certa +10, palavra completa
  errada −2, cruzada inteira +50. A dificuldade muda o tempo e o número de
  palavras (Fácil 5 min/6 · Médio 7 min/8 · Difícil 9 min/10). Pode jogar no
  formato clássico ou battle royale.
- **Salas com código:** o anfitrião cria a sala, define o jogo, o número de jogadores e se
  a partida é ranqueada. O código aparece na tela e pode ser copiado como convite.
- **Perfil:** nome e foto de perfil (upload de imagem ou avatar rápido), salvos no
  aparelho e sincronizados com o Firebase quando o multiplayer está ativo.
- **Ranking Elo:** cada jogo tem um rating separado. Partidas ranqueadas atualizam o Elo e
  o leaderboard. Duelos usam a fórmula clássica; jogos de festa usam a colocação.
- **Espectadores:** qualquer pessoa pode assistir a uma partida ao vivo (com troca de
  tabuleiro no Termo/Sudoku). No mata-mata, quem está fora do duelo atual assiste
  até chegar sua vez.
- **Moderação:** o anfitrião pode expulsar, silenciar no chat, promover moderadores,
  transferir o posto de anfitrião e bloquear a sala.
- **Chat de sala:** conversa durante o lobby e a partida, com silenciamento.
- **Modo prática:** todos os jogos têm um modo solo para treinar sem Firebase.
- **Responsivo:** layout mobile-first com controles adaptados — teclado na tela e botões
  grandes no celular (com vibração de resposta no Android). No Tricky Towers, além dos
  botões, dá para jogar com gestos no canvas: **arraste** para os lados para mover a
  peça, **toque** para girar e **deslize para baixo** para acelerar a queda. No PC,
  cada jogo aceita teclado físico: A-Z na Forca, setas + 1-9 no Sudoku, R gira o navio
  na Batalha Naval, setas/espaço na Sinuca, ←→↑Z/X no Tricky Towers.
- **Tema claro/escuro** com preferência salva no navegador.

## Stack

- Next.js 16 (App Router) + TypeScript
- Tailwind CSS 4 + componentes shadcn/ui
- Firebase JS SDK (Realtime Database + Authentication anônima)
- Sonner para notificações
- Hospedagem: GitHub Pages (export estático)

## Como rodar localmente

```bash
bun install
bun run dev
```

Abra `http://localhost:3000`. Sem configurar o Firebase, o site funciona em modo prática.
Para testar o multiplayer local, veja [Emulador do Firebase](#emulador-do-firebase-opcional).

## Configurar o multiplayer (Firebase)

O objetivo é copiar a configuração pública do Firebase para
[`public/firebase-config.js`](public/firebase-config.js). Isso evita rebuilds: depois do
deploy, dá até para trocar a configuração editando esse arquivo e fazendo um novo commit.

### 1. Criar o projeto

1. Acesse <https://console.firebase.google.com>.
2. Clique em **Adicionar projeto**.
3. Dê um nome (por exemplo, `arena-jogos`), aceite os termos e crie.
4. Não é preciso ativar Google Analytics.

### 2. Criar o Realtime Database

1. No menu **Compilar** (Build), abra **Realtime Database**.
2. Clique em **Criar banco de dados**.
3. Escolha a localização mais próxima do Brasil (por exemplo, `southamerica-east1`).
4. Escolha **Iniciar no modo de teste** por enquanto. As regras do projeto estão em
   [`database.rules.json`](database.rules.json) e podem ser coladas no editor de regras.

### 3. Ativar login anônimo

1. No menu **Compilar**, abra **Authentication**.
2. Em **Sign-in method**, ative **Anônimo** (Anonymous).
3. Salve.

O login anônimo é usado apenas para dar um UID estável a cada navegador. Não pede e-mail,
senha nem dado pessoal.

### 4. Copiar a configuração do app web

1. Em **Configurações do projeto** (engrenagem) → **Geral**, desça até **Seus apps**.
2. Clique no ícone da web (`</>`), registre um app com o nome que quiser e copie o objeto
   `firebaseConfig`.
3. Abra [`public/firebase-config.js`](public/firebase-config.js) e preencha:

```js
window.__ARENA_FIREBASE__ = {
  apiKey: "AIza...",
  authDomain: "seu-projeto.firebaseapp.com",
  projectId: "seu-projeto",
  storageBucket: "seu-projeto.appspot.com",
  messagingSenderId: "123456789",
  appId: "1:123456789:web:abc123",
  databaseURL: "https://seu-projeto-default-rtdb.firebaseio.com",
  emulator: false,
};
```

> O `apiKey` do Firebase é público por padrão. Ele não dá acesso sozinho: quem controla o
> acesso são as regras do Realtime Database.

### 5. Aplicar as regras do banco

No console do Firebase, abra **Realtime Database → Regras** e cole o conteúdo de
[`database.rules.json`](database.rules.json). As regras incluem os índices necessários para
a lista de salas e o leaderboard.

As regras incluídas são **abertas** (leitura e escrita públicas), pensadas para uma
comunidade pequena e para você colocar o site no ar rapidamente. Se o site for público e
competitivo, restrinja as escritas por autenticação e valide os campos no servidor. Veja
[Limitações e segurança](#limitações-e-segurança).

### 6. Testar

Faça o commit e abra o site. O indicador no topo deve mostrar jogadores online. Crie uma
sala, abra o link em outra aba ou em outro aparelho e entre com o código.

## Deploy no GitHub Pages

1. Crie um repositório no GitHub e envie o projeto:
   ```bash
   git init
   git add .
   git commit -m "Arena: jogos online com amigos"
   git branch -M main
   git remote add origin https://github.com/SEU-USUARIO/SEU-REPOSITORIO.git
   git push -u origin main
   ```
2. No repositório, abra **Settings → Pages**.
3. Em **Build and deployment**, escolha **Source: GitHub Actions**.
4. O workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) já está no
   projeto. A cada push na `main`, ele instala as dependências, gera o site estático com
   `NEXT_OUTPUT=export` e publica em GitHub Pages.
5. Acompanhe em **Actions**. O link aparece no card de ambiente do job de deploy.

### Caminho base (basePath)

O workflow calcula automaticamente:

- **Página de projeto** (`github.com/usuario/repo`): basePath `/repo`.
- **Página de usuário** (`usuario.github.io`): basePath vazio.

Se você usar um **domínio customizado** (por exemplo, `jogos.seudominio.com`), o basePath
também deve ser vazio. Edite o workflow e troque a env `NEXT_PUBLIC_BASE_PATH` por `""`, ou
publique a partir de um repositório `usuario.github.io`.

### Configuração sem rebuild

O arquivo `public/firebase-config.js` é copiado para o site final. Depois do primeiro
deploy, você pode alterar a configuração do Firebase e fazer um novo push; o Next.js não
precisa ser recompilado para o arquivo estático ser atualizado, mas o workflow roda de
qualquer forma.

## Emulador do Firebase (opcional)

Para testar o multiplayer sem criar um projeto real:

```bash
bun add -d firebase-tools
bunx firebase emulators:start --only auth,database --project demo-arena
```

Em `public/firebase-config.js`, use:

```js
window.__ARENA_FIREBASE__ = {
  apiKey: "demo",
  authDomain: "demo-arena.firebaseapp.com",
  projectId: "demo-arena",
  databaseURL: "http://127.0.0.1:9000/?ns=demo-arena-default-rtdb",
  appId: "1:123:web:demo",
  emulator: true,
};
```

Com `emulator: true`, o app conecta o Auth em `127.0.0.1:9099` e o Database em
`127.0.0.1:9000`. Lembre-se de voltar para `emulator: false` antes de publicar.

## Como jogar

### Salas

1. **Criar sala** → escolha o jogo, o número máximo de jogadores e se é ranqueada.
2. Compartilhe o código de 6 letras (ou o convite copiado).
3. Cada pessoa entra pelo celular ou PC. O anfitrião inicia quando todos estiverem prontos.
4. Em partidas ranqueadas, o resultado atualiza o Elo de cada jogo.

### Ranking

- **Duelos (Velha e Batalha Naval):** Elo clássico, K = 32.
- **Jogos de festa (Termo, Forca, Adedonha, Sudoku, Caça-Palavras):** a colocação vira um
  score de 0 a 1 e o delta é calculado contra a média dos adversários (K = 40).
- Todos começam com **1000**. As faixas são Bronze, Prata, Ouro, Platina e Diamante.
- O leaderboard mostra o top 20 de cada jogo.

### Regras rápidas

- **Termo:** palavra de 5 letras, 6 tentativas, três rodadas. Acertar com menos tentativas e
  mais tempo vale mais.
- **Forca:** cada rodada tem uma palavra secreta por tema. Na sua vez, arrisque uma letra ou
  a palavra inteira. Seis erros e a rodada acaba.
- **Adedonha:** cinco categorias com a letra sorteada. Resposta válida e única vale 10;
  repetida vale 5; inválida ou vazia vale 0.
- **Batalha Naval:** posicione cinco navios e atire alternadamente. Afundou toda a frota,
  venceu.
- **Sudoku:** mesma grade para todos. Acerto +10, erro −5, completar +50. O
  cronômetro acompanha a dificuldade: **Fácil 4 min · Médio 6 min · Difícil
  7 min**. O primeiro a resolver leva a corrida.
- **Caça-Palavras:** a mesma grade para todos. Cada palavra encontrada vale 10 e fica
  marcada com a cor de quem achou.
- **Jogo da Velha:** três em linha. Simples e rápido, com revanche. No
  mata-mata, empate repete o duelo (a ordem inverte para trocar quem começa).
- **Dominó:** pedras encostadas nas pontas, compre do monte sem jogo, bata
  antes do adversário.
- **Sinuca (8-ball americano/WPA):** quebra com a branca atrás da linha de saída, mesa
  aberta até a primeira encaçapada definir lisas ou listradas. Encaçapou bola do grupo,
  continua na mesa. Falta (branca na caçapa, bola errada primeiro, nenhuma bola na
  tabela) dá bola na mão para o adversário — atrás da linha nas faltas de quebra.
  A 8 só entra por último — cair antes, vitória do adversário. Na quebra, a 8 volta
  ao spot. Com 3+ jogadores vira mata-mata: o vencedor fica na mesa.

## Moderação

O anfitrião e os moderadores podem:

- **Expulsar** um jogador (o código deixa de valer para ele).
- **Silenciar** no chat (o jogador continua na partida).
- **Promover/remover moderador** (apenas o anfitrião).
- **Transferir o posto de anfitrião**.
- **Bloquear a sala** para novos entrantes.

A moderação é aplicada no cliente e gravada no banco. Para um ambiente público e
competitivo, reforce as regras do Realtime Database para que um cliente malicioso não
contorne as ações.

## Estrutura

```
src/
  app/                Página única, layout, tema e ícone
  components/arena/   Telas, salas, chat, perfil, diálogos e jogos
    games/            Componentes dos jogos online
    games/practice/   Modo prática de cada jogo
    games/shared/     Tabuleiros e peças reutilizáveis
  lib/arena/          Tipos, Firebase, salas, matchmaking, Elo, motores dos jogos
  lib/arena/sinuca.ts Motor de física da sinuca (deslizamento, spin, throw, tabelas)
  lib/arena/towers.ts Física do Tricky Towers (apoio, fluxo de peso, pivô, cascata)
  lib/arena/domino.ts Regras do dominó (distribuição, cadeia, trancamento)
  lib/arena/crossword.ts Gerador de cruzadas + banco de palavras e dicas
  lib/arena/wordlists/  Listas importadas do Termo (respostas + dicionário)
scripts/
  importar-palavras.mjs  Importador de palavras do Termo (.txt ou URL)
  test-towers.ts         Testes da física do Tricky Towers (bun scripts/test-towers.ts)
  test-crossword.ts      Testes do gerador de cruzadas (bun scripts/test-crossword.ts)
public/
  firebase-config.js  Configuração pública do Firebase
  .nojekyll           Necessário para o GitHub Pages servir _next/
database.rules.json   Regras do Realtime Database
firebase.json         Configuração do emulador
```

## Importar palavras do Termo

A base do Termo é dividida em duas listas, ambas em
`src/lib/arena/wordlists/`:

- **`termo-respostas.json`** — palavras que podem ser a **palavra secreta**.
  Só entram palavras comuns (vindas de listas de frequência), para o jogo
  continuar justo.
- **`termo-validos.json`** — palavras que valem como **tentativa** (o
  dicionário completo — pode ter palavra rara).

As ~750 palavras originais da lista curada continuam valendo para as duas
coisas (a união acontece em `src/lib/arena/words.ts`).

Para importar de qualquer fonte (arquivo ou URL), rode um dos comandos:

```bash
# palavras comuns (lista de frequência: "palavra" ou "palavra 12345" por linha)
node scripts/importar-palavras.mjs comuns     palavras.txt
node scripts/importar-palavras.mjs comuns-url https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/pt_br/pt_br_50k.txt

# dicionário completo (qualquer lista, uma palavra por linha, com ou sem acento)
node scripts/importar-palavras.mjs dicionario  dicionario.txt --top 3000
node scripts/importar-palavras.mjs dicionario-url https://www.ime.usp.br/~pf/dicios/br-utf8.txt
```

O script normaliza tudo (minúsculas, sem acento, só A-Z, 5 letras), acumula
com o que já existe (sem duplicar) e atualiza os JSONs. Fontes públicas úteis:

- Dicionário português (IME-USP): <https://www.ime.usp.br/~pf/dicios/>
- Frequência (OpenSubtitles): <https://github.com/hermitdave/FrequencyWords>

## Limitações e segurança

- **GitHub Pages é estático.** O Firebase é o backend de tempo real. Não existe servidor
  Node.js no deploy final.
- **Informações ocultas ficam no banco.** A palavra da Forca, a palavra do Termo e os navios
  da Batalha Naval são gravados no Realtime Database para que os clientes sincronizem. Uma
  pessoa técnica pode inspecionar o banco e trapacear. Para competitivo sério, mova a
  lógica para Cloud Functions ou um backend com sessão.
- **Regras abertas.** O projeto usa regras públicas para funcionar sem configurar contas de
  usuário. Para um site público, restrinja escritas e valide os dados.
- **Sem contas.** O login é anônimo e o perfil fica no localStorage. Limpar os dados do
  navegador cria um novo jogador.
- **Matchmaking por fila.** A fila ranqueada monta a partida quando há jogadores
  suficientes. Se ninguém estiver online, chame a galera ou crie uma sala ranqueada.
- **Limite do plano gratuito.** O Realtime Database gratuito tem cotas de conexões e
  bandwidth. Para eventos grandes, monitore o uso no console do Firebase.

## FAQ

**Preciso pagar algo?**
Não para começar. GitHub Pages e o plano Spark do Firebase são gratuitos. Se a sala crescer
muito, o Firebase pode cobrar por uso acima da cota.

**Funciona só no celular?**
Funciona no celular e no PC. O layout é mobile-first, os jogos de palavra/número têm
teclado na tela e a Batalha Naval posiciona os navios com dois toques (mirar e fixar).
No PC, os atalhos de teclado aparecem em cada jogo.

**Dá para mudar as cores/nome?**
Sim. O tema fica em `src/app/globals.css` e os textos em `src/components/arena/HomeScreen.tsx`.
O nome "arena" aparece em alguns componentes.

**Como adiciono um jogo novo?**
Crie um componente em `src/components/arena/games/`, adicione o estado do jogo em
`src/lib/arena/types.ts`, a fábrica em `src/lib/arena/matchFactory.ts` e o caso no
`RoomScreen`. O restante (sala, chat, ranking, espectador) é reaproveitado. Os jogos
Dominó e Cruzadas são bons exemplos completos (motor em `lib/arena/`, componente
online em `games/`, prática em `games/practice/` e registro em `games.ts`,
`GameIcon.tsx`, `GameConfigFields.tsx` e `online.ts`).

**Por que o site mostra "modo prática"?**
O Firebase ainda não foi configurado. Preencha `public/firebase-config.js` seguindo o
passo a passo acima.

## Bancos de palavras (Termo, Forca, Caça-palavras e Cruzadas)

Tudo fica em `src/lib/arena/wordlists/` — para ampliar, só acrescente linhas e valide:

| Arquivo | Usado por | Formato |
| --- | --- | --- |
| `termo-respostas.json` (+ `TERMO_WORDS` em `words.ts`) | Termo — palavra secreta | `["abrir", ...]` 5 letras minúsculas sem acento |
| `termo-validos.json` | Termo — tentativas aceitas | idem (dicionário pt-BR verificado, sem nomes/inglês) |
| `temas.json` | Forca **e** Caça-palavras | `{"Tema": ["PALAVRA", ...]}` maiúsculas sem acento; Caça usa só 4–10 letras |
| `cruzadas.json` | Cruzadas | `["PALAVRA\|Dica", ...]` 3–12 letras |

Depois de editar: `node scripts/validar-bancos.mjs` (acusa acento, duplicata, tamanho errado, dica que entrega a resposta).
Atenção: `scripts/importar-palavras.mjs` importa listas brutas (com nomes próprios e inglês) — prefira editar os JSONs já curados.
