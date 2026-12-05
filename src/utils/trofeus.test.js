import { describe, expect, it } from "vitest";
import { anoDaTemporada, campanhasDoUsuario, campeoesRecentes, idsDosTitulosAtuais, trofeusPorUsuario } from "./trofeus";

const temporadas = {
  "seriea-2025": { id: "seriea-2025", nome: "Série A 2025", competicao: "Série A", arquivadoEm: 100, campeoes: ["ana"], ranking: [] },
  "seriea-2026": { id: "seriea-2026", nome: "Série A 2026", competicao: "Série A", arquivadoEm: 200, campeoes: ["beto"], ranking: [] },
  "serieb-2026": { id: "serieb-2026", nome: "Série B 2026", competicao: "Série B", arquivadoEm: 150, campeoes: ["ana", "caio"], ranking: [] },
  "champions-2026-27": {
    id: "champions-2026-27",
    nome: "Liga dos Campeões 2026/27",
    competicao: "Liga dos Campeões",
    arquivadoEm: 300,
    ranking: [{ uid: "ana", pontos: 40 }],
  },
};

describe("idsDosTitulosAtuais", () => {
  it("pega o título mais recente de cada competição", () => {
    expect([...idsDosTitulosAtuais(temporadas)].sort()).toEqual(["champions-2026-27", "seriea-2026", "serieb-2026"]);
  });
});

describe("trofeusPorUsuario", () => {
  const trofeus = trofeusPorUsuario(temporadas);

  it("dá um troféu por título, com os atuais primeiro", () => {
    expect(trofeus.ana.map((t) => [t.id, t.atual])).toEqual([
      ["champions-2026-27", true],
      ["serieb-2026", true],
      ["seriea-2025", false],
    ]);
  });

  it("título dividido vale para todos os empatados", () => {
    expect(trofeus.caio).toHaveLength(1);
    expect(trofeus.caio[0].dividido).toBe(true);
  });

  it("sem lista de campeões, usa o líder com pontos", () => {
    expect(trofeus.ana[0].competicao).toBe("Liga dos Campeões");
  });

  it("vazio sem temporadas", () => {
    expect(trofeusPorUsuario()).toEqual({});
  });
});

describe("anoDaTemporada", () => {
  it("lê o ano de início do ID", () => {
    expect(anoDaTemporada("seriea-2026")).toBe(2026);
    expect(anoDaTemporada("champions-2026-27")).toBe(2026);
    expect(anoDaTemporada("x")).toBeNull();
  });
});

describe("campanhasDoUsuario", () => {
  it("dá posição, total e título em cada temporada que o usuário jogou", () => {
    const t = {
      a: { id: "seriea-2026", nome: "Série A 2026", arquivadoEm: 2, campeoes: ["beto"], ranking: [{ uid: "beto", pontos: 30 }, { uid: "ana", pontos: 20, exatos: 1 }] },
      b: { id: "serieb-2026", nome: "Série B 2026", arquivadoEm: 1, campeoes: ["ana"], ranking: [{ uid: "ana", pontos: 9 }] },
      c: { id: "x-2026", nome: "X", arquivadoEm: 3, ranking: [{ uid: "beto", pontos: 1 }] },
    };
    expect(campanhasDoUsuario(t, "ana")).toEqual([
      { id: "seriea-2026", nome: "Série A 2026", posicao: 2, total: 2, pontos: 20, exatos: 1, campeao: false, arquivadoEm: 2 },
      { id: "serieb-2026", nome: "Série B 2026", posicao: 1, total: 1, pontos: 9, exatos: 0, campeao: true, arquivadoEm: 1 },
    ]);
  });
});

describe("campeoesRecentes", () => {
  it("só temporadas tiradas do ranking dentro do prazo", () => {
    const dia = 24 * 60 * 60 * 1000;
    const agora = 100 * dia;
    const t = {
      a: { id: "seriea-2026", nome: "Série A 2026", competicao: "Série A", removidoDoAtivoEm: agora - 10 * dia, campeoes: ["ana"], ranking: [{ uid: "ana", nome: "Ana", pontos: 9 }] },
      b: { id: "seriea-2025", nome: "Série A 2025", competicao: "Série A", removidoDoAtivoEm: agora - 90 * dia, campeoes: ["ana"], ranking: [{ uid: "ana", pontos: 9 }] },
      c: { id: "serieb-2026", nome: "Série B 2026", competicao: "Série B", campeoes: ["ana"], ranking: [{ uid: "ana", pontos: 9 }] },
    };
    expect(campeoesRecentes(t, agora).map((x) => [x.id, x.campeoes[0].nome])).toEqual([["seriea-2026", "Ana"]]);
  });
});
