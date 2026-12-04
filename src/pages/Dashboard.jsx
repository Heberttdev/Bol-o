import { useAuth } from "../context/AuthContext";
import { useReady } from "../context/ReadyContext";
import Layout from "../components/Layout";
import { useEffect, useState, useRef } from "react";
import { ref, onValue } from "firebase/database";
import { database } from "../services/firebase";
import { escutarPalpitesDoRanking } from "../services/palpites";
import { DURACAO_JOGO_MS, jogoTravado } from "../utils/jogo";
import { calcularPontuacao } from "../utils/calcularPontuacao";
import { Navigate, useNavigate, Link } from "react-router-dom";
import { getEscudo } from "../utils/escudos";
import { montarEvolucao } from "../utils/evolucao";
import { plural, formatarPosicao, formatarPontos } from "../utils/texto";
import { formatarDataJogo, horaJogo, ehHoje } from "../utils/formatarData";
import { Trophy, Medal, Ticket, Check, Crown } from "lucide-react";
import { situacaoDosCampeonatos } from "../utils/temporada";
import { campeoesRecentes } from "../utils/trofeus";
import Loading from "../components/Loading";
import Button from "../components/ui/Button";
import ListRow from "../components/ui/ListRow";
import RankRow from "../components/ui/RankRow";
import StatusChip from "../components/StatusChip";
import Skeleton from "../components/Skeleton";

function EscudoTime({ nome, size = 22 }) {
  const url = getEscudo(nome);
  return url
    ? <img src={url} alt="" width={size} height={size} loading="lazy" decoding="async" style={{ objectFit: "contain", verticalAlign: "middle" }} />
    : <span style={{ fontSize: size * 0.7 }} aria-hidden="true">🏳️</span>;
}

const SETE_DIAS_MS = 7 * 24 * 60 * 60 * 1000;

// Encerrado: tem resultado ou já passou 2h do início (mesma regra de Jogos.jsx).
function jaEncerrou(jogo, res, agora) {
  if (res) return true;
  if (!jogo.data) return false;
  return agora >= new Date(jogo.data).getTime() + DURACAO_JOGO_MS;
}

function statusDoJogo(jogo, bet, res, agora) {
  if (bet) return { tipo: "salvo", texto: `Salvo ${bet.casa} × ${bet.fora}` };
  const comecou = new Date(jogo.data).getTime() <= agora;
  if (res) return { tipo: "fechado", texto: "Fechado" };
  if (comecou) return { tipo: "aovivo", texto: "Ao vivo" };
  if (jogoTravado(jogo, agora)) return { tipo: "fechado", texto: "Fechado" };
  return { tipo: "pendente", texto: "Pendente" };
}

export default function Dashboard() {
  const { user, loading } = useAuth();
  const { marcarComoPronto } = useReady();
  const navigate = useNavigate();

  const [dadosUsuario, setDadosUsuario] = useState(null);
  const [pontuacao, setPontuacao] = useState(0);
  const [totalPalpites, setTotalPalpites] = useState(0);
  const [posicao, setPosicao] = useState("-");
  const [topRanking, setTopRanking] = useState([]);
  const [userRow, setUserRow] = useState(null);
  const [meta, setMeta] = useState(null);
  const [jogosHoje, setJogosHoje] = useState([]);
  const [proximos, setProximos] = useState([]);
  const [pendentesCount, setPendentesCount] = useState(0);
  const [abertosTotal, setAbertosTotal] = useState(0);
  const [proximoPalpite, setProximoPalpite] = useState(null);
  const [infoEvolucao, setInfoEvolucao] = useState(null);
  const [convitesPendentes, setConvitesPendentes] = useState(0);
  const [carregando, setCarregando] = useState(true);
  const [encerrados, setEncerrados] = useState([]);

  const snapshotData = useRef({ users: {}, bets: {}, resultados: {}, jogos: {}, temporadas: {} });

  useEffect(() => {
    if (!user) return;

    let initialCount = 0;
    const processarDashboard = () => {
      const { users, bets, resultados, jogos: jogosObj, temporadas } = snapshotData.current;
      const jogosList = Object.entries(jogosObj || {}).map(([id, j]) => ({ id, ...j }));
      const agora = Date.now();

      const betsDoUsuario = bets[user.uid] || {};

      const comData = jogosList.filter((j) => j?.data && !Number.isNaN(new Date(j.data).getTime()));
      const futuros = comData
        .filter((j) => new Date(j.data).getTime() >= agora)
        .sort((a, b) => new Date(a.data) - new Date(b.data));

      // Jogos de hoje ainda não encerrados, com status do palpite.
      const hoje = comData
        .filter((j) => ehHoje(j.data) && !jaEncerrou(j, resultados[j.id], agora))
        .sort((a, b) => new Date(a.data) - new Date(b.data))
        .map((j) => ({ ...j, status: statusDoJogo(j, betsDoUsuario[j.id], resultados[j.id], agora) }));
      setJogosHoje(hoje);

      setProximos(
        futuros.slice(0, 3).map((j) => ({
          ...j,
          status: statusDoJogo(j, betsDoUsuario[j.id], resultados[j.id], agora),
        }))
      );

      setProximoPalpite(futuros.find((jogo) => !betsDoUsuario[jogo.id]) || null);
      // Abertos sem palpite (mesma regra de prazo). O chip conta só os próximos 7 dias.
      const abertosSemPalpite = futuros.filter((j) => {
        return !betsDoUsuario[j.id] && !resultados[j.id] && !jogoTravado(j, agora);
      });
      setPendentesCount(
        abertosSemPalpite.filter((j) => new Date(j.data).getTime() <= agora + SETE_DIAS_MS).length
      );
      setAbertosTotal(abertosSemPalpite.length);

      // Ranking completo (mesma regra de pontuação — não alterada).
      const listaRanking = [];
      Object.keys(users).forEach((uid) => {
        let pontos = 0;
        let exatos = 0;
        const betsUsuario = bets[uid] || {};
        Object.keys(betsUsuario).forEach((jogoId) => {
          const pts = calcularPontuacao(betsUsuario[jogoId], resultados[jogoId]);
          pontos += pts;
          if (pts >= 10) exatos += 1;
        });
        listaRanking.push({ uid, nome: users[uid]?.nome || "Jogador", fotoUrl: users[uid]?.photoURL || null, pontos, exatos });
        if (uid === user.uid) {
          setDadosUsuario(users[uid]);
          setPontuacao(pontos);
          setTotalPalpites(Object.keys(betsUsuario).length);
        }
      });

      listaRanking.sort((a, b) => b.pontos - a.pontos || b.exatos - a.exatos || a.nome.localeCompare(b.nome));
      setTopRanking(listaRanking.slice(0, 3));

      const indice = listaRanking.findIndex((item) => item.uid === user.uid);
      const pos = indice >= 0 ? indice + 1 : null;
      setPosicao(pos || "-");

      const eu = indice >= 0 ? listaRanking[indice] : null;
      setUserRow(eu ? { ...eu, pos } : null);

      // Meta: distância para a próxima posição relevante.
      const meusPontos = eu ? eu.pontos : 0;
      if (listaRanking.length <= 1) {
        setMeta({ tipo: "sozinho" });
      } else if (pos === 1) {
        setMeta({ tipo: "lidera", valor: meusPontos - (listaRanking[1]?.pontos || 0) });
      } else if (pos && pos <= 3) {
        setMeta({ tipo: "podio", n: pos });
      } else {
        const terceiro = listaRanking[2]?.pontos || 0;
        setMeta({ tipo: "rumo", valor: Math.max(terceiro - meusPontos, 0) });
      }

      // Campeonatos encerrados ainda no ranking ativo: destaque dos campeões até a virada de temporada.
      const situacao = situacaoDosCampeonatos({ jogos: jogosObj, resultados, bets, perfis: users, temporadas });
      // Depois de "Tirar do ranking", os campeões seguem em destaque por algumas semanas.
      const ativos = Object.values(situacao).filter((s) => s.encerrado && s.campeoes.length > 0);
      const nomesAtivos = new Set(ativos.map((s) => s.nome));
      const recentes = campeoesRecentes(temporadas, agora).filter((t) => !nomesAtivos.has(t.nome));
      setEncerrados([...ativos, ...recentes]);

      setInfoEvolucao(
        montarEvolucao({ users, bets, resultados, jogos: jogosList, uid: user.uid })
      );

      initialCount++;
      if (initialCount >= 5) {
        setCarregando(false);
        marcarComoPronto();
      }
    };

    const refs = ["perfisPublicos", "resultados", "jogos", "temporadas"];
    const chaves = ["users", "resultados", "jogos", "temporadas"];
    const unsubs = refs.map((caminho, i) =>
      onValue(
        ref(database, caminho),
        (snap) => {
          snapshotData.current[chaves[i]] = snap.val() || {};
          processarDashboard();
        },
        (err) => console.error(`Erro ao carregar ${caminho} no dashboard:`, err)
      )
    );
    unsubs.push(
      escutarPalpitesDoRanking(
        user.uid,
        (bets) => {
          snapshotData.current.bets = bets;
          processarDashboard();
        },
        (err) => console.error("Erro ao carregar palpites no dashboard:", err)
      )
    );

    return () => unsubs.forEach((u) => u());
  }, [user, marcarComoPronto]);

  useEffect(() => {
    if (!user) return;
    let unsubs = [];
    const unsubIndex = onValue(ref(database, `participantesBolao/${user.uid}`), (snap) => {
      unsubs.forEach((u) => u());
      unsubs = [];
      const ids = snap.exists() ? Object.keys(snap.val()) : [];
      if (ids.length === 0) {
        setConvitesPendentes(0);
        return;
      }
      const estado = {};
      ids.forEach((id) => {
        const unsub = onValue(ref(database, `boloesEspeciais/${id}`), (s) => {
          const b = s.val();
          estado[id] = b && b.status !== "encerrado" && !(b.respostas && b.respostas[user.uid]) ? 1 : 0;
          setConvitesPendentes(Object.values(estado).reduce((a, c) => a + c, 0));
        });
        unsubs.push(unsub);
      });
    });
    return () => {
      unsubIndex();
      unsubs.forEach((u) => u());
    };
  }, [user]);

  if (loading) return <Loading />;
  if (!user) return <Navigate to="/" />;

  const corMedalha = (i) => (i === 0 ? "var(--c-gold)" : i === 1 ? "var(--c-silver)" : "var(--c-bronze)");
  const nome = dadosUsuario?.nome?.split(" ")[0] || user.displayName?.split(" ")[0] || "Jogador";
  const usuarioNoTop3 = topRanking.some((r) => r.uid === user.uid);

  const listaExibida = jogosHoje.length > 0 ? jogosHoje : proximos;
  const tituloLista = jogosHoje.length > 0 ? "Hoje" : "A seguir";
  const palpitadosHoje = jogosHoje.filter((j) => j.status.tipo === "salvo").length;

  const faseAnterior = infoEvolucao?.faseAnterior;
  const ptsAnterior = faseAnterior
    ? infoEvolucao?.evolucao?.find((e) => e.fase === faseAnterior)?.pontos ?? 0
    : null;

  const irParaJogo = (id) => navigate(`/jogos?jogo=${id}`);

  return (
    <Layout>
      <div className="dashboard-container">

        <header className="dash-saudacao">
          <p className="dash-ola">Olá, {nome}</p>
          {carregando ? (
            <Skeleton h={34} mb={0} />
          ) : (
            <h1 className="dash-meta">
              {meta?.tipo === "rumo" && meta.valor > 0 && (
                <>Você está a <span className="num meta-gold">{formatarPontos(meta.valor)}</span> do pódio</>
              )}
              {meta?.tipo === "rumo" && meta.valor <= 0 && <>Você está à beira do pódio</>}
              {meta?.tipo === "podio" && <>Você está em {formatarPosicao(meta.n)} — segure a posição</>}
              {meta?.tipo === "lidera" && meta.valor > 0 && (
                <>Você lidera por <span className="num">{formatarPontos(meta.valor)}</span></>
              )}
              {meta?.tipo === "lidera" && meta.valor <= 0 && <>Você lidera o bolão</>}
              {meta?.tipo === "sozinho" && <>Faça seus palpites e entre no ranking</>}
            </h1>
          )}
        </header>

        {carregando ? (
          <Skeleton h={140} mb={20} />
        ) : proximoPalpite ? (
          <section className="action-hero">
            {pendentesCount > 0 && (
              <span className="badge green">
                {plural(pendentesCount, "pendente", "pendentes")} esta semana
              </span>
            )}
            <h2 className="hero-times">
              <EscudoTime nome={proximoPalpite.casa} size={28} /> {proximoPalpite.casa}
              <span className="vs">×</span>
              <EscudoTime nome={proximoPalpite.fora} size={28} /> {proximoPalpite.fora}
            </h2>
            <p className="hero-meta">
              {proximoPalpite.fase} · {formatarDataJogo(proximoPalpite.data)}
            </p>
            <Button bloco className="hero-cta" onClick={() => irParaJogo(proximoPalpite.id)}>
              Dar meu palpite
            </Button>
            {abertosTotal > pendentesCount && (
              <Link to="/jogos" className="hero-link-abertos">
                Ver todos os jogos abertos ({abertosTotal})
              </Link>
            )}
          </section>
        ) : (
          <p className="tudo-palpitado"><Check size={16} /> Tudo palpitado</p>
        )}

        {!carregando && encerrados.length > 0 && (
          <section className="dash-bloco" aria-label="Campeões dos campeonatos encerrados">
            <div className="bloco-head">
              <h2 className="secao-rotulo"><Crown size={15} /> Campeões da temporada</h2>
              <Link to="/temporadas" className="ver-todos">Ver classificação</Link>
            </div>
            <div className="campeoes-lista">
              {encerrados.map((s) => {
                const souCampeao = s.campeoes.some((c) => c.uid === user.uid);
                return (
                  <ListRow key={s.nome} onClick={() => navigate("/temporadas")} className="campeao-linha">
                    <Trophy size={20} className="campeao-taca" aria-hidden="true" />
                    <span className="list-times">
                      <span>{s.nome}</span>
                      <span className="campeao-nome">
                        {souCampeao ? "Você é o campeão!" : s.campeoes.map((c) => c.nome).join(", ")}
                      </span>
                    </span>
                    <span className="num secao-resumo">{formatarPontos(s.campeoes[0].pontos)}</span>
                  </ListRow>
                );
              })}
            </div>
          </section>
        )}

        <section className="dash-bloco">
          <div className="bloco-head">
            <h2 className="secao-rotulo">{tituloLista}</h2>
            {jogosHoje.length > 0 && !carregando && (
              <span className="secao-resumo">
                {plural(jogosHoje.length, "jogo", "jogos")} · {palpitadosHoje} de {jogosHoje.length} palpitados
              </span>
            )}
          </div>
          {carregando ? (
            <>
              <Skeleton h={64} /><Skeleton h={64} /><Skeleton h={64} mb={0} />
            </>
          ) : listaExibida.length === 0 ? (
            <p className="vazio">Nenhum jogo agendado.</p>
          ) : (
            listaExibida.map((jogo) => (
              <ListRow key={jogo.id} onClick={() => irParaJogo(jogo.id)}>
                <span className="list-hora num">{horaJogo(jogo.data)}</span>
                <span className="list-times">
                  <EscudoTime nome={jogo.casa} size={20} /> {jogo.casa}
                  <span className="vs">×</span>
                  <EscudoTime nome={jogo.fora} size={20} /> {jogo.fora}
                </span>
                <StatusChip tipo={jogo.status.tipo} texto={jogo.status.texto} />
              </ListRow>
            ))
          )}
        </section>

        <dl className="dash-resumo">
          <div>
            <dd className="num">{carregando ? "–" : pontuacao}</dd>
            <dt>Pontos</dt>
          </div>
          <div>
            <dd className="num">{carregando ? "–" : formatarPosicao(posicao)}</dd>
            <dt>Posição</dt>
          </div>
          <div>
            <dd className="num">{carregando ? "–" : totalPalpites}</dd>
            <dt>Palpites</dt>
          </div>
        </dl>

        <section className="dash-bloco">
          <div className="bloco-head">
            <h2 className="secao-rotulo"><Trophy size={15} /> Classificação</h2>
            <Link to="/ranking" className="ver-todos">Ver todos</Link>
          </div>
          {carregando ? (
            <>
              <Skeleton h={44} /><Skeleton h={44} /><Skeleton h={44} /><Skeleton h={44} mb={0} />
            </>
          ) : (
            <>
              {topRanking.map((item, i) => (
                <RankRow
                  key={item.uid}
                  posicao={<Medal size={18} color="currentColor" style={{ color: corMedalha(i) }} />}
                  nome={item.nome}
                  fotoUrl={item.fotoUrl}
                  pontos={item.pontos}
                  eu={item.uid === user.uid}
                />
              ))}
              {!usuarioNoTop3 && userRow && (
                <>
                  <div className="rank-sep" aria-hidden="true">···</div>
                  <RankRow
                    posicao={formatarPosicao(userRow.pos)}
                    nome={userRow.nome}
                    fotoUrl={userRow.fotoUrl}
                    pontos={userRow.pontos}
                    eu
                    sufixo=" (você)"
                  />
                </>
              )}
              {faseAnterior && infoEvolucao?.posAnterior != null && (
                <p className="rank-semana-passada">
                  Semana passada: {formatarPosicao(infoEvolucao.posAnterior)} lugar · {ptsAnterior > 0 ? "+" : ""}{formatarPontos(ptsAnterior)}
                </p>
              )}
            </>
          )}
        </section>

        <ListRow
          onClick={() => navigate("/boloes-especiais")}
          icone={<Ticket size={22} className="icone-acao" />}
          titulo="Bolões entre amigos"
          subtitulo={convitesPendentes > 0 ? `${plural(convitesPendentes, "convite aguardando", "convites aguardando")} você` : "Veja os bolões para os quais você foi convidado"}
          badge={convitesPendentes}
        />

      </div>
    </Layout>
  );
}
