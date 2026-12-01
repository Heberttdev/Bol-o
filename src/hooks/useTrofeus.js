import { useEffect, useState } from "react";
import { ref, onValue } from "firebase/database";
import { database } from "../services/firebase";
import { trofeusPorUsuario } from "../utils/trofeus";

export function useTrofeus() {
  const [trofeus, setTrofeus] = useState({});

  useEffect(() => {
    return onValue(
      ref(database, "temporadas"),
      (snap) => setTrofeus(trofeusPorUsuario(snap.val() || {})),
      (err) => console.error("Erro ao carregar troféus:", err)
    );
  }, []);

  return trofeus;
}
