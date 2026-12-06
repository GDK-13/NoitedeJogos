#!/usr/bin/env node
/* ==========================================================================
 * Importador de palavras do Termo — Noite de Jogos
 * ==========================================================================
 *
 * Importa listas de palavras de qualquer arquivo .txt (uma palavra por linha,
 * com ou sem acento, maiúscula ou minúscula — o script normaliza tudo) e
 * atualiza os bancos usados pelo jogo:
 *
 *   src/lib/arena/wordlists/termo-respostas.json  → palavras que podem SER
 *        a palavra secreta (só entram palavras COMUNS, vindas de listas de
 *        frequência, para o jogo continuar justo).
 *   src/lib/arena/wordlists/termo-validos.json    → palavras que VALEM como
 *        tentativa (dicionário completo — pode colocar palavras raras aqui).
 *
 * USO
 *
 *   1) Palavras que valem como tentativa (dicionário):
 *
 *        node scripts/importar-palavras.mjs dicionario meus-arquivos/br-utf8.txt
 *        bun  scripts/importar-palavras.mjs dicionario meus-arquivos/br-utf8.txt
 *
 *   2) Palavras comuns que também podem ser a palavra secreta (lista de
 *      frequência — formato "palavra" ou "palavra 12345" por linha):
 *
 *        node scripts/importar-palavras.mjs comuns minhas-listas/pt_br_50k.txt
 *
 *   3) Importar direto de uma URL (o conteúdo é tratado igual ao arquivo):
 *
 *        node scripts/importar-palavras.mjs dicionario-url https://www.ime.usp.br/~pf/dicios/br-utf8.txt
 *        node scripts/importar-palavras.mjs comuns-url https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/pt_br/pt_br_50k.txt
 *
 *   4) Limitar quantas palavras comuns viram respostas possíveis:
 *
 *        node scripts/importar-palavras.mjs comuns pt_br_50k.txt --top 3000
 *
 * Tudo é acumulativo: cada importação faz a união com o que já estava nos
 * JSONs (deduplicada), então dá para rodar várias vezes com fontes
 * diferentes. As ~750 palavras originais (lib/arena/words.ts) sempre
 * continuam valendo — a união acontece em words.ts.
 *
 * As fontes acima são públicas:
 *   - Dicionário português (IME-USP): https://www.ime.usp.br/~pf/dicios/
 *   - Frequência (OpenSubtitles): https://github.com/hermitdave/FrequencyWords
 * ========================================================================== */

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const DIR = join(ROOT, "src", "lib", "arena", "wordlists");
const VALID_PATH = join(DIR, "termo-validos.json");
const ANSWERS_PATH = join(DIR, "termo-respostas.json");

/** minúsculas, sem acento, só a-z — formato interno do jogo. */
function normalize(word) {
  return word
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z]/g, "");
}

function loadArray(path) {
  if (!existsSync(path)) return [];
  try {
    const value = JSON.parse(readFileSync(path, "utf8"));
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function saveArray(path, words) {
  const sorted = Array.from(new Set(words)).sort();
  writeFileSync(path, JSON.stringify(sorted, null, 0) + "\n", "utf8");
  return sorted.length;
}

async function readSource(urlish) {
  if (/^https?:\/\//i.test(urlish)) {
    const response = await fetch(urlish);
    if (!response.ok) throw new Error(`Falha ao baixar ${urlish}: ${response.status}`);
    return response.text();
  }
  return readFileSync(urlish, "utf8");
}

/** Linha "palavra" ou "palavra 12345" (lista de frequência). */
function parseWordLine(line) {
  const clean = line.trim();
  if (!clean) return null;
  const match = clean.match(/^([^\s]+)(?:\s+(\d+))?$/);
  if (!match) return null;
  return { word: match[1], count: match[2] ? Number(match[2]) : 0 };
}

async function main() {
  const args = process.argv.slice(2);
  if (!args.length || args[0] === "--ajuda" || args[0] === "-h") {
    console.log(`
Importador de palavras do Termo.

  node scripts/importar-palavras.mjs dicionario  <arquivo.txt|url>  palavra vale como tentativa
  node scripts/importar-palavras.mjs comuns     <arquivo.txt|url>  palavra comum vira resposta possível
  node scripts/importar-palavras.mjs comuns     <arquivo.txt|url> --top 3000

Exemplos de fontes públicas:
  dicionario-url https://www.ime.usp.br/~pf/dicios/br-utf8.txt
  comuns-url     https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/pt_br/pt_br_50k.txt
`);
    process.exit(0);
  }

  const mode = args[0];
  const source = args[1];
  const topFlagIndex = args.indexOf("--top");
  const top = topFlagIndex >= 0 ? Number(args[topFlagIndex + 1]) || 2500 : 2500;
  if (!source) {
    console.error("Informe o arquivo ou URL da lista.");
    process.exit(1);
  }

  const isCommon = mode === "comuns" || mode === "comuns-url";
  const isDict = mode === "dicionario" || mode === "dicionario-url";
  if (!isCommon && !isDict) {
    console.error(`Modo desconhecido: "${mode}". Use "dicionario" ou "comuns".`);
    process.exit(1);
  }

  const text = await readSource(source);

  // Linha -> {palavra normalizada de 5 letras, frequência}
  const entries = new Map();
  for (const line of text.split(/\r?\n/)) {
    const parsed = parseWordLine(line);
    if (!parsed) continue;
    const word = normalize(parsed.word);
    if (word.length !== 5) continue;
    const count = parsed.count;
    entries.set(word, Math.max(entries.get(word) ?? 0, count));
  }
  if (!entries.size) {
    console.error("Nenhuma palavra de 5 letras encontrada na fonte.");
    process.exit(1);
  }

  const target = isCommon ? ANSWERS_PATH : VALID_PATH;
  const label = isCommon ? "respostas (comuns)" : "válidas (dicionário)";
  const previous = loadArray(target);
  const previousSet = new Set(previous);

  let picked = [];
  if (isCommon) {
    // Comuns: ordena por frequência (quem não tem frequência vai para o fim,
    // em ordem alfabética) e mantém as `top` mais frequentes.
    picked = [...entries.entries()]
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      .slice(0, top)
      .map(([word]) => word);
  } else {
    picked = [...entries.keys()];
  }

  const fresh = picked.filter((word) => !previousSet.has(word));
  const total = saveArray(target, [...previous, ...picked]);

  console.log(
    [
      `Fonte: ${source}`,
      `Palavras de 5 letras extraídas: ${entries.size}`,
      isCommon ? `Limite de comuns (--top): ${top}` : null,
      `Novas ${label}: +${fresh.length}`,
      `Total em ${target.split(/[\\/]/).pop()}: ${total}`,
    ]
      .filter(Boolean)
      .join("\n"),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
