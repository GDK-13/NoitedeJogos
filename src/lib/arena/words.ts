/* Palavras e temas em português (sem acentos) usados nos jogos. */

/* Termo — duas bases de palavras:
 *
 *  - TERMO_WORDS (abaixo): a base curada original (~750 palavras comuns).
 *  - wordlists/termo-respostas.json: respostas extras importadas de listas
 *    de frequência (palavras COMUNS — só podem ser a palavra secreta
 *    palavras que as pessoas conhecem).
 *  - wordlists/termo-validos.json: dicionário completo de tentativas
 *    válidas (palavras raras contam como tentativa).
 *
 *  Para importar mais palavras (de um .txt ou de uma URL), rode:
 *
 *      node scripts/importar-palavras.mjs comuns     arquivo-ou-url
 *      node scripts/importar-palavras.mjs dicionario arquivo-ou-url
 *
 *  Detalhes e exemplos no cabeçalho de scripts/importar-palavras.mjs. */

import TERMO_EXTRA_ANSWERS from "./wordlists/termo-respostas.json";
import TERMO_EXTRA_VALID from "./wordlists/termo-validos.json";
import TEMAS_JSON from "./wordlists/temas.json";

export const TERMO_WORDS = [
  "abalo", "abril", "abrir", "acaso", "aceno", "achar", "acido", "acima", "adiar",
  "adubo", "afeto", "agora", "aguas", "agudo", "ainda", "ajuda", "alado", "almas",
  "altar", "aluno", "amiga", "amigo", "amora", "anexo", "animo", "antes", "anual",
  "apito", "arame", "arena", "arido", "armas", "aroma", "asilo", "assar", "assim",
  "atado", "atear", "ativo", "atrio", "atriz", "audaz", "aulas", "autor", "avaro",
  "aviao", "bacia", "bagre", "baile", "balao", "balde", "balsa", "bambu", "banal",
  "banca", "banco", "banda", "banho", "barao", "barco", "barra", "batom", "beber",
  "beijo", "beira", "bicho", "bispo", "bloco", "blusa", "boate", "bocal", "boiar",
  "bolsa", "bomba", "bonde", "borda", "botar", "botas", "braco", "brado", "brasa",
  "bravo", "brejo", "briga", "brisa", "broto", "bruma", "bucho", "bumba", "burro",
  "busao", "busto", "cabos", "cabra", "cacao", "caixa", "calar", "calda", "calma",
  "calor", "calvo", "campo", "canal", "canil", "canoa", "canto", "capaz", "capim",
  "capuz", "carga", "carne", "carpa", "carro", "carta", "casal", "casca", "caspa",
  "casta", "catar", "cauda", "caule", "causa", "cedro", "censo", "cerca",
  "certo", "cesto", "cetro", "chaga", "chale", "chama", "chapa", "chave", "chefe",
  "choco", "ciano", "cinco", "cinto", "cinza", "circo", "clero", "clube", "cocho",
  "cofre", "coisa", "colar", "comum", "conta", "conto", "coque", "coral", "corda",
  "corja", "corno", "coroa", "corpo", "corte", "costa", "couro", "cravo", "creme",
  "criar", "crime", "crise", "culto", "cunha", "cupim", "curar", "curva", "custo",
  "dados", "damas", "danca", "dardo", "dedos", "dengo", "dente", "derby", "desde",
  "dieta", "doado", "dobra", "doces", "doido", "domar", "donde", "donos", "dores",
  "dorso", "droga", "duelo", "dunas", "duque", "duzia", "elite", "envio", "epoca",
  "erros", "etapa", "etica", "exame", "exato", "exito", "exodo", "extra", "facao",
  "facil", "falar", "falta", "farda", "farpa", "fatia", "fator", "fauna", "favor",
  "fecho", "feira", "feixe", "feliz", "fenda", "fenix", "feras", "ferir", "ferro",
  "festa", "feudo", "fiapo", "fibra", "ficha", "filha", "filho", "filme", "final",
  "firme", "fisga", "flora", "fogao", "fogos", "foice", "folga", "folha", "folia",
  "fones", "fonte", "forca", "forma", "forno", "forte", "fossa", "fosso", "fotos",
  "frase", "frear", "freio", "frete", "frios", "friso", "frita", "fruta", "fruto",
  "fugir", "funil", "furia", "furna", "furos", "futil", "gaita", "galao", "galho",
  "galos", "ganso", "garfo", "garoa", "garra", "gasto", "gatos", "gemas", "gemeo",
  "gemer", "genio", "genro", "geral", "germe", "gesso", "gesto", "girar", "globo",
  "golpe", "gordo", "gorro", "gosto", "gotas", "grama", "grana", "graus", "greve",
  "grilo", "grito", "grupo", "gueto", "guias", "harpa", "haste", "heroi", "horta",
  "hotel", "hurto", "ideia", "idoso", "igual", "ileso", "ilhas", "impor", "imune",
  "indio", "jacto", "jarra", "jaula", "jeito", "jesus", "jogos", "jovem", "julho",
  "junto", "jurar", "juros", "justo", "lagoa", "lamas", "lance", "lapis", "lapso",
  "laudo", "lavar", "lazer", "lebre", "legal", "leite", "lemes", "lenco", "lenda",
  "lente", "lento", "leoes", "lesma", "letra", "levar", "libra", "limao", "livre",
  "livro", "lobos", "lojas", "lombo", "lorde", "louco", "louro", "lucro", "lugar",
  "lunar", "lutar", "lutas", "macio", "madre", "magia", "magos", "magro", "maior",
  "maios", "malha", "malte", "mamae", "mamao", "mambo", "manos", "mansa", "manso",
  "manta", "mapas", "marca", "mares", "massa", "mecha", "medos", "menor", "menta",
  "mesas", "metal", "metas", "metro", "midia", "milho", "minas", "minha", "miojo",
  "mirar", "misto", "moeda", "moita", "molho", "monge", "monte", "morde", "morro",
  "mosca", "motim", "mover", "mudar", "mudos", "mugir", "mulas", "mundo", "museu",
  "musgo", "nabos", "nacao", "nadar", "nafta", "naval", "navio", "negar", "negro",
  "netas", "netos", "neves", "ninho", "nivel", "nobre", "noite", "noivo", "nomes",
  "norma", "novos", "nulos", "nunca", "nuvem", "oasis", "obeso", "odiar", "oeste",
  "olhar", "olhos", "oliva", "ombro", "ondas", "ontem", "ordem", "orgao", "orlas",
  "oscar", "ossos", "outro", "ovulo", "padre", "pagar", "paiol", "palco", "papel",
  "parar", "pasmo", "pasta", "patos", "paulo", "pausa", "pavio", "pavor", "pedra",
  "peito", "peixe", "peles", "penal", "penas", "perna", "perto", "pesca", "pesos",
  "peste", "piada", "piano", "picar", "pilar", "pilha", "pingo", "pinha", "pinho",
  "pinta", "pires", "pista", "pizza", "placa", "plano", "plena", "pleno", "poder",
  "podre", "poema", "poeta", "polar", "polen", "polvo", "pomar", "pomba", "pombo",
  "pompa", "ponta", "ponte", "porco", "porto", "poste", "potro", "pouco", "povos",
  "praca", "prado", "praga", "prato", "praxe", "prece", "preco", "prego", "presa",
  "preto", "primo", "priva", "prova", "pudim", "pular", "pulga", "pulso", "punho",
  "punta", "puros", "quase", "queda", "quero", "raios", "ramos", "rampa", "rapaz",
  "rasgo", "ratos", "reais", "redor", "regra", "renda", "resto", "retas", "rezes",
  "ricas", "ricos", "risco", "risos", "ritmo", "rival", "rocha", "rolar", "ronda",
  "rosas", "rosca", "rosto", "rotas", "roxos", "rubro", "rugas", "ruido", "ruivo",
  "rumor", "rural", "russo", "sabao", "saber", "sabia", "sabio", "sabor", "sacar",
  "sagaz", "saida", "salas", "salmo", "salsa", "salto", "salva", "santa", "santo",
  "saude", "sauna", "seara", "secao", "secar", "sedan", "selva", "senao", "sendo",
  "senso", "serie", "serra", "setor", "sexto", "sinal", "sinos", "sinto",
  "sitio", "sogro", "sojas", "solar", "solto", "sonho", "sopas", "sorte", "suave",
  "subir", "sucos", "sudar", "suino", "sulco", "sumir", "super", "supor", "surdo",
  "surto", "susto", "sutil", "tabua", "talco", "tampa", "tango", "tapar", "tarde",
  "tarja", "tatus", "tecer", "tecla", "tedio", "teima", "tenaz", "tenho", "tenis",
  "tenso", "terca", "terco", "termo", "terno", "terra", "teste", "tetos", "tibio",
  "tigre", "timao", "tinta", "tipos", "tocar", "tonel", "toque", "torpe", "tosco",
  "tosse", "tosta", "total", "touca", "touro", "traca", "traco", "trair", "traje",
  "trapo", "trato", "trava", "treze", "tribo", "trigo", "tripa", "troca", "troco",
  "trono", "tropa", "turma", "turno", "uivar", "unhas", "uniao", "unico", "untar",
  "urubu", "usina", "usual", "utero", "vacas", "vagao", "vagas", "valer", "vales",
  "valor", "valsa", "vapor", "varal", "vasos", "vasto", "vazar", "vazio", "veado",
  "veias", "velas", "velho", "venda", "vento", "verao", "verba", "verbo", "verde",
  "verme", "vespa", "vicio", "video", "vidro", "vigia", "vilao", "vilas", "vinho",
  "viola", "viral", "visao", "vital", "voraz", "votar", "votos", "vozes", "vulto",
  "xeque", "xingo", "zebra", "zelar", "zerar", "zumbi",
];

/* Forca e Caça-palavras compartilham a mesma fonte de temas:
 *   wordlists/temas.json  →  { "Tema": ["PALAVRA", ...] }  (maiúsculas, sem acento)
 * Para ampliar, basta acrescentar palavras no JSON e rodar
 *   node scripts/validar-bancos.mjs
 * (o Caça usa só palavras de 4 a 10 letras; a Forca usa todas). */
const TEMAS = TEMAS_JSON as Record<string, string[]>;

export const FORCA_THEMES: { name: string; words: string[] }[] = Object.entries(TEMAS).map(
  ([name, words]) => ({ name, words }),
);

export const FORCA_WORDS = (() => {
  const seen = new Set<string>();
  const out: { word: string; category: string }[] = [];
  for (const theme of FORCA_THEMES) {
    for (const word of theme.words) {
      if (seen.has(word)) continue;
      seen.add(word);
      out.push({ word, category: theme.name });
    }
  }
  return out;
})();

export const ADEDONHA_CATEGORIES = [
  "Nome",
  "Animal",
  "Fruta",
  "País",
  "Cidade",
  "Objeto",
  "Cor",
  "Profissão",
  "Comida",
  "Time",
  "Marca",
  "Filme",
];

export const ADEDONHA_LETTERS = [
  "A", "B", "C", "D", "E", "F", "G", "H", "L", "M", "N", "O", "P", "R", "S", "T", "V",
];

/** Caça-palavras (grade 10×10): palavras de 4 a 10 letras de cada tema. */
export const CACA_THEMES: { name: string; words: string[] }[] = FORCA_THEMES.map((theme) => ({
  name: theme.name,
  words: theme.words.filter((word) => word.length >= 4 && word.length <= 10),
})).filter((theme) => theme.words.length >= 12);

export const CACA_WORD_BANK = CACA_THEMES.flatMap((theme) =>
  theme.words.map((word) => ({ word, theme: theme.name })),
);

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

export function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function shuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Palavras que podem ser a palavra secreta: base curada + comuns importadas. */
export const TERMO_ANSWERS: string[] = Array.from(
  new Set([...TERMO_WORDS, ...(TERMO_EXTRA_ANSWERS as string[])]),
);

/** Todas as tentativas aceitas: respostas + dicionário importado. */
const TERMO_VALID_SET: Set<string> = new Set([
  ...TERMO_ANSWERS,
  ...(TERMO_EXTRA_VALID as string[]),
]);

/** A tentativa do Termo precisa ser uma palavra de 5 letras que existe. */
export function isValidTermoGuess(guess: string): boolean {
  return TERMO_VALID_SET.has(normalize(guess));
}

/** Sorteia a palavra secreta do Termo (só palavras comuns — o dicionário
 *  completo de tentativas fica no isValidTermoGuess). */
export function randomTermoWord(): string {
  return pickRandom(TERMO_ANSWERS);
}

/** Sorteia uma palavra da forca que ainda não foi usada nesta partida. */
export function randomForcaWordExcluding(used: string[]): { word: string; category: string } {
  const usedSet = new Set(used);
  const available = FORCA_WORDS.filter((entry) => !usedSet.has(entry.word));
  return pickRandom(available.length ? available : FORCA_WORDS);
}

export function randomForcaWord(): { word: string; category: string } {
  return pickRandom(FORCA_WORDS);
}

export function randomAdedonhaLetter(): string {
  return pickRandom(ADEDONHA_LETTERS);
}

export function randomAdedonhaCategories(count = 5): string[] {
  return shuffle(ADEDONHA_CATEGORIES).slice(0, count);
}

export function randomCacaTheme(): { name: string; words: string[] } {
  return pickRandom(CACA_THEMES);
}
