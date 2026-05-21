const pages = ["Dashboard", "Spese", "Rimborsi", "Saldi", "Casa"] as const;

const summaryCards = [
  { label: "Totale spese mese", value: "CHF 0.00", tone: "neutral" },
  { label: "Il tuo saldo", value: "CHF 0.00", tone: "good" },
  { label: "Rimborsi registrati", value: "0", tone: "neutral" },
  { label: "Stato mese", value: "Da configurare", tone: "warn" },
] as const;

const pageCards = [
  {
    title: "Spese",
    text: "Qui comparira il registro delle spese quando avremo creato il primo appartamento.",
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

export function App() {
  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand">
          <div className="mark">S</div>
          <span>SplitCasa</span>
        </div>
        <div className="user">
          Appartamento non ancora creato
          <br />
          Prima versione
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
            <div className="month">Mese corrente - da configurare</div>
            <h1>Conti di casa chiari, divisi in pagine semplici.</h1>
            <p className="lead">
              Questa e la prima base visiva di SplitCasa. I dati reali appariranno qui dopo
              la creazione dell'appartamento e del primo accesso.
            </p>

            <div className="actions">
              <button className="button primary" type="button">
                + Aggiungi spesa
              </button>
              <button className="button secondary" type="button">
                Registra rimborso
              </button>
            </div>

            <div className="stats">
              {summaryCards.map((card) => (
                <article className="card" key={card.label}>
                  <div className="label">{card.label}</div>
                  <div className={`value ${card.tone}`}>{card.value}</div>
                </article>
              ))}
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
