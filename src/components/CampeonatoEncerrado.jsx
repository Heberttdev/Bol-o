import { Link } from "react-router-dom";
import { ArrowRight, Crown, Trophy } from "lucide-react";
import { formatarPontos } from "../utils/texto";

// Faixa de campeonato encerrado: nome da temporada, campeão e link para Temporadas.
export function FaixaCampeonatoEncerrado({ info, uid }) {
  if (!info?.encerrado) return null;
  const { nome, campeoes } = info;
  const souCampeao = campeoes.some((c) => c.uid === uid);
  return (
    <section className="faixa-encerrado" aria-label={`${nome} encerrado`}>
      <Trophy size={28} className="faixa-encerrado-taca" aria-hidden="true" />
      <div className="faixa-encerrado-texto">
        <span className="faixa-encerrado-rotulo">{nome} · encerrado</span>
        {campeoes.length > 0 ? (
          <strong className="linha-icone">
            <Crown size={16} aria-hidden="true" />
            {souCampeao ? "Você é o campeão!" : `${campeoes.length > 1 ? "Campeões" : "Campeão"}: ${campeoes.map((c) => c.nome).join(", ")}`}
            <span className="faixa-encerrado-pts num">{formatarPontos(campeoes[0].pontos)}</span>
          </strong>
        ) : (
          <strong>Classificação final</strong>
        )}
      </div>
      <Link to="/temporadas" className="faixa-encerrado-link">
        Temporadas <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </section>
  );
}

// Selo do chip de campeonato encerrado.
export function SeloChipEncerrado() {
  return (
    <span className="chip-selo-encerrado" title="Campeonato encerrado">
      <Trophy size={12} aria-hidden="true" />
      <span className="sr-only">(encerrado)</span>
    </span>
  );
}
