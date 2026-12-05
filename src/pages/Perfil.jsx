import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { signOut, updateProfile } from "firebase/auth";
import { ref, get, update } from "firebase/database";
import { KeyRound, LogOut, ShieldCheck, User, Save } from "lucide-react";
import { auth, database } from "../services/firebase";
import { useAuth } from "../context/AuthContext";
import Layout from "../components/Layout";
import Avatar from "../components/Avatar";
import { HistoricoTemporadas, SalaDeTrofeus } from "../components/Trofeus";
import { useTrofeus } from "../hooks/useTrofeus";
import { useTemporadas } from "../hooks/useTemporadas";
import { campanhasDoUsuario } from "../utils/trofeus";
import { fotoSegura, salvarPerfilPublico } from "../utils/perfilPublico";

export default function Perfil() {
  const { user } = useAuth();
  const trofeus = useTrofeus();
  const temporadas = useTemporadas();
  const navigate = useNavigate();

  const [perfilDb, setPerfilDb] = useState(null);
  const [role, setRole] = useState("user");
  const [nome, setNome] = useState("");
  const [fotoUrl, setFotoUrl] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    if (!user) return;
    let ativo = true;
    get(ref(database, `users/${user.uid}`))
      .then((snap) => {
        if (!ativo || !snap.exists()) return;
        const dados = snap.val();
        setPerfilDb(dados);
        setRole(dados.role || "user");
        setNome(dados.nome || user.displayName || "");
        setFotoUrl(dados.photoURL || "");
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [user]);

  const sair = async () => {
    await signOut(auth);
    navigate("/");
  };

  const salvar = async (e) => {
    e.preventDefault();
    const nomeLimpo = nome.trim();
    if (nomeLimpo.length < 2) {
      setAviso("O nome precisa ter pelo menos 2 letras.");
      return;
    }
    const fotoDigitada = fotoUrl.trim();
    const novaFoto = fotoSegura(fotoDigitada);
    if (fotoDigitada && !novaFoto) {
      setAviso("Não foi possível salvar: o link da foto precisa começar com https://");
      return;
    }
    setSalvando(true);
    setAviso("");
    try {
      if (auth.currentUser) {
        await updateProfile(auth.currentUser, {
          displayName: nomeLimpo,
          photoURL: novaFoto,
        });
      }
      await update(ref(database, `users/${user.uid}`), {
        nome: nomeLimpo,
        photoURL: novaFoto,
      });
      await salvarPerfilPublico(user.uid, { nome: nomeLimpo, photoURL: novaFoto });
      setPerfilDb((prev) => ({ ...prev, nome: nomeLimpo, photoURL: novaFoto }));
      setAviso("Perfil atualizado!");
    } catch (err) {
      console.error("Erro ao salvar perfil:", err);
      setAviso("Não foi possível salvar. Tente novamente.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Layout>
      <div style={{ display: "flex", justifyContent: "center", paddingTop: "24px" }}>
        <div className="login-card-bet" style={{ textAlign: "center" }}>
          <div style={{ marginBottom: "14px" }}>
            <Avatar nome={nome || perfilDb?.nome} fotoUrl={fotoUrl || null} size={76} />
          </div>

          <div className="login-header">
            <h1>{nome || "Jogador"}</h1>
            <p>{user?.email}</p>
          </div>

          <p style={{ display: "inline-flex", alignItems: "center", gap: "6px", margin: "0 0 18px", padding: "4px 16px", borderRadius: "999px", background: role === "admin" ? "color-mix(in srgb, var(--c-gold) 15%, transparent)" : "color-mix(in srgb, var(--c-action) 12%, transparent)", color: role === "admin" ? "var(--gold)" : "var(--primary)", fontSize: "var(--fs-12)", fontWeight: 600 }}>
            {role === "admin" ? <ShieldCheck size={14} /> : <User size={14} />}
            {role === "admin" ? "Administrador" : "Jogador"}
          </p>

          <SalaDeTrofeus titulos={user ? trofeus[user.uid] : []} />
          <HistoricoTemporadas campanhas={campanhasDoUsuario(temporadas, user?.uid)} />

          <form onSubmit={salvar} style={{ textAlign: "left", display: "flex", flexDirection: "column" }}>
            <label htmlFor="perfil-campo-1" style={{ fontSize: "var(--fs-12)", color: "var(--text-muted)", fontWeight: 500 }}>Nome</label>
            <input id="perfil-campo-1"
              type="text"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Seu nome"
              maxLength={40}
              style={{
                marginTop: 4,
                padding: "11px 12px",
                borderRadius: "var(--radius)",
                border: "1px solid var(--border)",
                background: "var(--input-bg)",
                color: "var(--text)",
                outline: "none",
              }}
            />

            <label htmlFor="perfil-campo-2" style={{ fontSize: "var(--fs-12)", marginTop: 12, color: "var(--text-muted)", fontWeight: 500 }}>
              URL da foto (opcional)
            </label>
            <input id="perfil-campo-2"
              type="url"
              value={fotoUrl}
              onChange={(e) => setFotoUrl(e.target.value)}
              placeholder="https://..."
              style={{
                marginTop: 4,
                padding: "11px 12px",
                borderRadius: "var(--radius)",
                border: "1px solid var(--border)",
                background: "var(--input-bg)",
                color: "var(--text)",
                outline: "none",
              }}
            />

            <button
              type="submit"
              className="btn-login"
              disabled={salvando}
              style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}
            >
              <Save size={16} /> {salvando ? "Salvando..." : "Salvar alterações"}
            </button>
          </form>

          {aviso && (
            <p style={{ marginTop: 10, fontSize: "var(--fs-14)", fontWeight: 600, color: aviso.startsWith("Não") ? "var(--danger)" : "var(--primary)" }}>
              {aviso}
            </p>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: 18 }}>
            <Link to="/alterar-senha" className="btn-login" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", background: "var(--input-bg)", color: "var(--text)", textDecoration: "none", border: "1px solid var(--border)" }}>
              <KeyRound size={16} /> Alterar senha
            </Link>
            <button className="btn-login" onClick={sair} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}>
              <LogOut size={16} /> Sair da conta
            </button>
          </div>
        </div>
      </div>
    </Layout>
  );
}