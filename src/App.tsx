import { useCallback, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { hasSupabaseConfig, supabase } from "./supabase";

const pages = ["Dashboard", "Spese", "Rimborsi", "Saldi", "Casa"] as const;
type PageId = (typeof pages)[number];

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

const EXPENSE_CATEGORIES = [
  "Spesa alimentare",
  "Casa & bollette",
  "Pulizie & detersivi",
  "Ristorante & fuori casa",
  "Manutenzione",
  "Altro",
] as const;

type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

const CATEGORY_INITIAL: Record<ExpenseCategory, string> = {
  "Spesa alimentare": "Sp",
  "Casa & bollette": "Ca",
  "Pulizie & detersivi": "Pu",
  "Ristorante & fuori casa": "Ri",
  Manutenzione: "Ma",
  Altro: "Al",
};

type Reimbursement = {
  id: string;
  apartment_id: string;
  paid_by: string;
  paid_to: string;
  amount: number;
  paid_on: string;
  note: string | null;
  created_by: string;
  created_at: string;
};

type ExpenseSplit = { user_id: string; share_amount: number };

type Expense = {
  id: string;
  apartment_id: string;
  paid_by: string;
  title: string;
  amount: number;
  category: ExpenseCategory;
  expense_date: string;
  created_by: string;
  created_at: string;
  receipt_path: string | null;
  expense_splits: ExpenseSplit[];
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function startOfMonthIso(reference: Date = new Date()): string {
  const d = new Date(reference.getFullYear(), reference.getMonth(), 1);
  return d.toISOString().slice(0, 10);
}

function endOfMonthIso(reference: Date = new Date()): string {
  const d = new Date(reference.getFullYear(), reference.getMonth() + 1, 0);
  return d.toISOString().slice(0, 10);
}

function formatMoney(amount: number, currency: string): string {
  const fixed = amount.toFixed(2);
  return `${currency} ${fixed}`;
}

function formatExpenseDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString("it-IT", { day: "2-digit", month: "short" });
}

const currencyOptions = ["CHF", "EUR", "USD", "GBP"] as const;
const PENDING_INVITE_KEY = "splitcasa.pending_invite";
const MIN_PASSWORD_LENGTH = 10;
const PUBLIC_SITE_URL =
  (import.meta.env.VITE_PUBLIC_SITE_URL as string | undefined)?.trim() ||
  (typeof window !== "undefined" ? window.location.origin : "");

function buildInviteLink(token: string): string {
  const base = PUBLIC_SITE_URL || (typeof window !== "undefined" ? window.location.origin : "");
  if (!base) return "";
  const url = new URL(base);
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
  // Use sessionStorage so the token does not survive after the browser is closed
  // or shared with someone else on the same machine.
  useEffect(() => {
    const fromUrl = readInviteFromUrl();
    if (fromUrl) {
      sessionStorage.setItem(PENDING_INVITE_KEY, fromUrl);
      // Clean up any leftover token from older versions that used localStorage.
      localStorage.removeItem(PENDING_INVITE_KEY);
      setPendingInviteToken(fromUrl);
      return;
    }
    const stored = sessionStorage.getItem(PENDING_INVITE_KEY);
    if (stored) {
      setPendingInviteToken(stored);
    } else {
      // Migration helper: pick up a token that older builds left in localStorage,
      // then clear it.
      const legacy = localStorage.getItem(PENDING_INVITE_KEY);
      if (legacy) {
        sessionStorage.setItem(PENDING_INVITE_KEY, legacy);
        localStorage.removeItem(PENDING_INVITE_KEY);
        setPendingInviteToken(legacy);
      }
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

      sessionStorage.removeItem(PENDING_INVITE_KEY);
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
  const [members, setMembers] = useState<Member[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [reimbursements, setReimbursements] = useState<Reimbursement[]>([]);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isReimburseOpen, setIsReimburseOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [editingReimbursement, setEditingReimbursement] =
    useState<Reimbursement | null>(null);

  const isResponsible = useMemo(
    () =>
      members.find((m) => m.user_id === session.user.id)?.role === "responsible",
    [members, session.user.id],
  );

  const refreshMembers = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.rpc("list_apartment_members");
    if (!error) {
      setMembers((data ?? []) as Member[]);
    }
  }, []);

  const refreshExpenses = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from("expenses")
      .select(
        "id, apartment_id, paid_by, title, amount, category, expense_date, created_by, created_at, receipt_path, expense_splits(user_id, share_amount)",
      )
      .gte("expense_date", startOfMonthIso())
      .lte("expense_date", endOfMonthIso())
      .order("expense_date", { ascending: false })
      .order("created_at", { ascending: false });

    if (!error) {
      setExpenses(
        ((data ?? []) as unknown as Expense[]).map((e) => ({
          ...e,
          amount: Number(e.amount),
          expense_splits: (e.expense_splits ?? []).map((s) => ({
            ...s,
            share_amount: Number(s.share_amount),
          })),
        })),
      );
    }
  }, []);

  const refreshReimbursements = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from("reimbursements")
      .select(
        "id, apartment_id, paid_by, paid_to, amount, paid_on, note, created_by, created_at",
      )
      .gte("paid_on", startOfMonthIso())
      .lte("paid_on", endOfMonthIso())
      .order("paid_on", { ascending: false })
      .order("created_at", { ascending: false });

    if (!error) {
      setReimbursements(
        ((data ?? []) as unknown as Reimbursement[]).map((r) => ({
          ...r,
          amount: Number(r.amount),
        })),
      );
    }
  }, []);

  useEffect(() => {
    void refreshMembers();
    void refreshExpenses();
    void refreshReimbursements();
  }, [refreshMembers, refreshExpenses, refreshReimbursements]);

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
          const isImplemented =
            page === "Dashboard" ||
            page === "Casa" ||
            page === "Spese" ||
            page === "Saldi" ||
            page === "Rimborsi";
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
        <DashboardView
          apartment={apartment}
          members={members}
          expenses={expenses}
          reimbursements={reimbursements}
          currentUserId={session.user.id}
          isResponsible={isResponsible}
          onAddExpense={() => setIsAddOpen(true)}
          onAddReimbursement={() => setIsReimburseOpen(true)}
          onEditExpense={(expense) => setEditingExpense(expense)}
          onDeleteExpense={async (expense) => {
            if (!supabase) return;
            await supabase.rpc("delete_expense", { p_id: expense.id });
            void refreshExpenses();
          }}
        />
      ) : activePage === "Spese" ? (
        <SpesePage
          apartment={apartment}
          members={members}
          expenses={expenses}
          currentUserId={session.user.id}
          isResponsible={isResponsible}
          onAddExpense={() => setIsAddOpen(true)}
          onEditExpense={(expense) => setEditingExpense(expense)}
          onDeleteExpense={async (expense) => {
            if (!supabase) return;
            await supabase.rpc("delete_expense", { p_id: expense.id });
            void refreshExpenses();
          }}
        />
      ) : activePage === "Rimborsi" ? (
        <RimborsiPage
          apartment={apartment}
          members={members}
          reimbursements={reimbursements}
          currentUserId={session.user.id}
          isResponsible={isResponsible}
          onAddReimbursement={() => setIsReimburseOpen(true)}
          onEditReimbursement={(r) => setEditingReimbursement(r)}
          onDeleteReimbursement={async (r) => {
            if (!supabase) return;
            await supabase.rpc("delete_reimbursement", { p_id: r.id });
            void refreshReimbursements();
          }}
        />
      ) : activePage === "Saldi" ? (
        <SaldiPage
          apartment={apartment}
          members={members}
          expenses={expenses}
          reimbursements={reimbursements}
          currentUserId={session.user.id}
        />
      ) : activePage === "Casa" ? (
        <HousePage
          apartment={apartment}
          members={members}
          currentUserId={session.user.id}
          onMembersChanged={refreshMembers}
        />
      ) : null}

      {isAddOpen || editingExpense ? (
        <AddExpenseSheet
          apartment={apartment}
          editing={editingExpense}
          members={members}
          currentUserId={session.user.id}
          onClose={() => {
            setIsAddOpen(false);
            setEditingExpense(null);
          }}
          onSaved={() => {
            setIsAddOpen(false);
            setEditingExpense(null);
            void refreshExpenses();
          }}
        />
      ) : null}

      {isReimburseOpen || editingReimbursement ? (
        <AddReimbursementSheet
          apartment={apartment}
          editing={editingReimbursement}
          expenses={expenses}
          reimbursements={reimbursements}
          members={members}
          currentUserId={session.user.id}
          onClose={() => {
            setIsReimburseOpen(false);
            setEditingReimbursement(null);
          }}
          onSaved={() => {
            setIsReimburseOpen(false);
            setEditingReimbursement(null);
            void refreshReimbursements();
          }}
        />
      ) : null}
    </main>
  );
}

function DashboardView({
  apartment,
  members,
  expenses,
  reimbursements,
  currentUserId,
  isResponsible,
  onAddExpense,
  onAddReimbursement,
  onEditExpense,
  onDeleteExpense,
}: {
  apartment: Apartment;
  members: Member[];
  expenses: Expense[];
  reimbursements: Reimbursement[];
  currentUserId: string;
  isResponsible: boolean;
  onAddExpense: () => void;
  onAddReimbursement: () => void;
  onEditExpense: (expense: Expense) => void;
  onDeleteExpense: (expense: Expense) => Promise<void> | void;
}) {
  const totals = useMemo(
    () => computeMonthlyTotals(expenses, reimbursements, currentUserId),
    [expenses, reimbursements, currentUserId],
  );

  const recentExpenses = expenses.slice(0, 5);

  const balanceTone =
    totals.myBalance > 0 ? "good" : totals.myBalance < 0 ? "warn" : "neutral";
  const canReimburse = members.length >= 2;

  return (
    <section className="layout" aria-label="Dashboard del mese">
      <div>
        <div className="panel">
          <div className="month">{apartment.name} - mese corrente</div>
          <h1>Conti di casa chiari, divisi in pagine semplici.</h1>
          <p className="lead">
            Benvenuto in <strong>{apartment.name}</strong>. Aggiungi le spese del
            mese, registra i rimborsi e vedi quanto avete speso insieme.
          </p>

          <div className="actions">
            <button
              className="button primary"
              onClick={onAddExpense}
              type="button"
            >
              + Aggiungi spesa
            </button>
            <button
              className="button secondary"
              disabled={!canReimburse}
              onClick={onAddReimbursement}
              type="button"
            >
              Registra rimborso
            </button>
          </div>

          <div className="stats">
            <article className="card">
              <div className="label">Totale spese mese</div>
              <div className="value neutral">
                {formatMoney(totals.total, apartment.currency)}
              </div>
            </article>
            <article className="card">
              <div className="label">Il tuo saldo</div>
              <div className={`value ${balanceTone}`}>
                {totals.myBalance >= 0 ? "+" : ""}
                {formatMoney(totals.myBalance, apartment.currency)}
              </div>
            </article>
            <article className="card">
              <div className="label">Spese del mese</div>
              <div className="value neutral">{expenses.length}</div>
            </article>
            <article className="card">
              <div className="label">Rimborsi del mese</div>
              <div className="value neutral">{reimbursements.length}</div>
            </article>
          </div>
        </div>
      </div>

      <aside className="stack" aria-label="Ultime spese">
        <section className="list">
          <h2>Ultime spese</h2>
          {recentExpenses.length === 0 ? (
            <div className="empty-state">
              <strong>Nessuna spesa ancora</strong>
              <p>
                Premi "+ Aggiungi spesa" per registrare la prima spesa del mese.
              </p>
            </div>
          ) : (
            <div className="expense-cards">
              {recentExpenses.map((expense) => (
                <ExpenseCard
                  apartment={apartment}
                  canModify={
                    expense.created_by === currentUserId || isResponsible
                  }
                  expense={expense}
                  key={expense.id}
                  members={members}
                  onDelete={onDeleteExpense}
                  onEdit={onEditExpense}
                />
              ))}
            </div>
          )}
        </section>
      </aside>
    </section>
  );
}

function SpesePage({
  apartment,
  members,
  expenses,
  currentUserId,
  isResponsible,
  onAddExpense,
  onEditExpense,
  onDeleteExpense,
}: {
  apartment: Apartment;
  members: Member[];
  expenses: Expense[];
  currentUserId: string;
  isResponsible: boolean;
  onAddExpense: () => void;
  onEditExpense: (expense: Expense) => void;
  onDeleteExpense: (expense: Expense) => Promise<void> | void;
}) {
  return (
    <section className="layout layout-single" aria-label="Spese del mese">
      <div>
        <div className="panel">
          <div className="month">{apartment.name} - spese del mese</div>
          <h1>Spese di questo mese</h1>
          <p className="lead">
            Vedi tutte le spese del mese corrente. Le spese si dividono in parti
            uguali tra i {members.length || "?"} coinquilini.
          </p>

          <div className="actions">
            <button
              className="button primary"
              onClick={onAddExpense}
              type="button"
            >
              + Aggiungi spesa
            </button>
          </div>

          {expenses.length === 0 ? (
            <div className="empty-state" style={{ marginTop: 16 }}>
              <strong>Nessuna spesa ancora</strong>
              <p>Aggiungi la prima spesa per vederla apparire qui.</p>
            </div>
          ) : (
            <div className="expense-cards" style={{ marginTop: 20 }}>
              {expenses.map((expense) => (
                <ExpenseCard
                  apartment={apartment}
                  canModify={
                    expense.created_by === currentUserId || isResponsible
                  }
                  expense={expense}
                  key={expense.id}
                  members={members}
                  onDelete={onDeleteExpense}
                  onEdit={onEditExpense}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function ExpenseCard({
  apartment,
  canModify,
  expense,
  members,
  onDelete,
  onEdit,
}: {
  apartment: Apartment;
  canModify: boolean;
  expense: Expense;
  members: Member[];
  onDelete: (expense: Expense) => Promise<void> | void;
  onEdit: (expense: Expense) => void;
}) {
  const payer = members.find((m) => m.user_id === expense.paid_by);
  const payerLabel = payer ? memberShortName(payer) : "Sconosciuto";

  async function handleDelete() {
    const confirmed = window.confirm(
      `Eliminare la spesa "${expense.title}" (${formatMoney(expense.amount, apartment.currency)})? L'operazione non si puo annullare.`,
    );
    if (!confirmed) return;
    await onDelete(expense);
  }

  return (
    <article className="expense-card">
      <div
        className="expense-avatar"
        aria-hidden="true"
        title={expense.category}
      >
        {CATEGORY_INITIAL[expense.category] ?? "?"}
      </div>
      <div className="expense-body">
        <div className="expense-title-row">
          <strong className="expense-title">{expense.title}</strong>
          <span className="expense-amount">
            {formatMoney(expense.amount, apartment.currency)}
          </span>
        </div>
        <div className="expense-meta">
          <span className="expense-category">{expense.category}</span>
          <span className="expense-dot">·</span>
          <span>Pagato da {payerLabel}</span>
          <span className="expense-dot">·</span>
          <span>{formatExpenseDate(expense.expense_date)}</span>
        </div>
        <div className="card-actions">
          {expense.receipt_path ? (
            <>
              <button
                className="link-button"
                onClick={() => void openReceipt(expense.receipt_path!)}
                type="button"
              >
                Vedi ricevuta
              </button>
              {canModify ? <span className="expense-dot">·</span> : null}
            </>
          ) : null}
          {canModify ? (
            <>
              <button
                className="link-button"
                onClick={() => onEdit(expense)}
                type="button"
              >
                Modifica
              </button>
              <span className="expense-dot">·</span>
              <button
                className="link-button danger"
                onClick={() => void handleDelete()}
                type="button"
              >
                Elimina
              </button>
            </>
          ) : null}
        </div>
      </div>
    </article>
  );
}

async function openReceipt(path: string) {
  if (!supabase) return;
  const { data, error } = await supabase.storage
    .from("receipts")
    .createSignedUrl(path, 60);
  if (error || !data?.signedUrl) {
    window.alert("Non sono riuscito ad aprire la ricevuta. Riprova.");
    return;
  }
  window.open(data.signedUrl, "_blank", "noopener");
}

function AddExpenseSheet({
  apartment,
  editing,
  members,
  currentUserId,
  onClose,
  onSaved,
}: {
  apartment: Apartment;
  editing: Expense | null;
  members: Member[];
  currentUserId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = editing !== null;
  const [title, setTitle] = useState(editing?.title ?? "");
  const [amount, setAmount] = useState(
    editing ? editing.amount.toFixed(2) : "",
  );
  const [category, setCategory] = useState<ExpenseCategory>(
    editing?.category ?? "Spesa alimentare",
  );
  const [expenseDate, setExpenseDate] = useState(
    editing?.expense_date ?? todayIso(),
  );
  const [paidBy, setPaidBy] = useState(editing?.paid_by ?? currentUserId);

  const initialSplitMode = useMemo<"equal" | "custom">(() => {
    if (!editing) return "equal";
    if (editing.expense_splits.length !== members.length) return "custom";
    const equalShare = editing.amount / members.length;
    const allEqual = editing.expense_splits.every(
      (s) => Math.abs(s.share_amount - equalShare) < 0.02,
    );
    return allEqual ? "equal" : "custom";
  }, [editing, members]);

  const [splitMode, setSplitMode] = useState<"equal" | "custom">(
    initialSplitMode,
  );
  const [customShares, setCustomShares] = useState<Record<string, string>>(
    () => {
      const init: Record<string, string> = {};
      if (editing) {
        for (const s of editing.expense_splits) {
          init[s.user_id] = s.share_amount.toFixed(2);
        }
      }
      // Make sure every current member has a slot.
      for (const m of members) {
        if (!(m.user_id in init)) init[m.user_id] = "0.00";
      }
      return init;
    },
  );

  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [existingReceiptPath, setExistingReceiptPath] = useState<string | null>(
    editing?.receipt_path ?? null,
  );
  const [clearReceipt, setClearReceipt] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const parsedAmount = Number(amount.replace(",", ".")) || 0;
  const customSum = useMemo(() => {
    let s = 0;
    for (const m of members) {
      const v = Number((customShares[m.user_id] ?? "0").replace(",", "."));
      if (Number.isFinite(v)) s += v;
    }
    return Math.round(s * 100) / 100;
  }, [customShares, members]);
  const customMatches = Math.abs(customSum - Math.round(parsedAmount * 100) / 100) < 0.01;

  function fillCustomEqual() {
    if (members.length === 0 || parsedAmount <= 0) return;
    const per = Math.floor((parsedAmount * 100) / members.length) / 100;
    const remainder = Math.round((parsedAmount - per * members.length) * 100) / 100;
    const next: Record<string, string> = {};
    members.forEach((m, idx) => {
      next[m.user_id] = (per + (idx === 0 ? remainder : 0)).toFixed(2);
    });
    setCustomShares(next);
  }

  useEffect(() => {
    if (members.length > 0 && !members.find((m) => m.user_id === paidBy)) {
      setPaidBy(currentUserId);
    }
  }, [members, paidBy, currentUserId]);

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!supabase) {
      setError("Il backend non e collegato.");
      return;
    }

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError("Dai un titolo alla spesa (es. Spesa Coop di lunedi).");
      return;
    }

    const numericAmount = Number(amount.replace(",", "."));
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError("L'importo deve essere un numero maggiore di zero.");
      return;
    }

    let splitsPayload: Array<{ user_id: string; share_amount: string }> | null =
      null;
    if (splitMode === "custom") {
      const rows: Array<{ user_id: string; share_amount: string }> = [];
      let sum = 0;
      for (const m of members) {
        const v = Number(
          (customShares[m.user_id] ?? "0").replace(",", "."),
        );
        if (!Number.isFinite(v) || v < 0) {
          setError("Ogni quota deve essere un numero pari o maggiore di zero.");
          return;
        }
        rows.push({ user_id: m.user_id, share_amount: v.toFixed(2) });
        sum += v;
      }
      const sumRounded = Math.round(sum * 100) / 100;
      if (
        Math.abs(sumRounded - Math.round(numericAmount * 100) / 100) > 0.01
      ) {
        setError(
          `La somma delle quote (${sumRounded.toFixed(2)}) non corrisponde al totale (${numericAmount.toFixed(2)}).`,
        );
        return;
      }
      splitsPayload = rows;
    }

    setIsSubmitting(true);

    let receiptPath: string | null = null;
    if (receiptFile) {
      const ext = receiptFile.name.split(".").pop()?.toLowerCase() || "bin";
      const safeExt = ext.replace(/[^a-z0-9]/g, "").slice(0, 5) || "bin";
      const path = `${apartment.id}/${crypto.randomUUID()}.${safeExt}`;
      const { error: uploadError } = await supabase.storage
        .from("receipts")
        .upload(path, receiptFile, {
          contentType: receiptFile.type || undefined,
          upsert: false,
        });
      if (uploadError) {
        setIsSubmitting(false);
        setError(`Caricamento ricevuta fallito: ${uploadError.message}`);
        return;
      }
      receiptPath = path;
    }

    const { error: rpcError } = isEdit
      ? await supabase.rpc("update_expense", {
          p_id: editing!.id,
          p_title: trimmedTitle,
          p_amount: numericAmount.toFixed(2),
          p_category: category,
          p_expense_date: expenseDate,
          p_paid_by: paidBy,
          p_splits: splitsPayload,
          p_receipt_path: receiptPath,
          p_clear_receipt: clearReceipt && !receiptPath,
        })
      : await supabase.rpc("create_expense", {
          p_title: trimmedTitle,
          p_amount: numericAmount.toFixed(2),
          p_category: category,
          p_expense_date: expenseDate,
          p_paid_by: paidBy,
          p_splits: splitsPayload,
          p_receipt_path: receiptPath,
        });
    setIsSubmitting(false);

    if (rpcError) {
      setError(rpcError.message || "Non sono riuscito a salvare la spesa.");
      return;
    }

    onSaved();
  }

  return (
    <div className="sheet-backdrop" onClick={onClose} role="presentation">
      <div
        aria-labelledby="add-expense-title"
        className="sheet"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="sheet-header">
          <h2 id="add-expense-title">
            {isEdit ? "Modifica spesa" : "Aggiungi una spesa"}
          </h2>
          <button
            aria-label="Chiudi"
            className="link-button"
            onClick={onClose}
            type="button"
          >
            Chiudi
          </button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <label>
            Titolo
            <input
              autoFocus
              maxLength={120}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Es. Spesa Coop di lunedi"
              type="text"
              value={title}
            />
          </label>

          <label>
            Importo ({apartment.currency})
            <input
              inputMode="decimal"
              onChange={(event) => setAmount(event.target.value)}
              placeholder="0.00"
              type="text"
              value={amount}
            />
          </label>

          <label>
            Categoria
            <select
              onChange={(event) =>
                setCategory(event.target.value as ExpenseCategory)
              }
              value={category}
            >
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </label>

          <label>
            Data
            <input
              max={todayIso()}
              onChange={(event) => setExpenseDate(event.target.value)}
              type="date"
              value={expenseDate}
            />
          </label>

          <label>
            Chi ha pagato
            <select
              onChange={(event) => setPaidBy(event.target.value)}
              value={paidBy}
            >
              {members.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {memberShortName(m)}
                  {m.user_id === currentUserId ? " (tu)" : ""}
                </option>
              ))}
            </select>
          </label>

          <div className="receipt-field">
            <span className="receipt-label">Foto ricevuta (opzionale)</span>
            {existingReceiptPath && !receiptFile && !clearReceipt ? (
              <div className="receipt-existing">
                <span>Ricevuta gia caricata.</span>
                <button
                  className="link-button danger"
                  onClick={() => {
                    setClearReceipt(true);
                    setExistingReceiptPath(null);
                  }}
                  type="button"
                >
                  Rimuovi
                </button>
              </div>
            ) : (
              <input
                accept="image/*,application/pdf"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  setReceiptFile(file);
                  if (file) setClearReceipt(false);
                }}
                type="file"
              />
            )}
            {receiptFile ? (
              <p className="form-message" style={{ marginTop: 6 }}>
                File scelto: {receiptFile.name} (
                {Math.round(receiptFile.size / 1024)} KB)
              </p>
            ) : null}
            {clearReceipt && !receiptFile ? (
              <p className="form-message" style={{ marginTop: 6 }}>
                La ricevuta verra rimossa al salvataggio.{" "}
                <button
                  className="link-button"
                  onClick={() => {
                    setClearReceipt(false);
                    setExistingReceiptPath(editing?.receipt_path ?? null);
                  }}
                  type="button"
                >
                  Annulla
                </button>
              </p>
            ) : null}
          </div>

          <div className="split-block">
            <div className="auth-switch split-toggle" aria-label="Tipo di divisione">
              <button
                className={splitMode === "equal" ? "active" : ""}
                onClick={() => setSplitMode("equal")}
                type="button"
              >
                Dividi equamente
              </button>
              <button
                className={splitMode === "custom" ? "active" : ""}
                onClick={() => {
                  if (splitMode !== "custom") fillCustomEqual();
                  setSplitMode("custom");
                }}
                type="button"
              >
                Personalizza
              </button>
            </div>

            {splitMode === "equal" ? (
              <p className="form-message">
                La spesa verra divisa in parti uguali tra i {members.length}{" "}
                coinquilini attuali.
              </p>
            ) : (
              <div className="split-rows">
                {members.map((m) => (
                  <label className="split-row" key={m.user_id}>
                    <span className="split-name">
                      {memberShortName(m)}
                      {m.user_id === currentUserId ? " (tu)" : ""}
                    </span>
                    <input
                      inputMode="decimal"
                      onChange={(event) =>
                        setCustomShares((prev) => ({
                          ...prev,
                          [m.user_id]: event.target.value,
                        }))
                      }
                      placeholder="0.00"
                      type="text"
                      value={customShares[m.user_id] ?? ""}
                    />
                  </label>
                ))}
                <div className="split-summary">
                  <span>Somma</span>
                  <strong className={customMatches ? "good" : "warn"}>
                    {formatMoney(customSum, apartment.currency)} /{" "}
                    {formatMoney(parsedAmount || 0, apartment.currency)}
                  </strong>
                </div>
                <button
                  className="link-button"
                  onClick={fillCustomEqual}
                  type="button"
                >
                  Riempi con divisione equa
                </button>
              </div>
            )}
          </div>

          {error ? <p className="form-message error">{error}</p> : null}

          <button
            className="button primary auth-submit"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting
              ? "Sto salvando..."
              : isEdit
                ? "Salva modifiche"
                : "Salva spesa"}
          </button>
        </form>
      </div>
    </div>
  );
}

type MemberBalance = {
  member: Member;
  paid: number;
  share: number;
  balance: number;
};

function computePerMemberBalances(
  members: Member[],
  expenses: Expense[],
  reimbursements: Reimbursement[],
): MemberBalance[] {
  const round = (n: number) => Math.round(n * 100) / 100;
  return members.map((member) => {
    let paid = 0;
    let share = 0;
    let sent = 0;
    let received = 0;
    for (const expense of expenses) {
      if (expense.paid_by === member.user_id) paid += expense.amount;
      for (const split of expense.expense_splits) {
        if (split.user_id === member.user_id) share += split.share_amount;
      }
    }
    for (const reimbursement of reimbursements) {
      if (reimbursement.paid_by === member.user_id) sent += reimbursement.amount;
      if (reimbursement.paid_to === member.user_id) received += reimbursement.amount;
    }
    paid = round(paid);
    share = round(share);
    return {
      member,
      paid,
      share,
      balance: round(paid + sent - share - received),
    };
  });
}

type Settlement = { from: Member; to: Member; amount: number };

function computeSettlements(balances: MemberBalance[]): Settlement[] {
  const round = (n: number) => Math.round(n * 100) / 100;
  // Work on copies so we can mutate.
  const creditors = balances
    .filter((b) => b.balance > 0.005)
    .map((b) => ({ member: b.member, amount: b.balance }))
    .sort((a, b) => b.amount - a.amount);
  const debtors = balances
    .filter((b) => b.balance < -0.005)
    .map((b) => ({ member: b.member, amount: -b.balance }))
    .sort((a, b) => b.amount - a.amount);

  const settlements: Settlement[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const debt = debtors[i];
    const credit = creditors[j];
    const transfer = round(Math.min(debt.amount, credit.amount));
    if (transfer > 0) {
      settlements.push({
        from: debt.member,
        to: credit.member,
        amount: transfer,
      });
    }
    debt.amount = round(debt.amount - transfer);
    credit.amount = round(credit.amount - transfer);
    if (debt.amount <= 0.005) i++;
    if (credit.amount <= 0.005) j++;
  }
  return settlements;
}

function SaldiPage({
  apartment,
  members,
  expenses,
  reimbursements,
  currentUserId,
}: {
  apartment: Apartment;
  members: Member[];
  expenses: Expense[];
  reimbursements: Reimbursement[];
  currentUserId: string;
}) {
  const balances = useMemo(
    () => computePerMemberBalances(members, expenses, reimbursements),
    [members, expenses, reimbursements],
  );
  const settlements = useMemo(() => computeSettlements(balances), [balances]);

  const hasData =
    (expenses.length > 0 || reimbursements.length > 0) && members.length > 0;

  return (
    <section className="layout layout-single" aria-label="Saldi del mese">
      <div>
        <div className="panel">
          <div className="month">{apartment.name} - saldi del mese</div>
          <h1>Saldi del mese</h1>
          <p className="lead">
            Vedi quanto ha pagato e quanto deve ogni coinquilino, e come pareggiare i
            conti con il minor numero di passaggi.
          </p>

          {!hasData ? (
            <div className="empty-state" style={{ marginTop: 20 }}>
              <strong>Saldi non disponibili</strong>
              <p>
                Aggiungi almeno una spesa nel mese per vedere i saldi e le proposte
                di pareggio.
              </p>
            </div>
          ) : (
            <>
              <section className="house-block" aria-label="Saldi delle persone">
                <h2>Saldi del mese</h2>
                <div className="balance-grid">
                  {balances.map((row) => (
                    <BalanceCard
                      apartment={apartment}
                      isMe={row.member.user_id === currentUserId}
                      key={row.member.user_id}
                      row={row}
                    />
                  ))}
                </div>
              </section>

              <section className="house-block" aria-label="Come pareggiare">
                <h2>Come pareggiare</h2>
                {settlements.length === 0 ? (
                  <p className="form-message success">
                    Tutti pari! Niente da pareggiare in questo mese.
                  </p>
                ) : (
                  <ul className="house-list">
                    {settlements.map((s, index) => (
                      <li className="house-row" key={index}>
                        <div className="settle-row">
                          <span>
                            <strong>{memberShortName(s.from)}</strong>{" "}
                            <span className="muted">deve</span>{" "}
                            <strong className="settle-amount">
                              {formatMoney(s.amount, apartment.currency)}
                            </strong>{" "}
                            <span className="muted">a</span>{" "}
                            <strong>{memberShortName(s.to)}</strong>
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="form-message" style={{ marginTop: 14 }}>
                  Quando uno fa il trasferimento (contanti, bonifico, ecc.),
                  registralo nella tab Rimborsi - il saldo si aggiornera di
                  conseguenza.
                </p>
              </section>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function BalanceCard({
  apartment,
  isMe,
  row,
}: {
  apartment: Apartment;
  isMe: boolean;
  row: MemberBalance;
}) {
  const balanceTone =
    row.balance > 0.005 ? "good" : row.balance < -0.005 ? "warn" : "neutral";
  const sign = row.balance > 0 ? "+" : row.balance < 0 ? "" : "";
  return (
    <article className="balance-card">
      <div className="balance-name">
        <strong>{memberShortName(row.member)}</strong>
        {isMe ? <span className="role-badge">Tu</span> : null}
        {row.member.role === "responsible" ? (
          <span className="role-badge">Responsabile</span>
        ) : null}
      </div>
      <dl className="balance-rows">
        <div>
          <dt>Pagato</dt>
          <dd>{formatMoney(row.paid, apartment.currency)}</dd>
        </div>
        <div>
          <dt>Quota</dt>
          <dd>{formatMoney(row.share, apartment.currency)}</dd>
        </div>
        <div>
          <dt>Saldo</dt>
          <dd className={`value ${balanceTone}`}>
            {sign}
            {formatMoney(row.balance, apartment.currency)}
          </dd>
        </div>
      </dl>
    </article>
  );
}

function memberShortName(member: Member): string {
  // Use the local part of the email as a short label until we add display names.
  const at = member.email.indexOf("@");
  if (at <= 0) return member.email;
  return member.email.slice(0, at);
}

function computeMonthlyTotals(
  expenses: Expense[],
  reimbursements: Reimbursement[],
  currentUserId: string,
) {
  let total = 0;
  let myPaid = 0;
  let myShare = 0;
  let myReimbursementsSent = 0;
  let myReimbursementsReceived = 0;
  for (const expense of expenses) {
    total += expense.amount;
    if (expense.paid_by === currentUserId) {
      myPaid += expense.amount;
    }
    for (const split of expense.expense_splits) {
      if (split.user_id === currentUserId) {
        myShare += split.share_amount;
      }
    }
  }
  for (const reimbursement of reimbursements) {
    if (reimbursement.paid_by === currentUserId) {
      myReimbursementsSent += reimbursement.amount;
    }
    if (reimbursement.paid_to === currentUserId) {
      myReimbursementsReceived += reimbursement.amount;
    }
  }
  const round = (n: number) => Math.round(n * 100) / 100;
  return {
    total: round(total),
    myBalance: round(
      myPaid + myReimbursementsSent - myShare - myReimbursementsReceived,
    ),
  };
}

function RimborsiPage({
  apartment,
  members,
  reimbursements,
  currentUserId,
  isResponsible,
  onAddReimbursement,
  onEditReimbursement,
  onDeleteReimbursement,
}: {
  apartment: Apartment;
  members: Member[];
  reimbursements: Reimbursement[];
  currentUserId: string;
  isResponsible: boolean;
  onAddReimbursement: () => void;
  onEditReimbursement: (r: Reimbursement) => void;
  onDeleteReimbursement: (r: Reimbursement) => Promise<void> | void;
}) {
  const canReimburse = members.length >= 2;

  return (
    <section className="layout layout-single" aria-label="Rimborsi del mese">
      <div>
        <div className="panel">
          <div className="month">{apartment.name} - rimborsi del mese</div>
          <h1>Rimborsi di questo mese</h1>
          <p className="lead">
            Quando qualcuno paga in contanti, fa un bonifico o restituisce dei
            soldi a un coinquilino, registralo qui. Si aggiornano i saldi.
          </p>

          <div className="actions">
            <button
              className="button primary"
              disabled={!canReimburse}
              onClick={onAddReimbursement}
              type="button"
            >
              + Registra rimborso
            </button>
          </div>

          {!canReimburse ? (
            <p className="form-message" style={{ marginTop: 16 }}>
              Per registrare un rimborso servono almeno 2 coinquilini in casa.
            </p>
          ) : reimbursements.length === 0 ? (
            <div className="empty-state" style={{ marginTop: 16 }}>
              <strong>Nessun rimborso ancora</strong>
              <p>Aggiungi il primo rimborso per vederlo apparire qui.</p>
            </div>
          ) : (
            <div className="expense-cards" style={{ marginTop: 20 }}>
              {reimbursements.map((r) => (
                <ReimbursementCard
                  apartment={apartment}
                  canModify={
                    r.created_by === currentUserId || isResponsible
                  }
                  key={r.id}
                  members={members}
                  onDelete={onDeleteReimbursement}
                  onEdit={onEditReimbursement}
                  reimbursement={r}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function ReimbursementCard({
  apartment,
  canModify,
  members,
  onDelete,
  onEdit,
  reimbursement,
}: {
  apartment: Apartment;
  canModify: boolean;
  members: Member[];
  onDelete: (r: Reimbursement) => Promise<void> | void;
  onEdit: (r: Reimbursement) => void;
  reimbursement: Reimbursement;
}) {
  const fromMember = members.find((m) => m.user_id === reimbursement.paid_by);
  const toMember = members.find((m) => m.user_id === reimbursement.paid_to);
  const fromLabel = fromMember ? memberShortName(fromMember) : "Sconosciuto";
  const toLabel = toMember ? memberShortName(toMember) : "Sconosciuto";

  async function handleDelete() {
    const confirmed = window.confirm(
      `Eliminare il rimborso di ${formatMoney(reimbursement.amount, apartment.currency)} da ${fromLabel} a ${toLabel}? L'operazione non si puo annullare.`,
    );
    if (!confirmed) return;
    await onDelete(reimbursement);
  }

  return (
    <article className="expense-card reimbursement-card">
      <div className="expense-avatar reimbursement-avatar" aria-hidden="true">
        →
      </div>
      <div className="expense-body">
        <div className="expense-title-row">
          <strong className="expense-title">
            {fromLabel} <span className="muted">→</span> {toLabel}
          </strong>
          <span className="expense-amount">
            {formatMoney(reimbursement.amount, apartment.currency)}
          </span>
        </div>
        <div className="expense-meta">
          <span>Rimborso</span>
          <span className="expense-dot">·</span>
          <span>{formatExpenseDate(reimbursement.paid_on)}</span>
          {reimbursement.note ? (
            <>
              <span className="expense-dot">·</span>
              <span>"{reimbursement.note}"</span>
            </>
          ) : null}
        </div>
        {canModify ? (
          <div className="card-actions">
            <button
              className="link-button"
              onClick={() => onEdit(reimbursement)}
              type="button"
            >
              Modifica
            </button>
            <span className="expense-dot">·</span>
            <button
              className="link-button danger"
              onClick={() => void handleDelete()}
              type="button"
            >
              Elimina
            </button>
          </div>
        ) : null}
      </div>
    </article>
  );
}

type PairwiseSuggestion =
  | { type: "owed"; amount: number; message: string }
  | { type: "warn"; amount: number; message: string }
  | { type: "even"; amount: number; message: string };

function computePairwiseSuggestion(
  members: Member[],
  expenses: Expense[],
  reimbursements: Reimbursement[],
  fromUserId: string,
  toUserId: string,
): PairwiseSuggestion | null {
  if (!toUserId) return null;
  const recipient = members.find((m) => m.user_id === toUserId);
  if (!recipient) return null;
  const recipientLabel = memberShortName(recipient);

  const balances = computePerMemberBalances(members, expenses, reimbursements);
  const settlements = computeSettlements(balances);

  // Does the current user owe the recipient?
  const owedToRecipient = settlements.find(
    (s) => s.from.user_id === fromUserId && s.to.user_id === toUserId,
  );
  if (owedToRecipient) {
    return {
      type: "owed",
      amount: owedToRecipient.amount,
      message: `Devi ${formatMoneyShort(owedToRecipient.amount)} a ${recipientLabel} questo mese. Questo rimborso chiudera o ridurra il debito.`,
    };
  }

  // Does the recipient owe the current user?
  const owedToMe = settlements.find(
    (s) => s.from.user_id === toUserId && s.to.user_id === fromUserId,
  );
  if (owedToMe) {
    return {
      type: "warn",
      amount: owedToMe.amount,
      message: `${recipientLabel} ti deve ${formatMoneyShort(owedToMe.amount)} questo mese, non il contrario. Sei sicuro di voler pagare?`,
    };
  }

  return {
    type: "warn",
    amount: 0,
    message: `Tu e ${recipientLabel} siete gia in pari questo mese. Non hai debiti aperti, sei sicuro di voler pagare?`,
  };
}

function formatMoneyShort(amount: number): string {
  return amount.toFixed(2);
}

function AddReimbursementSheet({
  apartment,
  editing,
  expenses,
  reimbursements,
  members,
  currentUserId,
  onClose,
  onSaved,
}: {
  apartment: Apartment;
  editing: Reimbursement | null;
  expenses: Expense[];
  reimbursements: Reimbursement[];
  members: Member[];
  currentUserId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = editing !== null;
  // When editing, the original sender is editing.paid_by. The form still acts
  // as "I sent this": only the creator or responsible can reach this UI.
  const effectiveSenderId = editing?.paid_by ?? currentUserId;
  const otherMembers = useMemo(
    () => members.filter((m) => m.user_id !== effectiveSenderId),
    [members, effectiveSenderId],
  );
  const [paidTo, setPaidTo] = useState(
    editing?.paid_to ?? otherMembers[0]?.user_id ?? "",
  );
  const [amount, setAmount] = useState(
    editing ? editing.amount.toFixed(2) : "",
  );
  const [paidOn, setPaidOn] = useState(editing?.paid_on ?? todayIso());
  const [note, setNote] = useState(editing?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const suggestion = useMemo(
    () =>
      isEdit
        ? null
        : computePairwiseSuggestion(
            members,
            expenses,
            reimbursements,
            currentUserId,
            paidTo,
          ),
    [isEdit, members, expenses, reimbursements, currentUserId, paidTo],
  );

  useEffect(() => {
    if (otherMembers.length > 0 && !otherMembers.find((m) => m.user_id === paidTo)) {
      setPaidTo(otherMembers[0].user_id);
    }
  }, [otherMembers, paidTo]);

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!supabase) {
      setError("Il backend non e collegato.");
      return;
    }

    if (!paidTo) {
      setError("Scegli a chi e stato pagato il rimborso.");
      return;
    }

    const numericAmount = Number(amount.replace(",", "."));
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError("L'importo deve essere un numero maggiore di zero.");
      return;
    }

    setIsSubmitting(true);
    const { error: rpcError } = isEdit
      ? await supabase.rpc("update_reimbursement", {
          p_id: editing!.id,
          p_paid_to: paidTo,
          p_amount: numericAmount.toFixed(2),
          p_paid_on: paidOn,
          p_note: note.trim() || null,
        })
      : await supabase.rpc("create_reimbursement", {
          p_paid_to: paidTo,
          p_amount: numericAmount.toFixed(2),
          p_paid_on: paidOn,
          p_note: note.trim() || null,
        });
    setIsSubmitting(false);

    if (rpcError) {
      setError(rpcError.message || "Non sono riuscito a salvare il rimborso.");
      return;
    }

    onSaved();
  }

  if (otherMembers.length === 0) {
    return (
      <div className="sheet-backdrop" onClick={onClose} role="presentation">
        <div
          className="sheet"
          onClick={(event) => event.stopPropagation()}
          role="dialog"
        >
          <div className="sheet-header">
            <h2>Registra rimborso</h2>
            <button className="link-button" onClick={onClose} type="button">
              Chiudi
            </button>
          </div>
          <p className="form-message">
            Servono almeno 2 coinquilini in casa per registrare un rimborso.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="sheet-backdrop" onClick={onClose} role="presentation">
      <div
        aria-labelledby="add-reimbursement-title"
        className="sheet"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="sheet-header">
          <h2 id="add-reimbursement-title">
            {isEdit ? "Modifica rimborso" : "Registra rimborso"}
          </h2>
          <button className="link-button" onClick={onClose} type="button">
            Chiudi
          </button>
        </div>

        <p className="form-message" style={{ marginBottom: 6 }}>
          {isEdit ? (
            <>
              Stai modificando un pagamento fatto da{" "}
              <strong>
                {memberShortName(
                  members.find((m) => m.user_id === effectiveSenderId) ??
                    members[0],
                )}
              </strong>
              .
            </>
          ) : (
            <>
              Stai registrando un pagamento che <strong>hai fatto tu</strong> a un
              coinquilino.
            </>
          )}
        </p>

        <form className="auth-form" onSubmit={handleSubmit}>
          <label>
            A chi hai pagato
            <select
              onChange={(event) => setPaidTo(event.target.value)}
              value={paidTo}
            >
              {otherMembers.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {memberShortName(m)}
                </option>
              ))}
            </select>
          </label>

          {suggestion ? (
            <div
              className={`form-message ${suggestion.type === "owed" ? "success" : suggestion.type === "warn" ? "error" : ""}`}
              role="status"
            >
              {suggestion.message}
              {suggestion.type === "owed" && suggestion.amount > 0 ? (
                <>
                  {" "}
                  <button
                    className="link-button"
                    onClick={() => setAmount(suggestion.amount.toFixed(2))}
                    type="button"
                  >
                    Usa importo suggerito ({formatMoney(suggestion.amount, apartment.currency)})
                  </button>
                </>
              ) : null}
            </div>
          ) : null}

          <label>
            Importo ({apartment.currency})
            <input
              autoFocus
              inputMode="decimal"
              onChange={(event) => setAmount(event.target.value)}
              placeholder="0.00"
              type="text"
              value={amount}
            />
          </label>

          <label>
            Data
            <input
              max={todayIso()}
              onChange={(event) => setPaidOn(event.target.value)}
              type="date"
              value={paidOn}
            />
          </label>

          <label>
            Nota (opzionale)
            <input
              maxLength={200}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Es. Contante per la bolletta"
              type="text"
              value={note}
            />
          </label>

          {error ? <p className="form-message error">{error}</p> : null}

          <button
            className="button primary auth-submit"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting
              ? "Sto salvando..."
              : isEdit
                ? "Salva modifiche"
                : "Salva rimborso"}
          </button>
        </form>
      </div>
    </div>
  );
}

function HousePage({
  apartment,
  members,
  currentUserId,
  onMembersChanged,
}: {
  apartment: Apartment;
  members: Member[];
  currentUserId: string;
  onMembersChanged: () => void;
}) {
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

    const invitesRes = await supabase
      .from("apartment_invitations")
      .select("id, email, token, status, created_at")
      .eq("apartment_id", apartment.id)
      .order("created_at", { ascending: false });

    setIsLoading(false);

    // Invitations are RLS-restricted to the responsible: a member sees nothing,
    // which is the intended behavior.
    if (!invitesRes.error) {
      setInvitations((invitesRes.data ?? []) as Invitation[]);
    } else {
      setInvitations([]);
    }

    onMembersChanged();
  }, [apartment.id, onMembersChanged]);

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
            maxLength={254}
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
      if (row?.status === "pending" && !row.is_expired) {
        setInvitePreview({ apartmentName: row.apartment_name });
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
        { redirectTo: PUBLIC_SITE_URL },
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

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`La password deve avere almeno ${MIN_PASSWORD_LENGTH} caratteri.`);
      return;
    }

    if (mode === "signup" && password !== passwordConfirm) {
      setError("Le due password non coincidono. Riprova.");
      return;
    }

    setIsSubmitting(true);

    const redirectUrl = pendingInviteToken
      ? `${PUBLIC_SITE_URL}?invite=${pendingInviteToken}`
      : PUBLIC_SITE_URL;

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
              ? `${invitePreview.apartmentName} ti aspetta. Accedi o crea il tuo account con l'email a cui era stato inviato il link, per entrare.`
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
                placeholder={`Almeno ${MIN_PASSWORD_LENGTH} caratteri`}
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

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`La password deve avere almeno ${MIN_PASSWORD_LENGTH} caratteri.`);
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
              placeholder={`Almeno ${MIN_PASSWORD_LENGTH} caratteri`}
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
  if (lower.includes("this email cannot be invited right now"))
    return "Non posso invitare questa persona ora. Potrebbe essere gia in casa o gia invitata.";
  if (lower.includes("invalid email")) return "L'email non sembra valida.";
  if (lower.includes("only the house responsible"))
    return "Solo il responsabile della casa puo invitare.";
  if (lower.includes("invitation already used"))
    return "Questo invito e gia stato usato da un'altra persona.";
  if (lower.includes("invitation canceled"))
    return "Questo invito e stato annullato.";
  if (lower.includes("invitation expired"))
    return "Questo invito e scaduto. Chiedine uno nuovo al responsabile.";
  if (lower.includes("invitation not found"))
    return "Questo link non e piu valido.";
  if (lower.includes("this invitation is for"))
    return "Questo invito non e per questo account. Apri il link con l'email a cui era stato inviato.";
  if (lower.includes("you are already in another apartment"))
    return "Sei gia in un'altra casa. Esci da quella prima di entrare qui.";
  if (lower.includes("too many invitations recently"))
    return "Hai creato troppi inviti di recente. Riprova tra qualche ora.";
  return message || "Qualcosa non ha funzionato. Riprova.";
}
