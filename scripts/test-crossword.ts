import {
  generateCrossword,
  CROSSWORD_WORDS,
  CROSSWORD_COUNT,
  applyCrosswordInput,
  crosswordLetter,
  wordCells,
  crosswordWordFilled,
  type PlacedWord,
} from "../src/lib/arena/crossword";

let failures = 0;
function check(name: string, condition: boolean, extra = "") {
  if (condition) console.log(`✓ ${name}`);
  else {
    failures++;
    console.log(`✗ ${name} ${extra}`);
  }
}

console.log(`banco: ${CROSSWORD_WORDS.length} palavras`);

for (const difficulty of ["facil", "medio", "dificil"] as const) {
  for (let trial = 0; trial < 30; trial++) {
    const { grid, words } = generateCrossword(difficulty, undefined, trial * 77 + 1);
    const cols = grid[0]?.length ?? 0;
    check(
      `${difficulty}: grade não vazia`,
      grid.length > 0 && cols > 0 && words.length >= 3,
      `${words.length} palavras, grade ${grid.length}x${cols}`,
    );
    check(
      `${difficulty}: palavras dentro da grade`,
      words.every(
        (w) =>
          w.r >= 0 &&
          w.r < grid.length &&
          w.c >= 0 &&
          w.c < cols &&
          (w.dir === "H" ? w.c + w.word.length <= cols : w.r + w.word.length <= grid.length),
      ),
    );
    // casas das palavras devem ser jogáveis ("." ou letra)
    const playable = new Set<number>();
    for (const word of words) {
      for (const index of wordCells(word, cols)) {
        const cell = grid[Math.floor(index / cols)][index % cols];
        check(`${difficulty}: casa jogável`, cell === "." || /^[A-Z]$/.test(cell), `cell=${cell}`);
        playable.add(index);
      }
    }
    // casas jogáveis fora das palavras não existem (grade só tem "." nas palavras)
    let extraPlayable = 0;
    for (let r = 0; r < grid.length; r++) {
      for (let c = 0; c < cols; c++) {
        if (grid[r][c] === "." && !playable.has(r * cols + c)) extraPlayable++;
      }
    }
    check(`${difficulty}: sem casas órfãs`, extraPlayable === 0, `${extraPlayable} órfãs`);
    if (words.length > 0) {
      // simula preenchimento correto
      const player = [...grid.map((row) => [...row].map(() => "."))];
      for (const word of words) {
        for (const index of wordCells(word, cols)) {
          player[Math.floor(index / cols)][index % cols] = "A";
        }
      }
      const flat = player.flat();
      const sample = words[0];
      for (let i = 0; i < sample.word.length; i++) {
        flat[wordCells(sample, cols)[i]] = sample.word[i];
      }
      const filled = crosswordWordFilled(flat, wordCells(sample, cols));
      check(
        `${difficulty}: validação devolve a palavra`,
        filled === sample.word,
        `${filled} != ${sample.word}`,
      );
    }
  }
}

/* ------------------------------ banco de dicas ------------------------------ */
const normText = (t: string) =>
  t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z]/g, "");
check(
  "nenhuma dica contém a própria resposta",
  CROSSWORD_WORDS.every((e) => !normText(e.clue).includes(e.word)),
  CROSSWORD_WORDS.filter((e) => normText(e.clue).includes(e.word)).map((e) => e.word).join(","),
);
check("nenhuma dica repetida no banco", new Set(CROSSWORD_WORDS.map((e) => e.clue)).size === CROSSWORD_WORDS.length);

/* ------------------- propriedades de uma cruzada válida ------------------- */
{
  let ghost = 0;
  let overlap = 0;
  let engolida = 0;
  let disconnected = 0;
  let conflict = 0;
  let short = 0;
  const TRIALS = 400;
  for (const difficulty of ["facil", "medio", "dificil"] as const) {
    for (let t = 0; t < TRIALS; t++) {
      const { grid, words } = generateCrossword(difficulty, undefined, t * 7919 + 13);
      const R = grid.length;
      const C = grid[0].length;
      if (words.length < CROSSWORD_COUNT[difficulty]) short++;
      const letter = new Map<number, string>();
      const owners = new Map<number, PlacedWord[]>();
      for (const w of words) {
        wordCells(w, C).forEach((idx, i) => {
          if (letter.has(idx) && letter.get(idx) !== w.word[i]) conflict++;
          letter.set(idx, w.word[i]);
          owners.set(idx, [...(owners.get(idx) ?? []), w]);
        });
      }
      // duas palavras na mesma direção nunca dividem casa
      for (const ws of owners.values()) {
        if (ws.filter((w) => w.dir === "H").length > 1 || ws.filter((w) => w.dir === "V").length > 1) overlap++;
      }
      // nenhuma palavra contém outra da mesma cruzada
      if (words.some((a) => words.some((b) => a !== b && a.word.includes(b.word)))) engolida++;
      // toda sequência de 2+ letras (H ou V) tem de ser uma palavra de verdade
      const has = (r: number, c: number) => r >= 0 && r < R && c >= 0 && c < C && letter.has(r * C + c);
      let hasGhost = false;
      for (let r = 0; r < R; r++) {
        for (let c = 0; c < C; c++) {
          if (has(r, c) && !has(r, c - 1)) {
            let e = c;
            while (has(r, e + 1)) e++;
            if (e - c + 1 >= 2 && !words.some((w) => w.dir === "H" && w.r === r && w.c === c && w.word.length === e - c + 1)) hasGhost = true;
          }
          if (has(r, c) && !has(r - 1, c)) {
            let e = r;
            while (has(e + 1, c)) e++;
            if (e - r + 1 >= 2 && !words.some((w) => w.dir === "V" && w.r === r && w.c === c && w.word.length === e - r + 1)) hasGhost = true;
          }
        }
      }
      if (hasGhost) ghost++;
      // todas as palavras ligadas entre si
      const seen = new Set([0]);
      const stack = [0];
      while (stack.length) {
        const i = stack.pop()!;
        for (let j = 0; j < words.length; j++) {
          if (!seen.has(j) && wordCells(words[i], C).some((x) => wordCells(words[j], C).includes(x))) {
            seen.add(j);
            stack.push(j);
          }
        }
      }
      if (seen.size !== words.length) disconnected++;
    }
  }
  const n = TRIALS * 3;
  check(`${n} cruzadas: sem palavras fantasmas`, ghost === 0, `${ghost}`);
  check(`${n} cruzadas: sem palavras sobrepostas na mesma direção`, overlap === 0, `${overlap}`);
  check(`${n} cruzadas: nenhuma palavra engole outra (SEMENTE/SEMENTES)`, engolida === 0, `${engolida}`);
  check(`${n} cruzadas: letras consistentes nos cruzamentos`, conflict === 0, `${conflict}`);
  check(`${n} cruzadas: todas as palavras conectadas`, disconnected === 0, `${disconnected}`);
  check(`${n} cruzadas: sempre chega à quantidade de palavras`, short === 0, `${short}`);
}

/* --------------------------- regra de digitação --------------------------- */
{
  const { grid, words } = generateCrossword("facil", undefined, 4242);
  const cols = grid[0].length;
  const empty: string[] = grid.join("").split("").map((ch) => (ch === "#" ? "#" : "."));
  let state = { grid: empty, solved: [] as number[], score: 0 };

  check("acento vira letra simples (á → A, ç → C)", crosswordLetter("á") === "A" && crosswordLetter("ç") === "C" && crosswordLetter("Ã") === "A");
  check("símbolos e números são recusados", crosswordLetter("1") === null && crosswordLetter("-") === null && crosswordLetter("AB") === null);

  const first = words[0];
  const cells = wordCells(first, cols);
  // digita a palavra certa letra por letra
  let last = applyCrosswordInput(state, words, cols, cells[0], first.word[0]);
  state = last;
  for (let i = 1; i < cells.length; i++) {
    last = applyCrosswordInput(state, words, cols, cells[i], first.word[i]);
    state = last;
  }
  check("palavra certa é resolvida (+10 no mínimo)", state.solved.includes(0) && state.score >= 10, JSON.stringify({ s: state.solved, sc: state.score }));

  // casas de palavra resolvida não mudam
  const locked = applyCrosswordInput(state, words, cols, cells[0], first.word[0] === "A" ? "B" : "A");
  check("casa de palavra resolvida é imutável", !locked.changed && locked.grid[cells[0]] === first.word[0]);

  // a mesma palavra digitada com acento minúsculo também vale
  const accented = (() => {
    let st = { grid: empty, solved: [] as number[], score: 0 };
    const w = words[words.length - 1];
    const wc = wordCells(w, cols);
    w.word.split("").forEach((ch, i) => {
      st = applyCrosswordInput(st, words, cols, wc[i], ch.toLowerCase());
    });
    return st.solved.includes(words.length - 1);
  })();
  check("letras minúsculas também resolvem a palavra", accented);

  // palavra completa e errada: −2 e as casas voltam para piscar
  const second = words[1];
  const c2 = wordCells(second, cols);
  let wrongState = { grid: empty, solved: [] as number[], score: 20 };
  const wrongLetters = second.word.split("").map((ch) => (ch === "Z" ? "Y" : "Z"));
  let wrongResult = applyCrosswordInput(wrongState, words, cols, c2[0], wrongLetters[0]);
  wrongState = wrongResult;
  for (let i = 1; i < c2.length; i++) {
    wrongResult = applyCrosswordInput(wrongState, words, cols, c2[i], wrongLetters[i]);
    wrongState = wrongResult;
  }
  check("palavra completa e errada tira 2 pontos", wrongState.score === 18 && !wrongState.solved.includes(1), `${wrongState.score}`);
  check("palavra errada devolve as casas para piscar", wrongResult.wrongCells.length === c2.length, `${wrongResult.wrongCells.length}`);

  // pontuação nunca fica negativa
  const zero = applyCrosswordInput({ grid: wrongState.grid.map((x, i) => (i === c2[c2.length - 1] ? "." : x)), solved: [], score: 0 }, words, cols, c2[c2.length - 1], wrongLetters[wrongLetters.length - 1]);
  check("pontuação nunca fica negativa", zero.score === 0);

  // apagar não penaliza, casa preta é ignorada, letra inválida é ignorada
  const erased = applyCrosswordInput(wrongState, words, cols, c2[0], null);
  check("apagar uma casa não penaliza", erased.changed && erased.score === wrongState.score && erased.grid[c2[0]] === ".");
  const black = empty.findIndex((x) => x === "#");
  if (black >= 0) check("casa preta não recebe letra", !applyCrosswordInput(state, words, cols, black, "A").changed);
  check("letra inválida não altera nada", !applyCrosswordInput(state, words, cols, cells[0] + 0, "7").changed);

  // resolver tudo marca allSolved
  let full = { grid: empty, solved: [] as number[], score: 0 };
  let done = false;
  for (const w of words) {
    const wc = wordCells(w, cols);
    w.word.split("").forEach((ch, i) => {
      const r = applyCrosswordInput(full, words, cols, wc[i], ch);
      full = r;
      done = r.allSolved;
    });
  }
  check("preencher tudo corretamente resolve todas as palavras", done && full.solved.length === words.length, `${full.solved.length}/${words.length}`);
}

console.log(failures ? `\n${failures} FALHA(S)` : "\nTODOS OS TESTES PASSARAM");
process.exit(failures ? 1 : 0);
