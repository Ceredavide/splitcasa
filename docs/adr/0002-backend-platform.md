# ADR 0002: Backend platform

**Date:** 2026-05-21
**Status:** accepted

## Context

SplitCasa needs personal accounts, apartment-only access, shared expense data, reimbursements, monthly periods, invitations, and receipt photo storage. The first version is for 4 roommates, so the backend should be simple to maintain and avoid unnecessary infrastructure.

## Decision

Use a dedicated Supabase project named SplitCasa as the backend for the first version. Supabase will provide user accounts, shared database storage, access control, and receipt photo storage.

## Alternatives considered

- Local-only storage: simpler at first, but it would not work for 4 roommates sharing data across devices.
- Custom backend from scratch: flexible, but too much complexity for a small first version.
- Separate services for accounts, database, and files: powerful, but harder to maintain than one integrated backend.

## Consequences

The app can use real online data from the first implementation slice, which avoids rebuilding later. The trade-off is that the project must be configured carefully so only apartment members can see private expenses and receipt photos. The project was created in the `eu-central-1` region.
