import { Medal, Trophy } from "lucide-react";
import { formatarPontos, formatarPosicao } from "../utils/texto";

function rotulo(t) {
  return `${t.atual ? "Atual campeão" : "Campeão"} — ${t.nome}${t.dividido ? " (título dividido)" : ""}`;
}

// Selo compacto para linhas de ranking: taça + quantidade e o título atual.
export function SeloTrofeus({ titulos = [] }) {
  if (!titulos.length) return null;
  const atuais = titulos.filter((t) => t.atual);
  const descricao = titulos.map(rotulo).join("\n");
  return (
    <span className="selo-trofeus" title={descricao} aria-label={descricao}>
      <span className="selo-trofeus-taca">
        <Trophy size={13} aria-hidden="true" />
        {titulos.length > 1 && <span className="num">{titulos.length}</span>}
      </span>
      {atuais.length > 0 && (
        <span className="selo-atual">Atual campeão · {atuais.map((t) => t.competicao).join(", ")}</span>
      )}
    </span>
  );
}

// Sala de troféus completa (perfil).
export function SalaDeTrofeus({ titulos = [] }) {
  return (
    <section className="sala-trofeus" aria-label="Sala de troféus">
      <h2 className="linha-icone"><Trophy size={16} /> Sala de troféus</h2>
      {titulos.length === 0 ? (
        <p className="sala-trofeus-vazia">Nenhum título ainda. Seja o campeão de um campeonato para ganhar sua taça!</p>
      ) : (
        <ul>
          {titulos.map((t) => (
            <li key={t.id} className={t.atual ? "atual" : ""}>
              <Trophy size={22} aria-hidden="true" />
              <div>
                <strong>{t.nome}</strong>
                <span>
                  {t.atual ? "Atual campeão" : "Campeão"}
                  {t.dividido ? " · título dividido" : ""}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// Histórico do usuário nas temporadas encerradas (perfil).
export function HistoricoTemporadas({ campanhas = [] }) {
  if (!campanhas.length) return null;
  return (
    <section className="campanhas" aria-label="Suas temporadas">
      <h2 className="linha-icone"><Medal size={16} /> Suas temporadas</h2>
      <ul>
        {campanhas.map((c) => (
          <li key={c.id} className={c.campeao ? "campea" : ""}>
            <div>
              <strong>{c.nome}</strong>
              <br />
              <span>{c.campeao ? "Campeão" : `${formatarPosicao(c.posicao)} de ${c.total}`}</span>
            </div>
            <strong className="num">{formatarPontos(c.pontos)}</strong>
          </li>
        ))}
      </ul>
    </section>
  );
}
