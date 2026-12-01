import { describe, expect, it } from "vitest";
import { idsDosTitulosAtuais, trofeusPorUsuario } from "./trofeus";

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
