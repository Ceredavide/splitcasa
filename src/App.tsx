import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { hasSupabaseConfig, supabase } from "./supabase";

const pages = ["Dashboard", "Spese", "Rimborsi", "Saldi", "Casa"] as const;

const summaryCards = [
  { label: "Totale spese mese", value: "0.00", tone: "neutral" },
  { label: "Il tuo saldo", value: "0.00", tone: "good" },
  { label: "Rimborsi registrati", value: "0", tone: "neutral" },
  { label: "Stato mese", value: "Aperto", tone: "warn" },
] as const;

const pageCards = [
  {
    title: "Spese",
    text: "Qui comparira il registro delle spese di questo mese.",
  },
  {
    title: "Rimborsi",
    text: "Qui si vedranno i rimborsi registrati tra coinquilini.",
  },
  {
    title: "Saldi",
    text: "Qui ogni persona vedra se deve pagare o ricevere.",
  },
  {
    title: "Casa",
    text: "Qui il responsabile gestira coinquilini, inviti e chiusura del mese.",
  },
] as const;

type Apartment = {
  id: string;
  name: string;
  currency: string;
};

const currencyOptions = ["CHF", "EUR", "USD", "GBP"] as const;

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoadingSession, setIsLoadingSession] = useState(true);

  const [apartment, setApartment] = useState<Apartment | null>(null);
  const [isLoadingApartment, setIsLoadingApartment] = useState(false);
  const [apartmentLoadError, setApartmentLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) {
      setIsLoadingSession(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setIsLoadingSession(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setIsLoadingSession(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const loadApartment = useCallback(async () => {
    if (!supabase || !session) {
      setApartment(null);
      return;
    }

    setIsLoadingApartment(true);
    setApartmentLoadError(null);

    const { data, error } = await supabase
      .from("apartments")
      .select("id, name, currency")
      .limit(1)
      .maybeSingle();

    setIsLoadingApartment(false);

    if (error) {
      setApartmentLoadError(
        "Non sono riuscito a leggere il tuo appartamento. Ricarica la pagina o riprova tra poco.",
      );
      return;
    }

    setApartment(data ?? null);
  }, [session]);

  useEffect(() => {
    if (!session) {
      setApartment(null);
      return;
    }
    void loadApartment();
  }, [session, loadApartment]);

  if (!hasSupabaseConfig) {
    return (
      <main className="auth-shell">
        <section className="auth-card" aria-labelledby="config-title">
          <div className="brand auth-brand">
            <div className="mark">S</div>
            <span>SplitCasa</span>
          </div>
          <h1 id="config-title">Backend non collegato</h1>
          <p className="lead">
            Mancano le impostazioni locali per collegare Supabase. Quando saranno presenti,
            qui apparira la schermata di accesso.
          </p>
        </section>
      </main>
    );
  }

  if (isLoadingSession) {
    return <Splash message="Controllo se sei gia dentro..." />;
  }

  if (!session) {
    return <AuthPage />;
  }

  if (isLoadingApartment) {
    return <Splash message="Sto preparando casa..." />;
  }

  if (apartmentLoadError) {
    return (
      <main className="auth-shell">
        <section className="auth-card" aria-labelledby="apt-error-title">
          <div className="brand auth-brand">
            <div className="mark">S</div>
            <span>SplitCasa</span>
          </div>
          <h1 id="apt-error-title">Qualcosa non ha funzionato</h1>
          <p className="lead">{apartmentLoadError}</p>
          <button
            className="button primary auth-submit"
            onClick={() => void loadApartment()}
            type="button"
          >
            Riprova
          </button>
        </section>
      </main>
    );
  }

  if (!apartment) {
    return (
      <CreateApartmentPage
        userEmail={session.user.email ?? ""}
        onCreated={(created) => setApartment(created)}
      />
    );
  }

  return <Dashboard apartment={apartment} session={session} />;
}

function Splash({ message }: { message: string }) {
  return (
    <main className="auth-shell">
      <section className="auth-card" aria-live="polite">
        <div className="brand auth-brand">
          <div className="mark">S</div>
          <span>SplitCasa</span>
        </div>
        <p className="lead">{message}</p>
      </section>
    </main>
  );
}

function Dashboard({ apartment, session }: { apartment: Apartment; session: Session }) {
  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand">
          <div className="mark">S</div>
          <span>SplitCasa</span>
        </div>
        <div className="user">
          {session.user.email}
          <br />
          <button
            className="link-button"
            onClick={() => void supabase?.auth.signOut()}
            type="button"
          >
            Esci
          </button>
        </div>
      </header>

      <nav className="tabs" aria-label="Navigazione principale">
        {pages.map((page, index) => (
          <button className={`tab ${index === 0 ? "active" : ""}`} key={page} type="button">
            {page}
          </button>
        ))}
      </nav>

      <section className="layout" aria-label="Dashboard del mese">
        <div>
          <div className="panel">
            <div className="month">{apartment.name} - mese corrente</div>
            <h1>Conti di casa chiari, divisi in pagine semplici.</h1>
            <p className="lead">
              Benvenuto in <strong>{apartment.name}</strong>. Da qui potrai aggiungere le
              prime spese, registrare rimborsi e vedere i saldi. Valuta: {apartment.currency}.
            </p>

            <div className="actions">
              <button className="button primary" type="button" disabled>
                + Aggiungi spesa
              </button>
              <button className="button secondary" type="button" disabled>
                Registra rimborso
              </button>
            </div>

            <div className="stats">
              {summaryCards.map((card) => {
                const isMoney =
                  card.label === "Totale spese mese" || card.label === "Il tuo saldo";
                return (
                  <article className="card" key={card.label}>
                    <div className="label">{card.label}</div>
                    <div className={`value ${card.tone}`}>
                      {isMoney ? `${apartment.currency} ${card.value}` : card.value}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>

          <section className="pages" aria-label="Pagine previste">
            <h2>Pagine principali</h2>
            <div className="page-grid">
              {pageCards.map((page) => (
                <article className="page-card" key={page.title}>
                  <span className="badge">{page.title}</span>
                  <strong>{page.title}</strong>
                  <p>{page.text}</p>
                </article>
              ))}
            </div>
          </section>
        </div>

        <aside className="stack" aria-label="Stato iniziale">
          <section className="list">
            <h2>Ultime spese</h2>
            <div className="empty-state">
              <strong>Nessuna spesa ancora</strong>
              <p>
                Quando aggiungerete la prima spesa, comparira qui con categoria, persona e
                importo.
              </p>
            </div>
          </section>

          <section className="list">
            <h2>Saldi rapidi</h2>
            <div className="empty-state">
              <strong>Saldi non disponibili</strong>
              <p>I saldi verranno calcolati quando ci saranno spese o rimborsi nel mese.</p>
            </div>
          </section>
        </aside>
      </section>
    </main>
  );
}

function CreateApartmentPage({
  userEmail,
  onCreated,
}: {
  userEmail: string;
  onCreated: (apartment: Apartment) => void;
}) {
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState<(typeof currencyOptions)[number]>("CHF");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!supabase) {
      setError("Il backend non e collegato.");
      return;
    }

    const trimmed = name.trim();
    if (!trimmed) {
      setError("Dai un nome al tuo appartamento.");
      return;
    }
    if (trimmed.length > 80) {
      setError("Il nome e troppo lungo. Usa al massimo 80 caratteri.");
      return;
    }

    setIsSubmitting(true);

    const { data, error: rpcError } = await supabase.rpc("create_apartment", {
      p_name: trimmed,
      p_currency: currency,
    });

    setIsSubmitting(false);

    if (rpcError) {
      setError(
        rpcError.message ||
          "Non sono riuscito a creare l'appartamento. Riprova tra poco.",
      );
      return;
    }

    if (!data) {
      setError("Appartamento creato ma non trovato. Ricarica la pagina.");
      return;
    }

    const created = Array.isArray(data) ? data[0] : data;
    onCreated({
      id: created.id,
      name: created.name,
      currency: created.currency,
    });
  }

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="create-apt-title">
        <div className="brand auth-brand">
          <div className="mark">S</div>
          <span>SplitCasa</span>
        </div>

        <div className="auth-copy">
          <span className="month">Primo accesso</span>
          <h1 id="create-apt-title">Crea il tuo appartamento</h1>
          <p className="lead">
            Ciao {userEmail || "coinquilino"}. Per iniziare, dai un nome alla casa che
            condividerai con i tuoi coinquilini. Tu sarai il responsabile di casa.
          </p>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <label>
            Nome dell'appartamento
            <input
              autoFocus
              maxLength={80}
              onChange={(event) => setName(event.target.value)}
              placeholder="Es. Casa Via Roma"
              type="text"
              value={name}
            />
          </label>

          <label>
            Valuta
            <select
              onChange={(event) =>
                setCurrency(event.target.value as (typeof currencyOptions)[number])
              }
              value={currency}
            >
              {currencyOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>

          {error ? <p className="form-message error">{error}</p> : null}

          <button
            className="button primary auth-submit"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting ? "Sto creando..." : "Crea appartamento"}
          </button>
        </form>

        <p className="form-message" style={{ marginTop: 12 }}>
          <button
            className="link-button"
            onClick={() => void supabase?.auth.signOut()}
            type="button"
          >
            Esci e usa un altro account
          </button>
        </p>
      </section>
    </main>
  );
}

function AuthPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const title = mode === "signin" ? "Accedi a SplitCasa" : "Crea il tuo account";
  const buttonLabel = mode === "signin" ? "Accedi" : "Crea account";

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    if (!supabase) {
      setError("Il backend non e collegato. Riprova dopo la configurazione.");
      return;
    }

    if (!email.trim() || !password) {
      setError("Inserisci email e password.");
      return;
    }

    if (password.length < 6) {
      setError("La password deve avere almeno 6 caratteri.");
      return;
    }

    setIsSubmitting(true);

    const result =
      mode === "signin"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({
            email,
            password,
            options: {
              emailRedirectTo: window.location.origin,
            },
          });

    setIsSubmitting(false);

    if (result.error) {
      setError(toFriendlyAuthError(result.error.message));
      return;
    }

    if (mode === "signup" && !result.data.session) {
      setMessage(
        "Account creato. Controlla la tua email per confermare l'accesso, poi torna qui.",
      );
      return;
    }

    setMessage(mode === "signin" ? "Accesso riuscito." : "Account creato.");
  }

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="brand auth-brand">
          <div className="mark">S</div>
          <span>SplitCasa</span>
        </div>

        <div className="auth-copy">
          <span className="month">Accesso coinquilini</span>
          <h1 id="auth-title">{title}</h1>
          <p className="lead">
            Entra con email e password. Dopo l'accesso arriverai alla dashboard del mese.
          </p>
        </div>

        <div className="auth-switch" aria-label="Scegli accesso o registrazione">
          <button
            className={mode === "signin" ? "active" : ""}
            onClick={() => {
              setMode("signin");
              setError(null);
              setMessage(null);
            }}
            type="button"
          >
            Accedi
          </button>
          <button
            className={mode === "signup" ? "active" : ""}
            onClick={() => {
              setMode("signup");
              setError(null);
              setMessage(null);
            }}
            type="button"
          >
            Crea account
          </button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <label>
            Email
            <input
              autoComplete="email"
              inputMode="email"
              onChange={(event) => setEmail(event.target.value)}
              placeholder="nome@email.com"
              type="email"
              value={email}
            />
          </label>

          <label>
            Password
            <input
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Almeno 6 caratteri"
              type="password"
              value={password}
            />
          </label>

          {error ? <p className="form-message error">{error}</p> : null}
          {message ? <p className="form-message success">{message}</p> : null}

          <button className="button primary auth-submit" disabled={isSubmitting} type="submit">
            {isSubmitting ? "Attendi..." : buttonLabel}
          </button>
        </form>
      </section>
    </main>
  );
}

function toFriendlyAuthError(message: string) {
  const normalized = message.toLowerCase();

  if (normalized.includes("invalid login credentials")) {
    return "Email o password non corretti.";
  }

  if (normalized.includes("email not confirmed")) {
    return "Prima conferma la tua email, poi riprova ad accedere.";
  }

  if (normalized.includes("already registered") || normalized.includes("user already")) {
    return "Questo account esiste gia. Prova ad accedere.";
  }

  return message || "Qualcosa non ha funzionato. Riprova tra poco.";
}
