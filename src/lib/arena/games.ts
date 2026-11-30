import type { GameKey, GameMeta } from "./types";

export const GAMES: GameMeta[] = [
  {
    key: "velha",
    name: "Jogo da Velha",
    shortName: "Velha",
    tagline: "O clássico 1x1 de estratégia",
    description:
      "Alinhe três símbolos antes o adversário. Partidas rápidas, revanche imediata e ranking Elo só para duelos.",
    color: "#bef264",
    minPlayers: 2,
    maxPlayers: 2,
    ranked: true,
    practice: true,
    modes: ["1x1 online", "Ranqueada", "Espectador", "Prática"],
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
      "Duelo 1x1 de posicionamento e leitura. Escolha onde esconder seus cinco navios e atire com precisão.",
    color: "#2dd4bf",
    minPlayers: 2,
    maxPlayers: 2,
    ranked: true,
    practice: true,
    modes: ["1x1 online", "Ranqueada", "Espectador", "Prática"],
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
    tagline: "8-ball com física de verdade",
    description:
      "Duelo 1x1 na mesa verde: puxe, acompanhe, dê efeito. Física realista com puxada, efeito e throw — a tacada obedece você, não o contrário.",
    color: "#38bdf8",
    minPlayers: 2,
    maxPlayers: 2,
    ranked: true,
    practice: true,
    modes: ["1x1 online", "Ranqueada", "Espectador", "Prática"],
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
};

export const PLAYER_RANGE: Record<GameKey, [number, number]> = {
  velha: [2, 2],
  termo: [2, 12],
  forca: [2, 12],
  adedonha: [2, 12],
  batalha: [2, 2],
  sudoku: [2, 12],
  cacapalavras: [2, 12],
  sinuca: [2, 2],
};

export function isValidGame(value: string): value is GameKey {
  return GAMES.some((game) => game.key === value);
}

export function rankLabel(rating: number): { tier: string; color: string } {
  if (rating >= 1500) return { tier: "Diamante", color: "#67e8f9" };
  if (rating >= 1300) return { tier: "Platina", color: "#c084fc" };
  if (rating >= 1100) return { tier: "Ouro", color: "#fbbf24" };
  if (rating >= 900) return { tier: "Prata", color: "#cbd5e1" };
  return { tier: "Bronze", color: "#fb923c" };
}
