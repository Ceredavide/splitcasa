import { useCallback, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { hasSupabaseConfig, supabase } from "./supabase";

const pages = ["Dashboard", "Spese", "Rimborsi", "Saldi", "Casa"] as const;
type PageId = (typeof pages)[number];

const summaryCards = [
  { label: "Totale spese mese", value: "0.00", tone: "neutral" },
  { label: "Il tuo saldo", value: "0.00", tone: "good" },
  { label: "Rimborsi registrati", value: "0", tone: "neutral" },
  { label: "Stato mese", value: "Aperto", tone: "warn" },
] as const;

type Apartment = {
  id: string;
  name: string;
  currency: string;
};

type Member = {
  user_id: string;
  email: string;
  role: "responsible" | "member";
  joined_at: string;
};

type Invitation = {
  id: string;
  email: string;
  token: string;
  status: "pending" | "accepted" | "canceled";
  created_at: string;
};

const currencyOptions = ["CHF", "EUR", "USD", "GBP"] as const;
const PENDING_INVITE_KEY = "splitcasa.pending_invite";

function buildInviteLink(token: string): string {
  if (typeof window === "undefined") return "";
  const url = new URL(window.location.origin);
  url.searchParams.set("invite", token);
  return url.toString();
}

function readInviteFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const token = params.get("invite");
  if (token) {
    // Clean the URL so refreshes do not re-trigger the flow.
    params.delete("invite");
    const cleaned =
      window.location.pathname +
      (params.toString() ? `?${params.toString()}` : "") +
      window.location.hash;
    window.history.replaceState({}, "", cleaned);
  }
  return token;
}

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoadingSession, setIsLoadingSession] = useState(true);

  const [apartment, setApartment] = useState<Apartment | null>(null);
  const [isLoadingApartment, setIsLoadingApartment] = useState(false);
  const [apartmentLoadError, setApartmentLoadError] = useState<string | null>(null);

  const [pendingInviteToken, setPendingInviteToken] = useState<string | null>(null);
  const [inviteBanner, setInviteBanner] = useState<{
    type: "info" | "error";
    text: string;
  } | null>(null);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  // Capture ?invite= from URL on first mount, persist until we can use it.
  useEffect(() => {
    const fromUrl = readInviteFromUrl();
    if (fromUrl) {
      localStorage.setItem(PENDING_INVITE_KEY, fromUrl);
      setPendingInviteToken(fromUrl);
      return;
    }
    const stored = localStorage.getItem(PENDING_INVITE_KEY);
    if (stored) {
      setPendingInviteToken(stored);
    }
  }, []);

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
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === "PASSWORD_RECOVERY") {
        setIsPasswordRecovery(true);
      }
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

  // Auto-accept invite once the user is signed in.
  useEffect(() => {
    if (!supabase || !session || !pendingInviteToken) return;

    let cancelled = false;
    (async () => {
      const { data, error } = await supabase.rpc("accept_invitation", {
        p_token: pendingInviteToken,
      });

      if (cancelled) return;

      localStorage.removeItem(PENDING_INVITE_KEY);
      setPendingInviteToken(null);

      if (error) {
        setInviteBanner({
          type: "error",
          text: `Non sono riuscito a usare l'invito: ${friendlyInviteError(error.message)}`,
        });
        return;
      }

      const acceptedApartment = Array.isArray(data) ? data[0] : data;
      if (acceptedApartment) {
        setApartment({
          id: acceptedApartment.id,
          name: acceptedApartment.name,
          currency: acceptedApartment.currency,
        });
        setInviteBanner({
          type: "info",
          text: `Sei entrato in ${acceptedApartment.name}.`,
        });
      } else {
        void loadApartment();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [session, pendingInviteToken, loadApartment]);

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

  if (isPasswordRecovery) {
    return (
      <ResetPasswordPage
        onDone={() => {
          setIsPasswordRecovery(false);
        }}
      />
    );
  }

  if (!session) {
    return <AuthPage pendingInviteToken={pendingInviteToken} />;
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

  return (
    <HouseShell
      apartment={apartment}
      session={session}
      banner={inviteBanner}
      onDismissBanner={() => setInviteBanner(null)}
    />
  );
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

function HouseShell({
  apartment,
  session,
  banner,
  onDismissBanner,
}: {
  apartment: Apartment;
  session: Session;
  banner: { type: "info" | "error"; text: string } | null;
  onDismissBanner: () => void;
}) {
  const [activePage, setActivePage] = useState<PageId>("Dashboard");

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
        {pages.map((page) => {
          const isActive = page === activePage;
          const isImplemented = page === "Dashboard" || page === "Casa";
          return (
            <button
              className={`tab ${isActive ? "active" : ""}`}
              disabled={!isImplemented}
              key={page}
              onClick={() => isImplemented && setActivePage(page)}
              type="button"
            >
              {page}
            </button>
          );
        })}
      </nav>

      {banner ? (
        <div
          className={`form-message ${banner.type === "error" ? "error" : "success"}`}
          role="status"
          style={{ margin: "0 0 16px" }}
        >
          {banner.text}{" "}
          <button className="link-button" onClick={onDismissBanner} type="button">
            Chiudi
          </button>
        </div>
      ) : null}

      {activePage === "Dashboard" ? (
        <DashboardView apartment={apartment} />
      ) : activePage === "Casa" ? (
        <HousePage apartment={apartment} currentUserId={session.user.id} />
      ) : null}
    </main>
  );
}

function DashboardView({ apartment }: { apartment: Apartment }) {
  return (
    <section className="layout" aria-label="Dashboard del mese">
      <div>
        <div className="panel">
          <div className="month">{apartment.name} - mese corrente</div>
          <h1>Conti di casa chiari, divisi in pagine semplici.</h1>
          <p className="lead">
            Benvenuto in <strong>{apartment.name}</strong>. Da qui potrai aggiungere le
            prime spese, registrare rimborsi e vedere i saldi. Valuta:{" "}
            {apartment.currency}.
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
  );
}

function HousePage({
  apartment,
  currentUserId,
}: {
  apartment: Apartment;
  currentUserId: string;
}) {
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const currentMember = useMemo(
    () => members.find((m) => m.user_id === currentUserId) ?? null,
    [members, currentUserId],
  );
  const isResponsible = currentMember?.role === "responsible";

  const refresh = useCallback(async () => {
    if (!supabase) return;
    setIsLoading(true);
    setLoadError(null);

    const [membersRes, invitesRes] = await Promise.all([
      supabase.rpc("list_apartment_members"),
      supabase
        .from("apartment_invitations")
        .select("id, email, token, status, created_at")
        .eq("apartment_id", apartment.id)
        .order("created_at", { ascending: false }),
    ]);

    setIsLoading(false);

    if (membersRes.error) {
      setLoadError("Non sono riuscito a leggere i coinquilini.");
      return;
    }
    setMembers((membersRes.data ?? []) as Member[]);

    // Invitations are RLS-restricted to the responsible: a member sees nothing,
    // which is the intended behavior.
    if (!invitesRes.error) {
      setInvitations((invitesRes.data ?? []) as Invitation[]);
    } else {
      setInvitations([]);
    }
  }, [apartment.id]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <section className="layout" aria-label="Casa">
      <div>
        <div className="panel">
          <div className="month">{apartment.name}</div>
          <h1>La tua casa</h1>
          <p className="lead">
            Gestisci coinquilini e inviti. Massimo 4 persone per appartamento.
          </p>

          <section className="house-block" aria-label="Coinquilini attuali">
            <h2>Coinquilini ({members.length}/4)</h2>
            {loadError ? <p className="form-message error">{loadError}</p> : null}
            {isLoading ? (
              <p className="form-message">Caricamento...</p>
            ) : members.length === 0 ? (
              <p className="form-message">Nessun coinquilino ancora.</p>
            ) : (
              <ul className="house-list">
                {members.map((m) => (
                  <li className="house-row" key={m.user_id}>
                    <div>
                      <strong>{m.email}</strong>
                      <span className="role-badge">
                        {m.role === "responsible" ? "Responsabile" : "Coinquilino"}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {isResponsible ? (
            <>
              <InviteForm
                apartmentName={apartment.name}
                onInvited={() => void refresh()}
              />

              <section className="house-block" aria-label="Inviti">
                <h2>Inviti</h2>
                {invitations.length === 0 ? (
                  <p className="form-message">Nessun invito ancora.</p>
                ) : (
                  <ul className="house-list">
                    {invitations.map((inv) => (
                      <InvitationRow
                        invitation={inv}
                        key={inv.id}
                        onChanged={() => void refresh()}
                      />
                    ))}
                  </ul>
                )}
              </section>
            </>
          ) : (
            <p className="form-message" style={{ marginTop: 16 }}>
              Solo il responsabile della casa puo invitare nuovi coinquilini.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

function InviteForm({
  apartmentName,
  onInvited,
}: {
  apartmentName: string;
  onInvited: () => void;
}) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (!supabase) {
      setError("Il backend non e collegato.");
      return;
    }

    const clean = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setError("Inserisci un'email valida.");
      return;
    }

    setIsSubmitting(true);
    const { data, error: rpcError } = await supabase.rpc("create_invitation", {
      p_email: clean,
    });
    setIsSubmitting(false);

    if (rpcError) {
      setError(friendlyInviteError(rpcError.message));
      return;
    }

    const created = Array.isArray(data) ? data[0] : data;
    if (created?.token) {
      setSuccess(`Invito creato per ${clean}. Copia il link e mandalo a ${apartmentName}.`);
    }
    setEmail("");
    onInvited();
  }

  return (
    <section className="house-block" aria-label="Crea un invito">
      <h2>Invita un coinquilino</h2>
      <form className="auth-form invite-form" onSubmit={handleSubmit}>
        <label>
          Email del coinquilino
          <input
            inputMode="email"
            onChange={(event) => setEmail(event.target.value)}
            placeholder="nome@email.com"
            type="email"
            value={email}
          />
        </label>

        {error ? <p className="form-message error">{error}</p> : null}
        {success ? <p className="form-message success">{success}</p> : null}

        <button
          className="button primary auth-submit"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? "Sto creando..." : "Crea invito"}
        </button>
      </form>
    </section>
  );
}

function InvitationRow({
  invitation,
  onChanged,
}: {
  invitation: Invitation;
  onChanged: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const link = buildInviteLink(invitation.token);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback if clipboard API is blocked.
      window.prompt("Copia il link manualmente:", link);
    }
  }

  async function cancel() {
    if (!supabase) return;
    if (!window.confirm("Annullare questo invito? Il link non funzionera piu.")) return;
    setBusy(true);
    await supabase.rpc("cancel_invitation", { p_invitation_id: invitation.id });
    setBusy(false);
    onChanged();
  }

  const statusLabel =
    invitation.status === "pending"
      ? "In attesa"
      : invitation.status === "accepted"
        ? "Accettato"
        : "Annullato";

  return (
    <li className="house-row">
      <div className="invite-row">
        <div>
          <strong>{invitation.email}</strong>
          <span className={`role-badge status-${invitation.status}`}>{statusLabel}</span>
        </div>
        {invitation.status === "pending" ? (
          <div className="invite-actions">
            <button className="button secondary small" onClick={copyLink} type="button">
              {copied ? "Copiato!" : "Copia link"}
            </button>
            <button
              className="link-button"
              disabled={busy}
              onClick={() => void cancel()}
              type="button"
            >
              Annulla
            </button>
          </div>
        ) : null}
      </div>
    </li>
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

function AuthPage({ pendingInviteToken }: { pendingInviteToken: string | null }) {
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">(
    pendingInviteToken ? "signup" : "signin",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [invitePreview, setInvitePreview] = useState<{
    apartmentName: string;
    email: string;
  } | null>(null);

  const title = pendingInviteToken
    ? "Unisciti a SplitCasa"
    : mode === "signin"
      ? "Accedi a SplitCasa"
      : mode === "signup"
        ? "Crea il tuo account"
        : "Recupera l'accesso";
  const buttonLabel =
    mode === "signin"
      ? "Accedi"
      : mode === "signup"
        ? "Crea account"
        : "Invia link di recupero";

  function changeMode(next: "signin" | "signup" | "forgot") {
    setMode(next);
    setError(null);
    setMessage(null);
    setPasswordConfirm("");
  }

  useEffect(() => {
    if (!supabase || !pendingInviteToken) return;
    let cancelled = false;
    (async () => {
      const { data, error: rpcError } = await supabase.rpc("peek_invitation", {
        p_token: pendingInviteToken,
      });
      if (cancelled) return;
      if (rpcError) return;
      const row = Array.isArray(data) ? data[0] : data;
      if (row?.status === "pending") {
        setInvitePreview({ apartmentName: row.apartment_name, email: row.email });
        setEmail(row.email);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pendingInviteToken]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    if (!supabase) {
      setError("Il backend non e collegato. Riprova dopo la configurazione.");
      return;
    }

    if (mode === "forgot") {
      if (!email.trim()) {
        setError("Inserisci l'email del tuo account.");
        return;
      }

      setIsSubmitting(true);
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        { redirectTo: window.location.origin },
      );
      setIsSubmitting(false);

      if (resetError) {
        setError(toFriendlyAuthError(resetError.message));
        return;
      }

      setMessage(
        "Se l'email esiste nel sistema, tra poco riceverai un messaggio con il link per impostare una nuova password.",
      );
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

    if (mode === "signup" && password !== passwordConfirm) {
      setError("Le due password non coincidono. Riprova.");
      return;
    }

    setIsSubmitting(true);

    const redirectUrl = pendingInviteToken
      ? `${window.location.origin}?invite=${pendingInviteToken}`
      : window.location.origin;

    const result =
      mode === "signin"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: redirectUrl },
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
          <span className="month">
            {pendingInviteToken ? "Hai un invito" : "Accesso coinquilini"}
          </span>
          <h1 id="auth-title">{title}</h1>
          <p className="lead">
            {invitePreview
              ? `${invitePreview.apartmentName} ti aspetta. Accedi o crea il tuo account per entrare.`
              : "Entra con email e password. Dopo l'accesso arriverai alla dashboard del mese."}
          </p>
        </div>

        {mode !== "forgot" ? (
          <div className="auth-switch" aria-label="Scegli accesso o registrazione">
            <button
              className={mode === "signin" ? "active" : ""}
              onClick={() => changeMode("signin")}
              type="button"
            >
              Accedi
            </button>
            <button
              className={mode === "signup" ? "active" : ""}
              onClick={() => changeMode("signup")}
              type="button"
            >
              Crea account
            </button>
          </div>
        ) : null}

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

          {mode !== "forgot" ? (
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
          ) : null}

          {mode === "signup" ? (
            <label>
              Ripeti password
              <input
                autoComplete="new-password"
                onChange={(event) => setPasswordConfirm(event.target.value)}
                placeholder="Inserisci di nuovo la stessa password"
                type="password"
                value={passwordConfirm}
              />
            </label>
          ) : null}

          {error ? <p className="form-message error">{error}</p> : null}
          {message ? <p className="form-message success">{message}</p> : null}

          <button className="button primary auth-submit" disabled={isSubmitting} type="submit">
            {isSubmitting ? "Attendi..." : buttonLabel}
          </button>
        </form>

        <div className="auth-extra">
          {mode === "signin" ? (
            <button
              className="link-button"
              onClick={() => changeMode("forgot")}
              type="button"
            >
              Hai dimenticato la password?
            </button>
          ) : mode === "forgot" ? (
            <button
              className="link-button"
              onClick={() => changeMode("signin")}
              type="button"
            >
              Torna ad accedere
            </button>
          ) : null}
        </div>
      </section>
    </main>
  );
}

function ResetPasswordPage({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    if (!supabase) {
      setError("Il backend non e collegato.");
      return;
    }

    if (password.length < 6) {
      setError("La password deve avere almeno 6 caratteri.");
      return;
    }

    if (password !== passwordConfirm) {
      setError("Le due password non coincidono. Riprova.");
      return;
    }

    setIsSubmitting(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setIsSubmitting(false);

    if (updateError) {
      setError(updateError.message || "Non sono riuscito ad aggiornare la password.");
      return;
    }

    setMessage("Password aggiornata. Sto entrando...");
    setTimeout(onDone, 800);
  }

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="reset-title">
        <div className="brand auth-brand">
          <div className="mark">S</div>
          <span>SplitCasa</span>
        </div>

        <div className="auth-copy">
          <span className="month">Recupero password</span>
          <h1 id="reset-title">Imposta una nuova password</h1>
          <p className="lead">
            Scegli la nuova password che userai per entrare in SplitCasa.
          </p>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <label>
            Nuova password
            <input
              autoComplete="new-password"
              autoFocus
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Almeno 6 caratteri"
              type="password"
              value={password}
            />
          </label>

          <label>
            Ripeti la nuova password
            <input
              autoComplete="new-password"
              onChange={(event) => setPasswordConfirm(event.target.value)}
              placeholder="Inserisci di nuovo la stessa password"
              type="password"
              value={passwordConfirm}
            />
          </label>

          {error ? <p className="form-message error">{error}</p> : null}
          {message ? <p className="form-message success">{message}</p> : null}

          <button
            className="button primary auth-submit"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting ? "Sto salvando..." : "Salva nuova password"}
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

function friendlyInviteError(message: string) {
  const lower = message.toLowerCase();
  if (lower.includes("house is full")) return "La casa e gia al massimo di 4 persone.";
  if (lower.includes("already in the house"))
    return "Questa persona e gia in casa.";
  if (lower.includes("invalid email")) return "L'email non sembra valida.";
  if (lower.includes("only the house responsible"))
    return "Solo il responsabile della casa puo invitare.";
  if (lower.includes("invitation already used"))
    return "Questo invito e gia stato usato da un'altra persona.";
  if (lower.includes("invitation canceled"))
    return "Questo invito e stato annullato.";
  if (lower.includes("invitation not found"))
    return "Questo link non e piu valido.";
  if (lower.includes("this invitation is for"))
    return "Questo invito non e per questo account. Apri il link con l'email a cui era stato inviato.";
  return message || "Qualcosa non ha funzionato. Riprova.";
}
