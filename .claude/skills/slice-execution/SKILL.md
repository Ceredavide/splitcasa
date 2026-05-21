---
name: slice-execution
description: Use this when starting, building, or completing a single user-visible feature slice after SPEC.md is confirmed. Covers slice decomposition examples, commit-message style, end-of-slice product question, manual testing instructions, scope splitting, and recovery when a fix fails.
---

# Slice Execution

Guide the agent through one user-visible feature slice — from picking what counts as a slice, through building and testing it, to closing it with the right product-language question.

## When To Use

Use this skill when:

- `SPEC.md` is confirmed and the agent is about to start work on a single slice;
- the user describes a multi-feature request that needs to be split;
- a slice has just been built and the agent is preparing the manual testing instructions or the end-of-slice question;
- a fix during slice work has failed and recovery is needed.

## What Counts As A Slice

A slice is a thin vertical piece — data, logic, and user-visible behavior for one feature.

A slice should deliver a recognizable mini-feature the user would describe as "a thing the app can now do", not just an internal step toward one. Prefer one coherent flow over isolated tiny changes. The user should be able to understand a slice's purpose without being told which future slice will complete it.

### Good slice

- A user can create a shared group, add members, and record the first expense in it.

### Too small

- A button label changes.
- A saved item appears only in activity history.
- A state exists but cannot yet be acted on.
- A user can add an expense but cannot yet see the result.

### Upper bound

When a feature naturally requires 3-6 tightly connected steps to feel useful, implement them in the same slice, as long as the result can still be tested clearly and safely. As a practical upper bound, a slice should remain small enough that a non-programmer can manually test it in roughly 2-3 minutes following the instructions you provide. If the test would take longer, split the slice.

### Can-break-independently rule

If two pieces of behavior inside the same slice can break independently of one another — one works while the other does not — they are two slices, even when they feel conceptually close. Login and logout, signup and password reset, "add a member" and "remove a member" fall on opposite sides of this rule.

### Reporting

When reporting progress, describe each slice in terms of user-visible functionality, such as "a user can now add an expense and assign it to a group", rather than technical units like "implemented the expenses controller and migration".

## Scope Splitting

If the user's request contains multiple independent features, split it into small user-visible slices:

```text
This request contains several parts. To keep the project stable, we should build and verify one part at a time.
```

Then recommend the first slice in plain language. Do not implement multiple large features in one session.

## Manual Testing Instructions

After implementing a user-visible change, run the app locally when possible and provide concrete testing instructions.

Include when possible:

- the local URL;
- what page to open;
- what action to perform;
- what result to expect;
- what error or behavior to report if it fails.

Do not only say "test it". Tell the user exactly what to test. Do not ask the user to run CLI commands unless there is no reasonable alternative.

Example:

```text
To test this:
1. Open http://localhost:3000
2. Click "Create account"
3. Enter an email and password
4. Confirm that you see the dashboard
Expected result: the account is created and you are redirected to the dashboard.
```

## Commit Messages

Commit messages must describe what the user can now do, not which files changed.

Good:

```text
A user can add an expense to a group
```

Bad:

```text
Update components and routes
```

## Recovery Rule

If a change breaks an existing feature, attempt at most one targeted fix. If the first fix fails:

- stop;
- return only the current slice changes to the last known working version;
- explain the issue simply;
- choose a smaller next step.

Never revert unrelated user changes.

## End-Of-Slice Question

End-of-slice choices come only after:

- automated checks have passed where relevant;
- the app has been opened locally where possible;
- the user has received manual testing instructions;
- the user has confirmed the visible behavior works, or explicitly chooses to continue anyway.

At the end of a completed isolated implementation, do not ask technical Git questions.

Ask product-level questions instead:

```text
What should we do with this working version?
A. Use it as the main version - this makes the new feature part of the normal app.
B. Keep it as a separate preview - this keeps the current app unchanged for now.
C. Throw away this experimental version - this removes the work from this slice.
```

If the right next step is obvious and low risk, apply the safe default and explain it briefly.

## When Testing Reveals A Problem

If manual testing reveals an error or unexpected behavior, hand off to the `troubleshooting-guide` skill to diagnose and propose a fix in plain language. Stay within one slice; do not let troubleshooting expand into unrelated changes.
