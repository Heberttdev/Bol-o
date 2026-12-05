import Layout from "../components/Layout";
import { useEffect, useState, useRef } from "react";
import { ref, onValue } from "firebase/database";
import { calcularPontuacao } from "../utils/calcularPontuacao";
import { montarEvolucao, semanaDoJogo, semanaAtual, serieSemanal, rotuloNaSemana } from "../utils/evolucao";
import { plural, formatarPosicao, formatarPontos } from "../utils/texto";
import { database } from "../services/firebase";
import { escutarPalpitesDoRanking } from "../services/palpites";
import { useAuth } from "../context/AuthContext";
import { competicaoDoJogo, competicoesEmAndamento, situacaoDosCampeonatos, ordenarPorSituacao } from "../utils/temporada";
import { FaixaCampeonatoEncerrado, SeloChipEncerrado } from "../components/CampeonatoEncerrado";
import { Trophy, Medal, Crown, Loader2, Share2, TrendingUp, TrendingDown, Search } from "lucide-react";
import Avatar from "../components/Avatar";
import { SeloTrofeus } from "../components/Trofeus";
import { useTrofeus } from "../hooks/useTrofeus";

export default function Ranking() {
  const { user } = useAuth();
  const trofeus = useTrofeus();
  const [ranking, setRanking] = useState([]);
  const [loading, setLoading] = useState(true);
  const [evolucoes, setEvolucoes] = useState(null);
  const [busca, setBusca] = useState("");
  const [modo, setModo] = useState("geral");
  const [competicao, setCompeticao] = useState("Todas");
  const [competicoes, setCompeticoes] = useState([]);
  const [situacao, setSituacao] = useState({});
  const [faseAtual, setFaseAtual] = useState(null);
  const [rotuloFase, setRotuloFase] = useState("");
  const [minhaLinhaVisivel, setMinhaLinhaVisivel] = useState(true);
  const [graficoVisivel, setGraficoVisivel] = useState(true);
  const minhaLinhaRef = useRef(null);
  const graficoRef = useRef(null);

  const snapshotData = useRef({
    users: {},
    bets: {},
    resultados: {},
    jogos: {},
    temporadas: {},
  });

  useEffect(() => {
    let initialCount = 0;
    const processarRanking = () => {
      const { users, bets, resultados, jogos, temporadas } = snapshotData.current;
      const listaJogos = Object.entries(jogos || {}).map(([id, j]) => ({ id, ...j }));
      const evolucao = montarEvolucao({ users, bets, resultados, jogos: listaJogos, uid: user?.uid });
      const fasePorJogo = {};
      listaJogos.forEach((j) => {
        fasePorJogo[j.id] = semanaDoJogo(j);
      });

      const listaRanking = [];

      Object.keys(users).forEach((uid) => {
        const usuario = users[uid];
        const betsUsuario = bets[uid] || {};

        let pontos = 0;
        let exatos = 0;
        let pontosRodada = 0;
        let exatosRodada = 0;
        const porCompeticao = {};
        Object.keys(betsUsuario).forEach((jogoId) => {
          const pts = calcularPontuacao(betsUsuario[jogoId], resultados[jogoId]);
          const exato = pts >= 10 ? 1 : 0;
          const naRodada = Boolean(evolucao.faseAtual && fasePorJogo[jogoId] === evolucao.faseAtual);
          pontos += pts;
          exatos += exato;
          if (naRodada) {
            pontosRodada += pts;
            exatosRodada += exato;
          }
          const c = competicaoDoJogo(jogoId, jogos[jogoId]);
          if (!c) return;
          const acc = (porCompeticao[c] ||= { pontos: 0, exatos: 0, pontosRodada: 0, exatosRodada: 0 });
          acc.pontos += pts;
          acc.exatos += exato;
          if (naRodada) {
            acc.pontosRodada += pts;
            acc.exatosRodada += exato;
          }
        });

        listaRanking.push({
          uid,
          nome: usuario.nome || "Jogador",
          fotoUrl: usuario.photoURL || null,
          pontos,
          exatos,
          pontosRodada,
          exatosRodada,
          porCompeticao,
        });
      });

      listaRanking.sort((a, b) => b.pontos - a.pontos || b.exatos - a.exatos || a.nome.localeCompare(b.nome));
      setRanking(listaRanking);
      const emAndamento = competicoesEmAndamento({ jogos, resultados });
      const situacaoAtual = situacaoDosCampeonatos({ jogos, resultados, bets, perfis: users, temporadas });
      setSituacao(situacaoAtual);
      setCompeticoes(ordenarPorSituacao(emAndamento, situacaoAtual));
      if (user) {
        const porCompeticao = { Todas: evolucao };
        emAndamento.forEach((c) => {
          const daCompeticao = (jogoId) => competicaoDoJogo(jogoId, jogos[jogoId]) === c;
          const betsDaCompeticao = {};
          Object.entries(bets).forEach(([uid, palpites]) => {
            betsDaCompeticao[uid] = Object.fromEntries(Object.entries(palpites || {}).filter(([id]) => daCompeticao(id)));
          });
          porCompeticao[c] = montarEvolucao({
            users,
            bets: betsDaCompeticao,
            resultados,
            jogos: listaJogos.filter((j) => daCompeticao(j.id)),
            uid: user.uid,
          });
        });
        setEvolucoes(porCompeticao);
      }
      setFaseAtual(evolucao.faseAtual);
      setRotuloFase(evolucao.rotuloFaseAtual);

      initialCount++;
      if (initialCount >= 5) {
        setLoading(false);
      }
    };

    const unsubUsers = onValue(
      ref(database, "perfisPublicos"),
      (snap) => {
        snapshotData.current.users = snap.val() || {};
        processarRanking();
      },
      (err) => {
        console.error("Erro ao escutar users no ranking:", err);
        setLoading(false);
      }
    );

    const unsubBets = escutarPalpitesDoRanking(
      user?.uid,
      (bets) => {
        snapshotData.current.bets = bets;
        processarRanking();
      },
      (err) => {
        console.error("Erro ao escutar palpites no ranking:", err);
        setLoading(false);
      }
    );

    const unsubResultados = onValue(
      ref(database, "resultados"),
      (snap) => {
        snapshotData.current.resultados = snap.val() || {};
        processarRanking();
      },
      (err) => {
        console.error("Erro ao escutar resultados no ranking:", err);
        setLoading(false);
      }
    );

    const unsubJogos = onValue(
      ref(database, "jogos"),
      (snap) => {
        snapshotData.current.jogos = snap.val() || {};
        processarRanking();
      },
      (err) => {
        console.error("Erro ao escutar jogos no ranking:", err);
        setLoading(false);
      }
    );

    const unsubTemporadas = onValue(
      ref(database, "temporadas"),
      (snap) => {
        snapshotData.current.temporadas = snap.val() || {};
        processarRanking();
      },
      (err) => {
        console.error("Erro ao escutar temporadas no ranking:", err);
        setLoading(false);
      }
    );

    return () => {
      unsubTemporadas();
      unsubUsers();
      unsubBets();
      unsubResultados();
      unsubJogos();
    };
  }, [user]);

  const modoRodada = modo === "rodada" && Boolean(faseAtual);
  const competicaoAtiva = competicoes.includes(competicao) ? competicao : "Todas";
  const filtrado = competicaoAtiva !== "Todas" || modoRodada;
  const rankingExibido = filtrado
    ? ranking
        .map((u) => {
          const base = competicaoAtiva === "Todas" ? u : u.porCompeticao[competicaoAtiva] || {};
          return modoRodada
            ? { ...u, pontos: base.pontosRodada || 0, exatos: base.exatosRodada || 0 }
            : { ...u, pontos: base.pontos || 0, exatos: base.exatos || 0 };
        })
        .sort((a, b) => b.pontos - a.pontos || b.exatos - a.exatos || a.nome.localeCompare(b.nome))
    : ranking;
  const infoEvolucao = evolucoes ? evolucoes[competicaoAtiva] || evolucoes.Todas : null;
  const tituloCompeticao = competicaoAtiva === "Todas" ? "" : ` · ${competicaoAtiva}`;
  const infoCompeticao = competicaoAtiva === "Todas" ? null : situacao[competicaoAtiva];
  const encerrado = Boolean(infoCompeticao?.encerrado);
  // Campeões dos campeonatos encerrados (oficiais ou pela classificação final).
  // Na visão de um campeonato, só o título dele.
  const titulosNoPodio = {};
  Object.values(situacao).forEach((s) => {
    if (!s.encerrado || (competicaoAtiva !== "Todas" && s.competicao !== competicaoAtiva)) return;
    s.campeoes.forEach((c) => (titulosNoPodio[c.uid] ||= []).push(s.competicao));
  });
  const seloPodio = (uid) =>
    titulosNoPodio[uid] ? (
      <span className="podium-selo-campeao">
        <Crown size={12} aria-hidden="true" /> Campeão · {titulosNoPodio[uid].join(", ")}
      </span>
    ) : null;
  const minhaPosicao = rankingExibido.findIndex((u) => u.uid === user?.uid) + 1;
  const meusDados = rankingExibido[minhaPosicao - 1];
  const temGrafico = Boolean(user && infoEvolucao);
  const graficoNaTela = temGrafico && graficoVisivel;

  // Barra fixa "Você" só aparece quando a linha do usuário E o gráfico estão fora
  // da tela. A área sob a barra inferior (mobile) não conta como visível.
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return undefined;
    const alturaBarra = document.querySelector(".mobile-navbar")?.offsetHeight || 0;
    const opcoes = { rootMargin: `0px 0px -${alturaBarra}px 0px` };
    const observadores = [
      [minhaLinhaRef.current, setMinhaLinhaVisivel],
      [graficoRef.current, setGraficoVisivel],
    ].map(([el, setVisivel]) => {
      if (!el) return null;
      const obs = new IntersectionObserver(([entry]) => setVisivel(entry.isIntersecting), opcoes);
      obs.observe(el);
      return obs;
    });
    return () => observadores.forEach((obs) => obs?.disconnect());
  }, [loading, modo, busca, rankingExibido.length, temGrafico]);

  const compartilharWhatsApp = () => {
    if (rankingExibido.length === 0) return;
    const linhas = rankingExibido
      .slice(0, 5)
      .map((u, i) => `${formatarPosicao(i + 1)} ${u.nome} - ${formatarPontos(u.pontos)}`);
    const titulo = modoRodada
      ? `Ranking Bolão Green — ${rotuloFase}${tituloCompeticao}`
      : encerrado
        ? `Bolão Green — classificação final da ${infoCompeticao.nome}`
        : `Ranking Bolão Green${tituloCompeticao}`;
    const texto = `🏆 *${titulo}*\n\n${linhas.join("\n")}\n\nParticipe você também!`;
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
  };

  const maxPtsEvolucao = Math.max(
    1,
    ...(infoEvolucao?.evolucao || []).map((e) => e.pontos)
  );

  // Uma barra por semana (sem saltos), da 1ª semana até a atual; destaque na faseAtual.
  const ateSemana = [semanaAtual(), infoEvolucao?.faseAtual].filter(Boolean).sort().at(-1);
  // Começa na 1ª semana em que o usuário pontuou (zeros antes disso não contam história).
  const evolucaoBase = infoEvolucao?.evolucao || [];
  const iniPontos = evolucaoBase.findIndex((e) => e.pontos > 0);
  const evolucaoDesde = iniPontos >= 0
    ? evolucaoBase.slice(iniPontos)
    : evolucaoBase.filter((e) => e.fase === infoEvolucao?.faseAtual);
  const fasesBarras = serieSemanal(evolucaoDesde, ateSemana).slice(-12);
  const naSemanaAtual = rotuloNaSemana(infoEvolucao?.faseAtual);

  const termoBusca = busca.trim().toLowerCase();
  const rankingFiltrado = termoBusca
    ? rankingExibido.filter((u) => u.nome.toLowerCase().includes(termoBusca))
    : rankingExibido;

  return (
    <Layout>
      <div className="dashboard-container" aria-busy={loading}>
        <div className="dash-header">
          <div>
            <h2 style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <Trophy size={22} /> {modoRodada ? `Ranking — ${rotuloFase}` : competicaoAtiva === "Todas" ? "Ranking Geral" : `Ranking — ${competicaoAtiva}`}
            </h2>
            <p>
              {competicaoAtiva === "Todas"
                ? modoRodada
                  ? "Pontos dos jogos de segunda a domingo — todas as competições"
                  : "Os melhores apostadores da plataforma"
                : encerrado
                  ? `Classificação final da ${infoCompeticao.nome}`
                  : `Só os jogos da ${competicaoAtiva}: quem lidera aqui é o campeão do campeonato`}
            </p>
          </div>
          <button
            className="quick-action"
            onClick={compartilharWhatsApp}
            title="Compartilhar no WhatsApp"
          >
            <Share2 size={22} />
            <span>Compartilhar</span>
          </button>
        </div>

        {loading ? (
          <div>
            <h3 style={{ display: "flex", alignItems: "center", gap: "8px", color: "var(--text-muted)", fontSize: "var(--fs-16)" }}>
              <Loader2 size={18} /> Carregando classificação...
            </h3>
            <div style={{ marginTop: "16px" }}>
              <div className="skeleton" style={{ marginBottom: "8px" }} />
              <div className="skeleton" style={{ marginBottom: "8px" }} />
              <div className="skeleton" />
            </div>
          </div>
        ) : (
          <>
            {user && infoEvolucao && (
              <section className="evo-card" ref={graficoRef}>
                <div className="evo-top">
                  <h3>
                    <TrendingUp size={16} /> Sua evolução{tituloCompeticao}
                  </h3>
                  {infoEvolucao.delta != null && infoEvolucao.delta !== 0 && (
                    <span className={`delta-badge ${infoEvolucao.delta > 0 ? "up" : "down"}`}>
                      {infoEvolucao.delta > 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                      {Math.abs(infoEvolucao.delta)} pos.
                    </span>
                  )}
                </div>

                <div className="evo-resumo">
                  <div className="evo-resumo-pos">
                    <strong>{formatarPosicao(infoEvolucao.posicaoTotal)}</strong>
                    <span>{competicaoAtiva === "Todas" ? "posição geral" : `posição na ${competicaoAtiva}`}</span>
                  </div>
                  <div className="evo-resumo-atual">
                    {infoEvolucao.faseAtual ? (
                      <>
                        <strong>{formatarPontos(infoEvolucao.pontosFaseAtual)}</strong>
                        <span>
                          {infoEvolucao.posAtual ? `${formatarPosicao(infoEvolucao.posAtual)} ${naSemanaAtual}` : naSemanaAtual}
                        </span>
                      </>
                    ) : (
                      <strong style={{ color: "var(--text-muted)" }}>sem jogos ainda</strong>
                    )}
                  </div>
                </div>

                {fasesBarras.length > 0 ? (
                  <div className="evo-graf">
                    {fasesBarras.map((e) => (
                      <div
                        className={`evo-bar ${e.pontos === 0 ? "vazia" : ""} ${e.fase === infoEvolucao.faseAtual ? "atual" : ""}`}
                        key={e.fase}
                        title={`Semana de ${e.nomeCurto}: ${formatarPontos(e.pontos)}`}
                      >
                        <span className="evo-bar-pts">{e.pontos}</span>
                        <div className="evo-bar-track">
                          <div
                            className="evo-bar-fill"
                            style={{ height: e.pontos > 0 ? `${(e.pontos / maxPtsEvolucao) * 100}%` : "0%" }}
                          />
                        </div>
                        <span className="evo-bar-r">{e.nomeCurto}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="evo-vazio">Sem semanas registradas ainda. Faça seus palpites!</p>
                )}
              </section>
            )}

            {competicoes.length > 1 && (
              <div className="chips chips-ranking" role="tablist" aria-label="Campeonato">
                {["Todas", ...competicoes].map((c) => (
                  <button
                    key={c}
                    role="tab"
                    aria-selected={competicaoAtiva === c}
                    className={`chip ${competicaoAtiva === c ? "ativo" : ""}`}
                    onClick={() => setCompeticao(c)}
                  >
                    {c === "Todas" ? "Todos os campeonatos" : c}
                    {situacao[c]?.encerrado && <SeloChipEncerrado />}
                  </button>
                ))}
              </div>
            )}

            {faseAtual && (
              <div className="seletor-modo" role="tablist" aria-label="Tipo de ranking">
                <button
                  role="tab"
                  aria-selected={!modoRodada}
                  className={!modoRodada ? "ativo" : ""}
                  onClick={() => setModo("geral")}
                >
                  Geral
                </button>
                <button
                  role="tab"
                  aria-selected={modoRodada}
                  className={modoRodada ? "ativo" : ""}
                  onClick={() => setModo("rodada")}
                >
                  {rotuloFase}
                </button>
              </div>
            )}

            {!modoRodada && <FaixaCampeonatoEncerrado info={infoCompeticao} uid={user?.uid} />}

            {rankingExibido.length >= 3 && (
              <div className="podium">
                <div className="podium-card silver">
                  <span className="podium-posicao">2º</span>
                  <div className="podium-foto">
                    <Avatar nome={rankingExibido[1]?.nome} fotoUrl={rankingExibido[1]?.fotoUrl} size={48} />
                    <Medal size={16} color="var(--c-silver)" style={{ position: "absolute", bottom: -3, right: -3, background: "var(--bg)", borderRadius: "50%", padding: 2 }} />
                  </div>
                  <h3>{rankingExibido[1]?.nome}</h3>
                  {seloPodio(rankingExibido[1]?.uid)}
                  <span className="podium-pontos">{formatarPontos(rankingExibido[1]?.pontos)}</span>
                </div>

                <div className="podium-card gold big">
                  <span className="podium-posicao">1º</span>
                  <Crown size={26} className="podium-coroa" />
                  <div className="podium-foto">
                    <Avatar nome={rankingExibido[0]?.nome} fotoUrl={rankingExibido[0]?.fotoUrl} size={58} />
                    <Medal size={18} color="currentColor" style={{ position: "absolute", bottom: -3, right: -3, background: "var(--bg)", borderRadius: "var(--r-pill)", padding: 2, color: "var(--c-gold)" }} />
                  </div>
                  <h3>{rankingExibido[0]?.nome}</h3>
                  {seloPodio(rankingExibido[0]?.uid)}
                  <span className="podium-pontos">{formatarPontos(rankingExibido[0]?.pontos)}</span>
                </div>

                <div className="podium-card bronze">
                  <span className="podium-posicao">3º</span>
                  <div className="podium-foto">
                    <Avatar nome={rankingExibido[2]?.nome} fotoUrl={rankingExibido[2]?.fotoUrl} size={48} />
                    <Medal size={16} color="var(--c-bronze)" style={{ position: "absolute", bottom: -3, right: -3, background: "var(--bg)", borderRadius: "50%", padding: 2 }} />
                  </div>
                  <h3>{rankingExibido[2]?.nome}</h3>
                  {seloPodio(rankingExibido[2]?.uid)}
                  <span className="podium-pontos">{formatarPontos(rankingExibido[2]?.pontos)}</span>
                </div>
              </div>
            )}

            {ranking.length > 8 && (
              <>
                <div className="search-field">
                  <Search size={16} className="search-icon" />
                  <input
                    type="text"
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    placeholder="Buscar jogador pelo nome..."
                    aria-label="Buscar jogador no ranking"
                  />
                </div>
                {termoBusca && (
                  <p className="results-count">
                    {plural(rankingFiltrado.length, "resultado", "resultados")} para "{busca.trim()}"
                  </p>
                )}
              </>
            )}

            <div className="ranking-list">
              {rankingFiltrado.map((usuario) => {
                const posicao = rankingExibido.findIndex((u) => u.uid === usuario.uid) + 1;
                return (
                  <div
                    key={usuario.uid}
                    ref={usuario.uid === user?.uid ? minhaLinhaRef : undefined}
                    className={`ranking-row ${usuario.uid === user?.uid ? "minha-pos" : ""}`}
                  >
                    <div className={`rank-pos ${posicao <= 3 ? `pos-${posicao}` : ""}`}>
                      {formatarPosicao(posicao)}
                    </div>
                    <Avatar nome={usuario.nome} fotoUrl={usuario.fotoUrl} size={32} />
                    <div className="rank-name">
                      {usuario.nome}
                      {usuario.uid === user?.uid && (
                        <span style={{ color: "var(--primary)", fontSize: "var(--fs-12)", fontWeight: 700, marginLeft: 6 }}>
                          (você)
                        </span>
                      )}
                      <SeloTrofeus titulos={trofeus[usuario.uid]} />
                      {usuario.exatos > 0 && (
                        <span style={{ display: "block", fontSize: "var(--fs-12)", color: "var(--text-soft)", fontWeight: 500 }}>
                          {plural(usuario.exatos, "placar exato", "placares exatos")}
                        </span>
                      )}
                    </div>
                    <div className="rank-points">
                      {formatarPontos(usuario.pontos)}
                    </div>
                  </div>
                );
              })}
              {rankingFiltrado.length === 0 && (
                <p className="list-empty">
                  {termoBusca ? `Nenhum jogador encontrado para "${busca.trim()}".` : "Nenhum apostador encontrado."}
                </p>
              )}
            </div>

            {meusDados && !minhaLinhaVisivel && !graficoNaTela && !termoBusca && (
              <button
                className="minha-posicao-fixa"
                onClick={() => minhaLinhaRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })}
              >
                <span className="rank-pos">{formatarPosicao(minhaPosicao)}</span>
                <Avatar nome={meusDados.nome} fotoUrl={meusDados.fotoUrl} size={28} />
                <span className="rank-name">Você</span>
                <span className="rank-points">{formatarPontos(meusDados.pontos)}</span>
              </button>
            )}
          </>
        )}
      </div>
    </Layout>
  );
}