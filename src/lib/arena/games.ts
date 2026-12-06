import type { GameKey, GameMeta } from "./types";

export const GAMES: GameMeta[] = [
  {
    key: "velha",
    name: "Jogo da Velha",
    shortName: "Velha",
    tagline: "O clássico de estratégia — 1x1 ou mata-mata",
    description:
      "Alinhe três símbolos antes do adversário. Com 3+ jogadores vira mata-mata: quem perde está fora, quem ganha encara o próximo.",
    color: "#bef264",
    minPlayers: 2,
    maxPlayers: 12,
    ranked: true,
    practice: true,
    modes: ["Mesas de até 4", "Ranqueada", "Espectador", "Prática"],
  },
  {
    key: "termo",
    name: "Termo",
    shortName: "Termo",
    tagline: "Adivinhe a palavra em 6 tentativas",
    description:
      "Todos jogam a mesma palavra ao mesmo tempo. Quem resolve com menos tentativas e mais rapidez pontua mais.",
    color: "#fbbf24",
    minPlayers: 2,
    maxPlayers: 12,
    ranked: true,
    practice: true,
    modes: ["2 a 12 jogadores", "Ranqueada", "Prática"],
  },
  {
    key: "forca",
    name: "Forca",
    shortName: "Forca",
    tagline: "Letra por letra, sem errar demais",
    description:
      "Cada rodada tem uma palavra secreta por tema. Na sua vez, arrisque uma letra ou a palavra inteira.",
    color: "#f87171",
    minPlayers: 2,
    maxPlayers: 12,
    ranked: true,
    practice: true,
    modes: ["2 a 12 jogadores", "Ranqueada", "Prática"],
  },
  {
    key: "adedonha",
    name: "Adedonha",
    shortName: "Adedonha",
    tagline: "Categorias, letra e muita rapidez",
    description:
      "Preencha nome, animal, fruta e outras categorias com a letra sorteada. Resposta repetida vale menos pontos.",
    color: "#34d399",
    minPlayers: 2,
    maxPlayers: 12,
    ranked: true,
    practice: true,
    modes: ["2 a 12 jogadores", "Ranqueada", "Prática"],
  },
  {
    key: "batalha",
    name: "Batalha Naval",
    shortName: "Batalha",
    tagline: "Posicione a frota e afunde o rival",
    description:
      "Duelo de posicionamento e leitura. Com 3+ jogadores vira mata-mata: afunde a frota do rival e siga na disputa até o título.",
    color: "#2dd4bf",
    minPlayers: 2,
    maxPlayers: 12,
    ranked: true,
    practice: true,
    modes: ["Mesas de até 4", "Ranqueada", "Espectador", "Prática"],
  },
  {
    key: "sudoku",
    name: "Sudoku",
    shortName: "Sudoku",
    tagline: "A mesma grade, quem resolve primeiro",
    description:
      "Corrida de lógica com o mesmo desafio para todos. Cada acerto pontua, cada erro desconta, o tempo corre.",
    color: "#c084fc",
    minPlayers: 2,
    maxPlayers: 12,
    ranked: true,
    practice: true,
    modes: ["2 a 12 jogadores", "Ranqueada", "Prática"],
  },
  {
    key: "cacapalavras",
    name: "Caça-Palavras",
    shortName: "Caça-Palavras",
    tagline: "Encontre as palavras escondidas",
    description:
      "A mesma grade para todos. Arraste para marcar as palavras escondidas e seja o primeiro a encontrá-las.",
    color: "#fb923c",
    minPlayers: 2,
    maxPlayers: 12,
    ranked: true,
    practice: true,
    modes: ["2 a 12 jogadores", "Ranqueada", "Prática"],
  },
  {
    key: "sinuca",
    name: "Sinuca",
    shortName: "Sinuca",
    tagline: "8-ball americano com física de verdade",
    description:
      "Pool 8-ball: lisas contra listradas, a 8 por último. Regras americanas (WPA): mesa aberta após a quebra, bola na mão nas faltas. Com 3+ jogadores vira mata-mata.",
    color: "#38bdf8",
    minPlayers: 2,
    maxPlayers: 12,
    ranked: true,
    practice: true,
    modes: ["Mesas de até 4", "Ranqueada", "Espectador", "Prática"],
  },
  {
    key: "towers",
    name: "Tricky Towers",
    shortName: "Torres",
    tagline: "Empilhe blocos sem derrubar a torre",
    description:
      "Peças caem e a física manda: se o centro de massa sair da base, a torre desaba. Corrida até a linha de chegada, survival com 3 vidas ou maratona da torre mais alta — todo mundo junto, mata-mata ou battle royale.",
    color: "#e879f9",
    minPlayers: 2,
    maxPlayers: 12,
    ranked: true,
    practice: true,
    modes: [
      "Corrida, Survival ou Maratona",
      "2 a 12 juntos, mata-mata ou battle royale",
      "Ranqueada",
      "Espectador",
      "Prática",
    ],
  },
  {
    key: "domino",
    name: "Dominó",
    shortName: "Dominó",
    tagline: "Dominó de arrastar — encoste as pedras e bata antes",
    description:
      "Dominó de arrastar (dupla-seis): quem tem a maior carroça abre o jogo, compre do monte quando não tiver pedra que case e bata primeiro. Jogo trancado, vence a mão mais leve. Até 4 jogadores dividem a mesma mesa; com mais gente a sala se divide em mesas de 4.",
    color: "#fb7185",
    minPlayers: 2,
    maxPlayers: 12,
    ranked: true,
    practice: true,
    modes: ["Mesas de até 4", "Ranqueada", "Espectador", "Prática"],
  },
  {
    key: "cruzadas",
    name: "Cruzadas",
    shortName: "Cruzadas",
    tagline: "Palavras cruzadas de verdade, contra o relógio",
    description:
      "A mesma cruzada para todos: preencha as palavras pelas dicas antes do tempo acabar. Palavra certa vale pontos, palavra completa errada desconta. Fácil, Médio ou Difícil — clássico ou battle royale.",
    color: "#facc15",
    minPlayers: 2,
    maxPlayers: 12,
    ranked: true,
    practice: true,
    modes: ["2 a 12 jogadores", "Dificuldade", "Ranqueada", "Prática"],
  },
];

export const GAME_MAP = Object.fromEntries(
  GAMES.map((game) => [game.key, game]),
) as Record<GameKey, GameMeta>;

export const RANKED_GAMES = GAMES.filter((game) => game.ranked);

export const DEFAULT_ROUNDS: Record<GameKey, number> = {
  velha: 1,
  termo: 3,
  forca: 3,
  adedonha: 3,
  batalha: 1,
  sudoku: 1,
  cacapalavras: 1,
  sinuca: 1,
  towers: 1,
  domino: 1,
  cruzadas: 1,
};

export const PLAYER_RANGE: Record<GameKey, [number, number]> = {
  velha: [2, 12],
  termo: [2, 12],
  forca: [2, 12],
  adedonha: [2, 12],
  batalha: [2, 12],
  sudoku: [2, 12],
  cacapalavras: [2, 12],
  sinuca: [2, 12],
  towers: [2, 12],
  domino: [2, 12],
  cruzadas: [2, 12],
};

/** A fila ranqueada forma partidas com este tamanho (jogos de duelo são
 *  sempre 1x1 para o Elo funcionar; o Dominó junta até 4 na mesma mesa; os
 *  demais aceitam a faixa toda). */
export const RANKED_SIZES: Record<GameKey, [number, number]> = {
  velha: [2, 2],
  termo: [2, 12],
  forca: [2, 12],
  adedonha: [2, 12],
  batalha: [2, 2],
  sudoku: [2, 12],
  cacapalavras: [2, 12],
  sinuca: [2, 2],
  towers: [2, 2],
  domino: [2, 4],
  cruzadas: [2, 12],
};

export function isValidGame(value: string): value is GameKey {
  return GAMES.some((game) => game.key === value);
}

/** Jogos de duelo: 3+ jogadores = mata-mata automático. */
export function isDuelGame(game: GameKey): boolean {
  return game === "velha" || game === "batalha" || game === "sinuca";
}

/** Jogos de mesa: a sala se divide em mesas de até 4 jogadores (Dominó). */
export function isTableGame(game: GameKey): boolean {
  return game === "domino";
}

export function rankLabel(rating: number): { tier: string; color: string } {
  if (rating >= 1500) return { tier: "Diamante", color: "#67e8f9" };
  if (rating >= 1300) return { tier: "Platina", color: "#c084fc" };
  if (rating >= 1100) return { tier: "Ouro", color: "#fbbf24" };
  if (rating >= 900) return { tier: "Prata", color: "#cbd5e1" };
  return { tier: "Bronze", color: "#fb923c" };
}
