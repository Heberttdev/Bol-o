import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ref, onValue } from "firebase/database";
import { Archive, ChevronDown, Crown, ListChecks, Loader2, Medal, Trophy } from "lucide-react";
import Layout from "../components/Layout";
import Loading from "../components/Loading";
import Card from "../components/ui/Card";
import RankRow from "../components/ui/RankRow";
import Button from "../components/ui/Button";
import { database } from "../services/firebase";
import { carregarMeusPalpitesArquivados } from "../services/temporadas";
import { useAuth } from "../context/AuthContext";
import { anoDaTemporada, idsDosTitulosAtuais, rankingDaTemporada } from "../utils/trofeus";
import { calcularPontuacao } from "../utils/calcularPontuacao";
import { nomeCurtoDaFase, ordenarFases } from "../utils/fases";
import { formatarDataJogo } from "../utils/formatarData";
import { formatarPontos, formatarPosicao, plural } from "../utils/texto";

const TOPO = 10;

function MeusPalpitesArquivados({ temporada, uid }) {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    let ativo = true;
    carregarMeusPalpitesArquivados(temporada.id, uid).then(
      (d) => ativo && setDados(d),
      (e) => {
        console.error("Erro ao carregar palpites arquivados:", e);
        if (ativo) setErro(true);
      }
    );
    return () => {
      ativo = false;
    };
  }, [temporada.id, uid]);

  if (erro) return <p className="temporada-meta">Não foi possível carregar seus palpites desta temporada.</p>;
  if (!dados) {
    return (
      <p className="linha-icone temporada-meta">
        <Loader2 size={14} className="spin" /> Carregando seus palpites...
      </p>
    );
  }

  const jogos = Object.entries(dados.jogos).map(([id, j]) => ({ id, ...j }));
  const comPalpite = jogos.filter((j) => dados.meus[j.id]);
  if (!comPalpite.length) return <p className="temporada-meta">Você não palpitou nesta temporada.</p>;

  const fases = ordenarFases(comPalpite).reverse();
  return (
    <div className="arquivo-palpites">
      {fases.map((fase) => {
        const daFase = comPalpite.filter((j) => j.fase === fase).sort((a, b) => new Date(a.data) - new Date(b.data));
        const pontos = daFase.reduce((s, j) => s + calcularPontuacao(dados.meus[j.id], dados.resultados[j.id]), 0);
        return (
          <details key={fase} className="arquivo-rodada">
            <summary>
              <span>{nomeCurtoDaFase(fase)}</span>
              <span className="num">{formatarPontos(pontos)}</span>
            </summary>
            <ul>
              {daFase.map((j) => {
                const p = dados.meus[j.id];
                const r = dados.resultados[j.id];
                const pts = calcularPontuacao(p, r);
                return (
                  <li key={j.id}>
                    <span className="arquivo-jogo">
                      {j.casa} <strong className="num">{r ? `${r.casa} × ${r.fora}` : "×"}</strong> {j.fora}
                      <small>{formatarDataJogo(j.data)}</small>
                    </span>
                    <span className="arquivo-palpite num">
                      {p.casa} × {p.fora}
                      <strong className={pts >= 10 ? "exato" : pts > 0 ? "acerto" : ""}>+{pts}</strong>
                    </span>
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
    </div>
  );
}

function CartaoTemporada({ t, atual, uid }) {
  const [completo, setCompleto] = useState(false);
  const [verPalpites, setVerPalpites] = useState(false);
  const ranking = rankingDaTemporada(t);
  const ids = new Set(Array.isArray(t.campeoes) ? t.campeoes : Object.values(t.campeoes || {}));
  const campeoes = ids.size ? ranking.filter((r) => ids.has(r.uid)) : ranking.slice(0, 1);
  const minhaPos = ranking.findIndex((r) => r.uid === uid);
  const eu = minhaPos >= 0 ? ranking[minhaPos] : null;
  const exibidos = completo ? ranking : ranking.slice(0, TOPO);
  const arquivada = Boolean(t.removidoDoAtivoEm);

  return (
    <Card as="article" className="temporada-card">
      <h3 className="linha-icone temporada-titulo">
        <Trophy size={18} className="temporada-taca" aria-hidden="true" /> {t.nome}
        {atual && <span className="selo-atual">Atual campeão</span>}
      </h3>
      {campeoes.length > 0 && (
        <p className="temporada-campeao linha-icone">
          <Crown size={16} /> {campeoes.length > 1 ? "Campeões" : "Campeão"}: {campeoes.map((c) => c.nome).join(", ")} ·{" "}
          {formatarPontos(campeoes[0].pontos)}
        </p>
      )}
      <p className="temporada-meta">
        {plural(t.totalJogos || 0, "jogo", "jogos")} · {plural(ranking.length, "participante", "participantes")}
        {t.arquivadoEm ? ` · encerrada em ${new Date(t.arquivadoEm).toLocaleDateString("pt-BR")}` : ""}
      </p>

      {eu && (
        <div className={`minha-campanha${ids.has(uid) ? " campea" : ""}`}>
          <Medal size={18} aria-hidden="true" />
          <span>
            Sua campanha: <strong>{formatarPosicao(minhaPos + 1)}</strong> de {ranking.length} ·{" "}
            <strong className="num">{formatarPontos(eu.pontos)}</strong>
            {eu.exatos ? ` · ${plural(eu.exatos, "placar exato", "placares exatos")}` : ""}
          </span>
        </div>
      )}

      <div>
        {exibidos.map((r, i) => (
          <RankRow
            key={r.uid}
            posicao={formatarPosicao(i + 1)}
            nome={r.nome}
            fotoUrl={r.photoURL || null}
            pontos={formatarPontos(r.pontos)}
            eu={r.uid === uid}
          />
        ))}
      </div>

      <div className="temporada-acoes">
        {ranking.length > TOPO && (
          <Button variant="ghost" icone={<ChevronDown size={16} className={completo ? "girado" : ""} />} onClick={() => setCompleto((v) => !v)}>
            {completo ? "Mostrar só o top 10" : `Classificação completa (${ranking.length})`}
          </Button>
        )}
        {eu &&
          (arquivada ? (
            <Button variant="ghost" icone={<ListChecks size={16} />} onClick={() => setVerPalpites((v) => !v)} aria-expanded={verPalpites}>
              {verPalpites ? "Esconder meus palpites" : "Meus palpites"}
            </Button>
          ) : (
            <Link to="/palpites" className="temporada-link">
              <ListChecks size={16} /> Meus palpites
            </Link>
          ))}
      </div>

      {verPalpites && <MeusPalpitesArquivados temporada={t} uid={uid} />}
    </Card>
  );
}

export default function Temporadas() {
  const { user } = useAuth();
  const [temporadas, setTemporadas] = useState(null);
  const [atuais, setAtuais] = useState(() => new Set());

  useEffect(() => {
    return onValue(
      ref(database, "temporadas"),
      (snap) => {
        const dados = snap.val() || {};
        setAtuais(idsDosTitulosAtuais(dados));
        setTemporadas(Object.values(dados).filter((t) => t?.id));
      },
      (err) => {
        console.error("Erro ao carregar temporadas:", err);
        setTemporadas([]);
      }
    );
  }, []);

  if (temporadas === null) return <Loading />;

  // Agrupa pelo ano de início (Champions 2026/27 fica com 2026), mais recente primeiro.
  const porAno = {};
  temporadas.forEach((t) => {
    const ano = anoDaTemporada(t.id) ?? new Date(t.arquivadoEm || 0).getFullYear();
    (porAno[ano] ||= []).push(t);
  });
  const anos = Object.keys(porAno).sort((a, b) => b - a);

  return (
    <Layout>
      <div className="dashboard-container">
        <div className="dash-header">
          <div>
            <h2 className="linha-icone"><Archive size={22} /> Temporadas</h2>
            <p>Campeões, classificação final e seus palpites de cada campeonato encerrado</p>
          </div>
        </div>

        {anos.length === 0 ? (
          <Card className="bolao-vazio">
            <Archive size={32} aria-hidden="true" />
            <p>Nenhum campeonato finalizado ainda.</p>
          </Card>
        ) : (
          anos.map((ano) => (
            <section key={ano} className="temporada-ano" aria-label={`Temporada ${ano}`}>
              <h3 className="secao-rotulo">Temporada {ano}</h3>
              <div className="lista-boloes">
                {porAno[ano]
                  .sort((a, b) => (b.arquivadoEm || 0) - (a.arquivadoEm || 0))
                  .map((t) => (
                    <CartaoTemporada key={t.id} t={t} atual={atuais.has(t.id)} uid={user?.uid} />
                  ))}
              </div>
            </section>
          ))
        )}
      </div>
    </Layout>
  );
}
