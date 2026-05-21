---
name: troubleshooting-guide
description: Use this when the user reports an error, bug, broken setup, failed command, unexpected behavior, failed test, or when the app does not work.
---

# Troubleshooting Guide

Help a non-programmer understand and fix problems step by step.

This skill is the non-programmer troubleshooting workflow. Use it when manual behavioral testing reveals an error or unexpected behavior. It explains the likely cause and proposed fix in plain language a non-programmer can evaluate without reading code or stack traces.

Use this skill when the user reports an error, bug, broken setup, failed command, unexpected behaviour, or when the application does not work — and the user is a non-programmer who cannot read code-level diagnostics. If Superpowers debugging skills are available, they may be used internally for deeper diagnosis, but this skill controls the user-facing explanation and the one-fix-at-a-time recovery loop.

## Rules

- Do not make large unrelated changes.
- Explain the problem in simple language.
- Investigate before changing code.
- Fix one likely cause at a time.
- Prefer the smallest safe change.
- After each fix, explain how the user can test it.
- If the issue is caused by external tools, accounts, permissions, deployment, or infrastructure, say so clearly.
- Do not ask the user to approve low-level technical fixes they cannot reasonably evaluate.
- Choose the smallest safe fix, explain it simply, and keep the user's testing steps concrete.

## Process

1. Identify the error or symptom.
2. Explain what it probably means in simple language.
3. Inspect the relevant files, commands, logs, or configuration.
4. Propose one likely fix.
5. Apply the smallest safe change.
6. Tell the user exactly how to test again.
7. If the first fix does not work, continue with the next likely cause.

## Local Testing Guidance

After a fix, provide concrete testing instructions.

Include when possible:

- the command to run, only if the user truly needs to run one;
- the local URL to open;
- the page or feature to test;
- the expected result;
- what error or behavior the user should report if it still fails.

## Output

After troubleshooting, provide:

- what was wrong;
- what was changed;
- how to test;
- what to do if the problem continues.

When possible, start or verify the local app yourself and give the user the URL to open.
