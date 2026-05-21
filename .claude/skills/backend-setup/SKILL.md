---
name: backend-setup
description: Use this when SPEC.md describes data that must persist or any login/access control, and the backend (Supabase by default) is not yet set up. Guides a non-programmer through creating a Supabase project and connecting it to the app.
---

# Backend Setup

Set up the real backend for a Virgilio project before the first slice that needs stored data or login.

This skill is the non-programmer-friendly provisioning workflow. The default backend is Supabase, already chosen in Architecture Selection.

## When To Use

Use this skill when:

- `SPEC.md` describes data that must persist or be shared (section 6, *Data the app remembers*);
- `SPEC.md` describes any login or access control (section 9, *Security and access control*);
- the project has no working backend credentials yet.

If the project already has working Supabase credentials, do not re-run provisioning. Move on to the slice.

## Core Rules

- A slice that needs stored data is not real until it runs against the real backend.
- Do not work around a missing backend with local files, in-memory state, or browser storage. A local store passes the manual testing gate while hiding that the real backend does not exist: it looks like progress, but it cannot be deployed, cannot be shared between users, and has to be rebuilt later. This is the most important failure to avoid here.
- Default to the hosted (online) free project. Do not ask a non-programmer to install Docker or run a local Supabase stack — it is heavier and fails in ways they cannot fix.
- Never commit credentials. Confirm the project's local environment file is ignored by Git before storing anything in it.

## What "Connected" Means

The backend is connected when the app has working Supabase credentials available — normally a project URL and key in a local environment file such as `.env.local`. That is the real gate. How the agent got there does not matter; the credentials being present and working does.

## Check Connector / MCP First

Before asking the user to create a Supabase project manually and copy keys, check whether a Supabase connector, plugin, or MCP is already configured for the project or the host tool:

1. If a Supabase MCP is configured with credentials, use it directly — create or select the project, provision tables, run setup actions through the MCP. No manual key entry is required.
2. If a Supabase plugin or connector exists in the host tool but credentials are missing, prompt for the smallest setup needed (often just connecting the user's existing Supabase account).
3. Only if no connector and no MCP are available, fall back to the manual *Provisioning Walkthrough* below.

The connector path is faster and reduces the surface where a non-programmer can paste keys in the wrong place. Prefer it when available.

After any setup performed via a connector, complete the *Supabase Dashboard Tour* so the user understands what was created.

## Provisioning Walkthrough

A Supabase project is created by a person, on the Supabase website — the agent cannot create the account. Guide the user in plain product language, not technical opt-in language:

```text
Before I build features that save data, we need a safe place to store it.
I will guide you, step by step:
1. Create a free account on supabase.com
2. Create a new project
3. Copy two keys from the project settings and paste them here
It takes about five minutes, and only has to be done once.
```

When the user provides the keys, store them in the project's local environment file, confirm that file is ignored by Git, and never commit credentials.

Local Supabase via Docker is an option only if the user is technical and explicitly asks for it.

## Using an MCP Connection When Available

If a Supabase MCP connection is available, use it to do the backend work directly — create tables, apply schema changes, inspect data. If no MCP is available, guide the user through the Supabase dashboard and write the schema as migration files instead.

The MCP is an accelerator for the agent, never the gate. The gate is always "the app is connected to a real backend", reachable with or without an MCP. Do not require a non-programmer to configure an MCP.

A Supabase MCP connection with a broad access token can create and delete database tables. Treat that token as a sensitive credential: never commit or expose it, and be deliberate with destructive schema actions.

## Supabase Dashboard Tour

After creating or modifying Supabase resources for the project (whether via MCP or via the user's manual setup), invite the user to inspect what was created in the Supabase dashboard. The point is product-understanding, not technical verification — the agent still verifies setup with tools.

Walk through each relevant area with one sentence on what it means for the app:

- **Project Overview**: project name, status, region.
- **Authentication**: where the app's users will appear once registration is built.
- **Table Editor**: where the app's tables live. List the tables created by name and what each holds.
- **Storage**: where uploaded files live. List any buckets created.
- **Policies / RLS**: where access rules are managed.

For each area, suggest what to look at and what NOT to change yet.

Example wording:

```text
Apri Supabase e seleziona il progetto.

1. Vai in Table Editor.
   Dovresti vedere le tabelle che abbiamo creato — qui vivranno i dati dell'app.

2. Vai in Storage.
   Dovresti vedere i bucket che abbiamo creato — qui verranno salvati i file caricati.

3. Vai in Authentication.
   Qui compariranno gli utenti quando creeremo account reali.

Non modificare nulla per ora: questa visita serve solo a capire dove sono finite le cose.
```

## Deployment Is Separate

Hosting on Vercel is not needed to build and test slices — the app runs locally with its dev server. Vercel matters only when the app goes live for real users. Do not block early slices on deployment; handle Vercel at the "going live" step, alongside the pending external review reminders.

## Output

After successful setup:

- the local environment file contains working credentials;
- the file is gitignored;
- the agent confirms briefly, in plain language, that the backend is ready;
- the agent moves on to the first slice that needed the backend.

If setup fails or stalls, explain the blocker in plain language and propose the next step — do not silently proceed to slice work without a connected backend.
