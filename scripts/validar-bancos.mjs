#!/usr/bin/env node
/* Valida os bancos de palavras (Termo, Forca/Caça, Cruzadas).
 * Uso: node scripts/validar-bancos.mjs
 * Sai com código 1 se achar erro (palavra com acento, duplicada, dica que
 * entrega a resposta, tamanho fora do limite etc). */
import { readFileSync } from "node:fs";
const dir = new URL("../src/lib/arena/wordlists/", import.meta.url);
const read = (f) => JSON.parse(readFileSync(new URL(f, dir), "utf8"));
const strip = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z]/g, "");
const erros = [];
const erro = (m) => erros.push(m);

// Termo
const resp = read("termo-respostas.json");
const valid = read("termo-validos.json");
const validSet = new Set(valid);
for (const [nome, lista] of [["termo-respostas", resp], ["termo-validos", valid]]) {
  const vistos = new Set();
  for (const w of lista) {
    if (!/^[a-z]{5}$/.test(w)) erro(`${nome}: "${w}" não tem 5 letras a-z`);
    if (vistos.has(w)) erro(`${nome}: "${w}" duplicada`);
    vistos.add(w);
  }
}
for (const w of resp) if (!validSet.has(w)) erro(`termo: resposta "${w}" não está em validos`);

// Forca / Caça
const temas = read("temas.json");
let totalForca = 0, totalCaca = 0;
const globais = new Map();
for (const [tema, palavras] of Object.entries(temas)) {
  const vistos = new Set();
  for (const w of palavras) {
    if (!/^[A-Z]{4,14}$/.test(w)) erro(`temas/${tema}: "${w}" fora de A-Z ou com tamanho fora de 4–14`);
    if (vistos.has(w)) erro(`temas/${tema}: "${w}" duplicada no tema`);
    vistos.add(w);
    (globais.get(w) ?? globais.set(w, []).get(w)).push(tema);
    totalForca++;
    if (w.length <= 10) totalCaca++;
  }
  if (palavras.filter((w) => w.length <= 10).length < 12) erro(`temas/${tema}: menos de 12 palavras de até 10 letras (não entra no Caça)`);
}

// Cruzadas
const cruz = read("cruzadas.json");
const vistasC = new Set();
for (const linha of cruz) {
  const i = linha.indexOf("|");
  if (i < 0) { erro(`cruzadas: linha sem "|": ${linha}`); continue; }
  const w = linha.slice(0, i), dica = linha.slice(i + 1).trim();
  if (!/^[A-Z]{3,12}$/.test(w)) erro(`cruzadas: "${w}" fora de A-Z ou tamanho 3–12`);
  if (vistasC.has(w)) erro(`cruzadas: "${w}" duplicada`);
  vistasC.add(w);
  if (dica.length < 8) erro(`cruzadas: dica curta demais para ${w}`);
  const wl = w.toLowerCase();
  for (const t of strip(dica.replace(/[^\p{L}\s]/gu, " ")).length ? dica.split(/\s+/) : []) {
    const tn = strip(t);
    if (tn === wl) erro(`cruzadas: dica de ${w} contém a própria resposta`);
  }
}

console.log(`Termo: ${resp.length} respostas extras, ${valid.length} tentativas válidas`);
console.log(`Forca: ${globais.size} palavras únicas em ${Object.keys(temas).length} temas (${totalForca} entradas)`);
console.log(`Caça-palavras: ${totalCaca} entradas de até 10 letras`);
console.log(`Cruzadas: ${cruz.length} palavras com dica`);
const multi = [...globais].filter(([, t]) => t.length > 1).length;
console.log(`(${multi} palavras aparecem em mais de um tema — ok, só avisando)`);
if (erros.length) { console.error(`\n${erros.length} problema(s):\n- ` + erros.join("\n- ")); process.exit(1); }
console.log("\nTudo certo ✔");
