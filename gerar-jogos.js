// gerar-jogos.js
// Roda na raiz do projeto: node gerar-jogos.js
// Gera src/data/brasileirao.json E src/utils/escudos.js (escudos da própria API)

import { getCompetition } from 'campeonato-brasileiro-api';
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

function formatarHora(time) {
  return `${time || "00:00"} UTC-3`;
}

// ID estável: série + rodada + times, SEM data.
// Horário do jogo muda sem trocar o ID, então re-importar sobrescreve no lugar
// (sem duplicata órfã) e não perde palpites.
function gerarIdJogo(serie, roundNumber, team1, team2) {
  const t1 = team1.toLowerCase().replace(/[^a-z0-9]/g, "");
  const t2 = team2.toLowerCase().replace(/[^a-z0-9]/g, "");
  return `serie${serie.toLowerCase()}-r${roundNumber}-${t1}-${t2}`;
}

function converterJogo(match, serie, roundNumber) {
  const team1 = match.homeTeam?.name || "A Definir";
  const team2 = match.awayTeam?.name || "A Definir";
  return {
    id: gerarIdJogo(serie, roundNumber, team1, team2),
    round: `Série ${serie.toUpperCase()} - Rodada ${roundNumber}`,
    date: match.date || "",
    time: formatarHora(match.time),
    team1,
    team2,
    ground: match.venue || "",
    ...(match.status === "finished" && match.score
      ? { score: { ft: [match.score.home, match.score.away] } }
      : {}),
  };
}

// Extrai os escudos (badges) que a API retorna junto com a classificação
function extrairEscudos(data) {
  const mapa = {};
  for (const table of data.tables || []) {
    for (const entry of table.entries || []) {
      if (entry.team?.name && entry.team?.badge) {
        mapa[entry.team.name] = entry.team.badge;
      }
    }
  }
  return mapa;
}

async function buscarSerie(serie) {
  const jogos = [];
  let escudos = {};
  try {
    console.log(`Buscando Série ${serie.toUpperCase()}...`);
    const data = await getCompetition(serie);
    escudos = extrairEscudos(data);
    for (const round of data.rounds || []) {
      if (!round.matches) continue;
      for (const match of round.matches) {
        jogos.push(converterJogo(match, serie, round.number));
      }
    }
    console.log(`✓ Série ${serie.toUpperCase()}: ${jogos.length} jogos | ${Object.keys(escudos).length} escudos`);
  } catch (err) {
    console.error(`Erro na Série ${serie.toUpperCase()}:`, err.message);
  }
  return { jogos, escudos };
}

// A API só devolve a rodada atual: sobrescrever o arquivo apagaria as rodadas
// já importadas e os escudos de uma série que não veio na resposta.
function lerJogosExistentes(caminho) {
  if (!existsSync(caminho)) return [];
  try {
    return JSON.parse(readFileSync(caminho, "utf-8")).matches || [];
  } catch {
    return [];
  }
}

function lerEscudosExistentes(caminho) {
  if (!existsSync(caminho)) return {};
  const m = /export const escudos = (\{[\s\S]*?\n\});/.exec(readFileSync(caminho, "utf-8"));
  try {
    return m ? JSON.parse(m[1]) : {};
  } catch {
    return {};
  }
}

async function main() {
  console.log("Buscando dados do Brasileirão...\n");

  const [serieA, serieB] = await Promise.all([buscarSerie("a"), buscarSerie("b")]);

  const caminhoJogos = resolve(__dirname, "src/data/brasileirao.json");
  const caminhoEscudos = resolve(__dirname, "src/utils/escudos.js");
  const novos = [...serieA.jogos, ...serieB.jogos];
  // Temporada nova na API: jogos de anos anteriores saem do arquivo (já ficam
  // arquivados no banco pela aba Temporadas do Admin).
  const anoAtual = Math.max(0, ...novos.map((j) => Number(String(j.date).slice(0, 4))).filter(Number.isFinite));
  const existentes = lerJogosExistentes(caminhoJogos);
  const mantidos = existentes.filter((j) => !anoAtual || Number(String(j.date).slice(0, 4)) >= anoAtual);
  if (mantidos.length < existentes.length) {
    console.log(`Temporada ${anoAtual}: ${existentes.length - mantidos.length} jogos de temporadas anteriores removidos do arquivo.`);
  }
  const porId = new Map(mantidos.map((j) => [j.id, j]));
  novos.forEach((j) => porId.set(j.id, j));
  const todos = [...porId.values()];
  const escudos = { ...lerEscudosExistentes(caminhoEscudos), ...serieA.escudos, ...serieB.escudos };

  if (novos.length === 0) {
    console.error("Nenhum jogo encontrado. Verifique sua conexão.");
    process.exit(1);
  }

  todos.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

  // 1) Salva os jogos
  mkdirSync(resolve(__dirname, "src/data"), { recursive: true });
  writeFileSync(
    caminhoJogos,
    JSON.stringify({ matches: todos }, null, 2),
    "utf-8"
  );

  // 2) Gera o escudos.js automaticamente com os badges da API
  const conteudo = `// GERADO AUTOMATICAMENTE por gerar-jogos.js — não edite à mão
import { escudosChampions } from "./escudosChampions";

export const escudos = ${JSON.stringify(escudos, null, 2)};

export function getEscudo(nomeTime) {
  return escudos[nomeTime] || escudosChampions[nomeTime] || null;
}
`;
  writeFileSync(caminhoEscudos, conteudo, "utf-8");

  console.log(`\n✅ ${novos.length} jogos novos/atualizados, ${todos.length} no total em src/data/brasileirao.json`);
  console.log(`✅ ${Object.keys(escudos).length} escudos salvos em src/utils/escudos.js`);
}

main();