/* Testes da pontuação do Adedonha e das denúncias.
 * Rode com:  bun scripts/test-adedonha.ts   (ou: npx tsx scripts/test-adedonha.ts) */
import { reportKey, reportsNeeded, scoreAdedonhaRound } from "../src/lib/arena/adedonha";

let failures = 0;
function check(name: string, ok: boolean, extra = "") {
  if (ok) console.log(`✓ ${name}`);
  else {
    failures++;
    console.log(`✗ ${name} ${extra}`);
  }
}

const P = (...uids: string[]) => uids.map((uid) => ({ uid, name: uid.toUpperCase() }));
const base = (...uids: string[]) => Object.fromEntries(uids.map((u) => [u, 0]));
const cats = ["Animal", "Fruta"];

/* maioria dos OUTROS jogadores */
check("2 jogadores: 1 denúncia anula", reportsNeeded(2) === 1);
check("3 jogadores: precisa de 2", reportsNeeded(3) === 2);
check("4 jogadores: precisa de 2", reportsNeeded(4) === 2);
check("5 jogadores: precisa de 3", reportsNeeded(5) === 3);
check("1 jogador: não dá para denunciar", reportsNeeded(1) === 0);

/* pontuação básica */
{
  const { results, scores } = scoreAdedonhaRound(
    {
      letter: "A",
      categories: cats,
      answers: {
        ana: { Animal: "Arara", Fruta: "Abacaxi" },
        bia: { Animal: "arara", Fruta: "Banana" }, // arara repetida (sem acento/maiúscula), banana não começa com A
      },
      baseScores: base("ana", "bia"),
    },
    P("ana", "bia"),
  );
  const get = (u: string, c: string) => results.find((r) => r.uid === u && r.category === c)!;
  check("palavra única vale 10", get("ana", "Fruta").points === 10 && get("ana", "Fruta").status === "valid");
  check("palavra repetida vale 5 para os dois", get("ana", "Animal").points === 5 && get("bia", "Animal").points === 5);
  check("palavra com outra letra é inválida", get("bia", "Fruta").status === "invalid" && get("bia", "Fruta").points === 0);
  check("placar soma corretamente", scores.ana === 15 && scores.bia === 5, JSON.stringify(scores));
}

/* denúncia com 3 jogadores: 1 voto não basta, 2 votos anulam */
const answers3 = {
  ana: { Animal: "Aranhosauro", Fruta: "Abacate" },
  bia: { Animal: "Arara", Fruta: "Abacate" },
  caio: { Animal: "Anta", Fruta: "Ameixa" },
};
const run3 = (reports: Record<string, string[]>, baseScores = base("ana", "bia", "caio")) =>
  scoreAdedonhaRound(
    { letter: "A", categories: cats, answers: answers3, baseScores, reports },
    P("ana", "bia", "caio"),
  );
{
  const key = reportKey("ana", 0);
  const one = run3({ [key]: ["bia"] });
  const r1 = one.results.find((r) => r.uid === "ana" && r.category === "Animal")!;
  check("1 de 2 denúncias: ainda vale, mostra 1/2", r1.status === "valid" && r1.points === 10 && r1.reports === 1 && r1.needed === 2, JSON.stringify(r1));

  const two = run3({ [key]: ["bia", "caio"] });
  const r2 = two.results.find((r) => r.uid === "ana" && r.category === "Animal")!;
  check("2 de 2 denúncias: palavra anulada, 0 ponto", r2.status === "reported" && r2.points === 0, JSON.stringify(r2));
  check("anular tira os pontos do autor do total", two.scores.ana === 5 && one.scores.ana === 15, `${two.scores.ana} vs ${one.scores.ana}`);
}

/* anular uma palavra repetida devolve 10 pontos a quem escreveu igual */
{
  const { results } = run3({ [reportKey("ana", 1)]: ["bia", "caio"] }); // Abacate de ana anulada
  const bia = results.find((r) => r.uid === "bia" && r.category === "Fruta")!;
  const before = run3({}).results.find((r) => r.uid === "bia" && r.category === "Fruta")!;
  check("antes: Abacate repetido vale 5", before.status === "dup" && before.points === 5);
  check("depois de anular a outra: Abacate da bia vale 10", bia.status === "valid" && bia.points === 10, JSON.stringify(bia));
}

/* votos que não contam */
{
  const key = reportKey("ana", 0);
  const own = run3({ [key]: ["ana", "bia"] }); // voto do próprio autor ignorado
  check("voto do próprio autor não conta", own.results.find((r) => r.uid === "ana" && r.category === "Animal")!.status === "valid");
  const ghost = run3({ [key]: ["bia", "fantasma"] }); // quem não está na partida/eliminado não conta
  check("voto de quem não está na disputa não conta", ghost.results.find((r) => r.uid === "ana" && r.category === "Animal")!.status === "valid");
  const dup = run3({ [key]: ["bia", "bia"] }); // mesmo voto repetido não conta duas vezes
  check("o mesmo jogador não vota duas vezes", dup.results.find((r) => r.uid === "ana" && r.category === "Animal")!.status === "valid");
}

/* recálculo é idempotente e parte da pontuação anterior */
{
  const prior = { ana: 30, bia: 20, caio: 10 };
  const a = run3({}, prior);
  const b = run3({ [reportKey("ana", 0)]: ["bia", "caio"] }, prior);
  const c = run3({}, prior); // "desfez" a denúncia
  check("pontuação anterior é preservada", a.scores.ana === 30 + 15 && a.scores.bia === 20 + 15 && a.scores.caio === 10 + 20, JSON.stringify(a.scores));
  check("desfazer denúncia volta ao placar original", JSON.stringify(a.scores) === JSON.stringify(c.scores));
  check("denúncia não mexe no placar dos outros", b.scores.bia === a.scores.bia && b.scores.caio === a.scores.caio);
}

/* palavra inválida/vazia não é denunciável e não mostra contador */
{
  const out = scoreAdedonhaRound(
    { letter: "A", categories: ["Animal"], answers: { ana: { Animal: "Zebra" }, bia: { Animal: "" } }, baseScores: base("ana", "bia"), reports: { [reportKey("ana", 0)]: ["bia"] } },
    P("ana", "bia"),
  );
  check("palavra com letra errada continua 'invalid' (não vira 'reported')", out.results[0].status === "invalid" && out.results[0].reports === undefined);
  check("resposta vazia continua 'empty'", out.results[1].status === "empty");
}

/* 2 jogadores: 1 voto do oponente anula */
{
  const out = scoreAdedonhaRound(
    { letter: "A", categories: ["Animal"], answers: { ana: { Animal: "Asdf" }, bia: { Animal: "Anta" } }, baseScores: base("ana", "bia"), reports: { [reportKey("ana", 0)]: ["bia"] } },
    P("ana", "bia"),
  );
  check("2 jogadores: o oponente anula com 1 voto", out.results[0].status === "reported" && out.scores.ana === 0 && out.scores.bia === 10);
}

console.log(failures ? `\n${failures} FALHA(S)` : "\nTODOS OS TESTES PASSARAM");
process.exit(failures ? 1 : 0);
