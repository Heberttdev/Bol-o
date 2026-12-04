import { useEffect, useState } from "react";
import { ref, onValue } from "firebase/database";
import { database } from "../services/firebase";

// Temporadas finalizadas no Admin (campeão oficial e classificação final).
export function useTemporadas() {
  const [temporadas, setTemporadas] = useState({});

  useEffect(() => {
    return onValue(
      ref(database, "temporadas"),
      (snap) => setTemporadas(snap.val() || {}),
      (err) => console.error("Erro ao carregar temporadas:", err)
    );
  }, []);

  return temporadas;
}
