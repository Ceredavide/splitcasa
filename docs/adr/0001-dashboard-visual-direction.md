# ADR 0001: Visual direction and navigation

**Date:** 2026-05-21
**Status:** accepted

## Context

SplitCasa should feel beautiful and polished, but still remain practical for 4 roommates using it from phone and computer. The dashboard is the first screen people see, so it needs to explain the current month quickly without feeling crowded. The user reviewed a visual mockup and asked for tab bar navigation, multiple pages, and dark mode.

## Decision

Use a dark mode interface with soft cards, tab bar navigation, and multiple focused pages for the first version. The main pages are Dashboard, Spese, Rimborsi, Saldi, and Casa. The dashboard should show the current month, the user's balance, total monthly spending, recent expenses, reimbursement status, and a clear action to add a new expense.

## Alternatives considered

- Compact dashboard: fastest to scan, but less polished and less aligned with the desired "beautiful and curated" feeling.
- Register-style dashboard: strong for long expense lists, but weaker as a friendly first screen.
- Light mode dashboard: clear and friendly, but the approved dark version feels more distinctive and more like a finished app.

## Consequences

The app gets a clear and pleasant first impression while keeping the main actions easy to find. The tab bar prevents the dashboard from carrying every feature at once. The trade-off is that the design needs careful spacing on small screens so the cards and bottom navigation do not hide important actions.
