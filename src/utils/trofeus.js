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
