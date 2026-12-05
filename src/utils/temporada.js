import { calcularPontuacao } from "./calcularPontuacao";
import { competicaoDaFase } from "./fases";

export const COMPETICOES = [
  { nome: "Série A", slug: "seriea", prefixo: /^seriea-/ },
  { nome: "Série B", slug: "serieb", prefixo: /^serieb-/ },
  // Temporada europeia: começa em julho e termina no ano seguinte.
  { nome: "Liga dos Campeões", slug: "champions", prefixo: /^ucl-/, virada: true },
];

// Sem o jogo no banco, a competição vem do prefixo do ID. IDs legados com data
// ("20261026-...") são anteriores à Série B no bolão e contam como Série A.
export function competicaoDoJogo(jogoId, jogo) {
  if (jogo?.fase) return competicaoDaFase(jogo.fase);
  const conhecida = COMPETICOES.find((c) => c.prefixo.test(jogoId));
  if (conhecida) return conhecida.nome;
  if (/^\d{8}-/.test(jogoId)) return "Série A";
  return null;
}

function slugDaCompeticao(nome) {
  const conhecida = COMPETICOES.find((c) => c.nome === nome);
  if (conhecida) return conhecida.slug;
  return nome
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function anoDoJogo(jogo) {
  const ano = new Date(jogo?.data || "").getFullYear();
  return Number.isFinite(ano) ? ano : null;
}

// Temporada a que um jogo pertence. Brasileirão: o ano. Temporada que vira o
// ano (Champions 2026/27): de julho a junho, com os dois anos no nome e no ID.
export function temporadaDoJogo(competicao, jogo) {
  const ano = anoDoJogo(jogo);
  if (!competicao || ano === null) return null;
  const slug = slugDaCompeticao(competicao);
  const virada = COMPETICOES.find((c) => c.nome === competicao)?.virada;
  if (!virada) return { id: `${slug}-${ano}`, nome: `${competicao} ${ano}`, ordem: ano };
  const ini = new Date(jogo.data).getMonth() >= 6 ? ano : ano - 1;
  const curto = String(ini + 1).slice(-2);
  return { id: `${slug}-${ini}-${curto}`, nome: `${competicao} ${ini}/${curto}`, ordem: ini };
}

// Temporadas de um campeonato presentes no ativo, da mais antiga para a mais nova.
function temporadasPresentes(competicao, jogos) {
  const porId = {};
  Object.entries(jogos).forEach(([id, j]) => {
    if (competicaoDoJogo(id, j) !== competicao) return;
    const t = temporadaDoJogo(competicao, j);
    if (t) porId[t.id] = t;
  });
  return Object.values(porId).sort((a, b) => a.ordem - b.ordem);
}

export function competicoesEmAndamento({ jogos = {}, resultados = {} }) {
  const nomes = new Set();
  Object.entries(jogos).forEach(([id, j]) => {
    const c = competicaoDoJogo(id, j);
    if (c) nomes.add(c);
  });
  Object.keys(resultados).forEach((id) => {
    if (jogos[id]) return;
    const c = competicaoDoJogo(id);
    if (c) nomes.add(c);
  });
  const ordem = COMPETICOES.map((c) => c.nome);
  return [...nomes].sort((a, b) => {
    const ia = ordem.indexOf(a);
    const ib = ordem.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  });
}

export function ordenarClassificacao(lista) {
  return lista.sort((a, b) => b.pontos - a.pontos || b.exatos - a.exatos || a.nome.localeCompare(b.nome));
}

// Empatados em pontos e placares exatos dividem o título.
export function campeoesDaClassificacao(ranking = []) {
  const [primeiro] = ranking;
  if (!primeiro || primeiro.pontos <= 0) return [];
  return ranking.filter((r) => r.pontos === primeiro.pontos && r.exatos === primeiro.exatos);
}

// Junta tudo o que pertence a um campeonato e monta o arquivo, a classificação
// final (só com os jogos dele) e a lista de caminhos a remover do ranking ativo.
// Sem `temporadaId`, planeja a temporada mais recente do campeonato. Resultados
// legados sem jogo no banco ficam com a temporada mais antiga.
export function planejarArquivamento({ competicao, temporadaId, jogos = {}, resultados = {}, bets = {}, perfis = {} }) {
  const presentes = temporadasPresentes(competicao, jogos);
  const alvo = (temporadaId && presentes.find((t) => t.id === temporadaId)) || presentes[presentes.length - 1] || null;
  const ehMaisAntiga = alvo && presentes[0]?.id === alvo.id;

  const ids = new Set();
  Object.entries(jogos).forEach(([jogoId, j]) => {
    if (competicaoDoJogo(jogoId, j) === competicao && temporadaDoJogo(competicao, j)?.id === alvo?.id) ids.add(jogoId);
  });
  if (ehMaisAntiga) {
    Object.keys(resultados).forEach((jogoId) => {
      if (!jogos[jogoId] && competicaoDoJogo(jogoId) === competicao) ids.add(jogoId);
    });
  }

  const id = alvo?.id || null;
  const nome = alvo?.nome || null;

  const arquivoJogos = {};
  const arquivoResultados = {};
  const arquivoBets = {};
  const remocoes = {};
  let semResultado = 0;

  ids.forEach((jogoId) => {
    if (jogos[jogoId]) {
      arquivoJogos[jogoId] = jogos[jogoId];
      remocoes[`jogos/${jogoId}`] = null;
      if (!resultados[jogoId]) semResultado += 1;
    }
    if (resultados[jogoId]) {
      arquivoResultados[jogoId] = resultados[jogoId];
      remocoes[`resultados/${jogoId}`] = null;
    }
    remocoes[`palpitesPorJogo/${jogoId}`] = null;
  });

  const ranking = [];
  Object.entries(bets).forEach(([uid, palpites]) => {
    let pontos = 0;
    let exatos = 0;
    let total = 0;
    Object.entries(palpites || {}).forEach(([jogoId, p]) => {
      if (!ids.has(jogoId)) return;
      (arquivoBets[uid] ||= {})[jogoId] = p;
      remocoes[`bets/${uid}/${jogoId}`] = null;
      total += 1;
      const pts = calcularPontuacao(p, resultados[jogoId]);
      pontos += pts;
      if (pts >= 10) exatos += 1;
    });
    if (total === 0) return;
    const perfil = perfis[uid] || {};
    ranking.push({
      uid,
      nome: perfil.nome || "Jogador",
      ...(perfil.photoURL ? { photoURL: perfil.photoURL } : {}),
      pontos,
      exatos,
      palpites: total,
    });
  });
  ordenarClassificacao(ranking);
  const campeoes = campeoesDaClassificacao(ranking).map((r) => r.uid);

  return {
    id,
    competicao,
    resumo: {
      totalJogos: Object.keys(arquivoJogos).length,
      totalResultados: Object.keys(arquivoResultados).length,
      semResultado,
      participantes: ranking.length,
    },
    temporada: id && {
      id,
      nome,
      competicao,
      competicoes: [competicao],
      totalJogos: Object.keys(arquivoJogos).length,
      ranking,
      campeoes,
    },
    arquivo: { jogos: arquivoJogos, resultados: arquivoResultados, bets: arquivoBets },
    remocoes,
  };
}

// Um plano por temporada de cada campeonato (normalmente uma só por campeonato).
export function planejarTodas(dados) {
  return competicoesEmAndamento(dados).flatMap((competicao) => {
    const presentes = temporadasPresentes(competicao, dados.jogos || {});
    if (!presentes.length) return [planejarArquivamento({ ...dados, competicao })];
    return presentes.map((t) => planejarArquivamento({ ...dados, competicao, temporadaId: t.id }));
  });
}

// Jogo novo cujo ID já existe com data de outro ano: importar por cima
// misturaria resultados e palpites de temporadas diferentes.
export function colisoesDeTemporada(existentes = {}, novos = []) {
  return novos.filter((n) => {
    const atual = existentes[n.id];
    if (!atual || !n.data) return false;
    const anoAtual = anoDoJogo(atual);
    const anoNovo = anoDoJogo(n);
    return anoAtual !== null && anoNovo !== null && anoAtual !== anoNovo;
  });
}

function campeoesDaTemporadaFinalizada(t) {
  const ranking = Array.isArray(t?.ranking) ? t.ranking : Object.values(t?.ranking || {});
  const ids = new Set(Array.isArray(t?.campeoes) ? t.campeoes : Object.values(t?.campeoes || {}));
  return ranking.filter((r) => ids.has(r.uid));
}

// Situação de cada campeonato ainda no ranking ativo. Encerrado = todos os jogos
// com resultado ou já finalizado no Admin. Campeão: o oficial (finalizado) ou,
// com todos os resultados lançados e os palpites em mãos, o da classificação final.
export function situacaoDosCampeonatos({ jogos = {}, resultados = {}, bets = {}, perfis = {}, temporadas = {} }) {
  const situacao = {};
  competicoesEmAndamento({ jogos, resultados }).forEach((competicao) => {
    const plano = planejarArquivamento({ competicao, jogos, resultados, bets, perfis });
    const finalizada = (plano.id && temporadas[plano.id]) || null;
    const completo = plano.resumo.totalJogos > 0 && plano.resumo.semResultado === 0;
    const encerrado = Boolean(finalizada) || completo;
    let campeoes = [];
    if (finalizada) campeoes = campeoesDaTemporadaFinalizada(finalizada);
    else if (encerrado && plano.temporada) {
      const ids = new Set(plano.temporada.campeoes);
      campeoes = plano.temporada.ranking.filter((r) => ids.has(r.uid));
    }
    situacao[competicao] = {
      competicao,
      encerrado,
      oficial: Boolean(finalizada),
      nome: finalizada?.nome || plano.temporada?.nome || competicao,
      campeoes,
    };
  });
  return situacao;
}

// Confere uma importação contra o ativo e o histórico:
// - colisoes: ID já existe com jogo de outro ano (bloqueia);
// - anterioresAtivas: temporada antiga do mesmo campeonato ainda no ranking (bloqueia);
// - arquivados: jogos de temporada já tirada do ranking (ficam de fora, não voltam).
export function analisarImportacao({ existentes = {}, temporadas = {}, novos = [] }) {
  const colisoes = colisoesDeTemporada(existentes, novos);
  const arquivados = [];
  const validos = [];
  const anteriores = {};
  novos.forEach((n) => {
    const competicao = competicaoDoJogo(n.id, n);
    const t = temporadaDoJogo(competicao, n);
    if (t && temporadas[t.id]?.removidoDoAtivoEm) {
      arquivados.push(n);
      return;
    }
    validos.push(n);
    if (!t) return;
    temporadasPresentes(competicao, existentes).forEach((p) => {
      if (p.ordem < t.ordem) anteriores[p.id] = { id: p.id, nome: p.nome, competicao };
    });
  });
  return { colisoes, arquivados, validos, anterioresAtivas: Object.values(anteriores) };
}

// Campeonatos com jogo pela frente primeiro; encerrados no fim.
export function ordenarPorSituacao(competicoes, situacao = {}) {
  return [...competicoes].sort((a, b) => Number(Boolean(situacao[a]?.encerrado)) - Number(Boolean(situacao[b]?.encerrado)));
}
