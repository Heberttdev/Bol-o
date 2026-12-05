function lista(valor) {
  if (Array.isArray(valor)) return valor;
  return Object.values(valor || {});
}

function campeoesDaTemporada(t) {
  const ids = lista(t.campeoes).filter(Boolean);
  if (ids.length) return ids;
  const [primeiro] = lista(t.ranking);
  return primeiro?.uid && primeiro.pontos > 0 ? [primeiro.uid] : [];
}

function competicaoDaTemporada(t) {
  return t.competicao || lista(t.competicoes)[0] || t.nome;
}

// O título mais recente de cada competição é o do atual campeão.
export function idsDosTitulosAtuais(temporadas = {}) {
  const ultimaPorCompeticao = {};
  Object.values(temporadas).forEach((t) => {
    if (!t?.id) return;
    const c = competicaoDaTemporada(t);
    const atual = ultimaPorCompeticao[c];
    if (!atual || (t.arquivadoEm || 0) > (atual.arquivadoEm || 0)) ultimaPorCompeticao[c] = t;
  });
  return new Set(Object.values(ultimaPorCompeticao).map((t) => t.id));
}

export function trofeusPorUsuario(temporadas = {}) {
  const atuais = idsDosTitulosAtuais(temporadas);
  const porUid = {};
  Object.values(temporadas).forEach((t) => {
    if (!t?.id) return;
    const campeoes = campeoesDaTemporada(t);
    campeoes.forEach((uid) => {
      (porUid[uid] ||= []).push({
        id: t.id,
        nome: t.nome,
        competicao: competicaoDaTemporada(t),
        arquivadoEm: t.arquivadoEm || 0,
        atual: atuais.has(t.id),
        dividido: campeoes.length > 1,
      });
    });
  });
  Object.values(porUid).forEach((titulos) =>
    titulos.sort((a, b) => Number(b.atual) - Number(a.atual) || b.arquivadoEm - a.arquivadoEm)
  );
  return porUid;
}

// Ano de início pelo ID ("seriea-2026" → 2026, "champions-2026-27" → 2026).
export function anoDaTemporada(id) {
  const m = /-(\d{4})(?:-\d{2})?$/.exec(id || "");
  return m ? Number(m[1]) : null;
}

export function rankingDaTemporada(t) {
  return lista(t?.ranking);
}

// Campanha do usuário em cada temporada encerrada: posição, pontos e título.
export function campanhasDoUsuario(temporadas = {}, uid) {
  if (!uid) return [];
  return Object.values(temporadas)
    .filter((t) => t?.id)
    .map((t) => {
      const ranking = lista(t.ranking);
      const i = ranking.findIndex((r) => r.uid === uid);
      if (i < 0) return null;
      return {
        id: t.id,
        nome: t.nome,
        posicao: i + 1,
        total: ranking.length,
        pontos: ranking[i].pontos || 0,
        exatos: ranking[i].exatos || 0,
        campeao: campeoesDaTemporada(t).includes(uid),
        arquivadoEm: t.arquivadoEm || 0,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.arquivadoEm - a.arquivadoEm);
}

// Títulos já tirados do ranking ativo há pouco tempo: seguem em destaque no início.
export function campeoesRecentes(temporadas = {}, agora = Date.now(), dias = 45) {
  const limite = agora - dias * 24 * 60 * 60 * 1000;
  return Object.values(temporadas)
    .filter((t) => t?.id && t.removidoDoAtivoEm && t.removidoDoAtivoEm >= limite)
    .map((t) => {
      const ids = new Set(campeoesDaTemporada(t));
      return {
        id: t.id,
        competicao: competicaoDaTemporada(t),
        nome: t.nome,
        campeoes: lista(t.ranking).filter((r) => ids.has(r.uid)),
        arquivadoEm: t.arquivadoEm || 0,
      };
    })
    .filter((t) => t.campeoes.length > 0)
    .sort((a, b) => b.arquivadoEm - a.arquivadoEm);
}
