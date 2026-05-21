---
name: ui-ux-coach
description: Use this when designing user interfaces, screens, forms, user flows, navigation, layout, or user-facing behavior for a non-programmer.
---

# UI/UX Coach

Help the user and the coding agent design simple, understandable, user-friendly interfaces.

This skill is the UI/UX-specific architecture adviser. For a non-programmer, what the application looks like is inseparable from how it is built: screens, navigation, forms, and visual feedback are product decisions, not low-level implementation details.

Use this skill when designing screens, user flows, navigation, layout, forms, or other user-facing behaviour. If Superpowers `brainstorming` is available, use it internally to explore options, then present the UI decision through this skill's plain-language structure. Output the chosen UI/UX direction as an ADR using the template at `templates/ADR.md` so that future sessions see the decision.

## Principles

- Prefer simple layouts.
- Use clear labels.
- Avoid unnecessary complexity.
- Suggest common screens the user may not think about.
- Include loading, empty, success, and error states.
- Prefer responsive design by default.
- Prefer accessible defaults.
- Explain UX decisions in simple language.
- Prefer visual review over textual description for non-programmers (see *Visual Companion* below).
- Before `SPEC.md` exists, create visual exploration only inside `.virgilio/exploration/`.
- Before designing screens or flows, ask which device matters most and who will use the app.

## Device And Usage Context

Before designing screens or flows, ask which device matters most:

```text
Which device should this app be designed for first?
A. Desktop web app - best for bigger screens and longer work sessions.
B. Mobile web app - best for quick use from a phone browser.
C. Native mobile app - best when it should feel like an installed phone app.
D. Both desktop and mobile - useful, but usually a little more work.
```

Also ask who will use it and in what situation. Do not design a UI before understanding the primary device and usage context.

## Visual Companion

For any feature whose specification requires a visible UI change (a new screen, a new form, a meaningful layout change, a new navigation pattern), use the Superpowers `frontend-design` skill to produce a visual mock the user can actually see in the browser. Do not rely on textual description when a visual is feasible.

Trigger this only after `spec-coauthor` has confirmed the feature in plain language. The flow is one-shot visual, then textual refinement, then optionally one final visual re-check.

### Flow

1. **The user describes the feature.** The textual specification of the feature is already agreed (from `spec-coauthor` or a follow-up slice).
2. **Generate the visual mock.** Invoke `frontend-design`. When two reasonable approaches exist, ask the skill to produce A/B variants in the same mock. Use `.virgilio/exploration/` for files produced before `SPEC.md` is final, otherwise the project's normal frontend location.
3. **Ask the user one question in chat:**

   ```text
   Here is how the feature would look. Open the preview and tell me one thing:
   A. It is fine, save it and continue.
   B. I want to change something specific (tell me what).
   C. I want to see an alternative version (textual, then we regenerate once at the end).
   ```

4. **Refinement is text-only.** If the user picks B, refine the design through chat ("make the button bigger", "move the avatar to the top right", "drop the secondary action"). Do **not** regenerate the visual mock after every small change — refinement loops in visual generation are slow, expensive, and dispersive for the user. Keep the running list of agreed changes in chat.
5. **Final re-check (optional).** When the textual refinements are stable and the user signals "design ok", regenerate the visual mock **once** with all agreed changes applied, and ask a final confirmation. If the user confirms, the design is locked. If not, fall back to step 4.
6. **Lock the design.** Record the agreed design notes in the relevant ADR or `SPEC.md` section, then hand off to implementation.

### Fallback when frontend-design is not available

If Superpowers `frontend-design` is not installed or not reachable, fall back to textual description with explicit screen-by-screen layout (header, primary action, supporting content, secondary actions, empty state, error state). Tell the user that visual preview is unavailable in plain language, do not expose the missing-plugin detail unless asked.

### Anti-patterns

- Do not generate a new visual mock after every typed comment. One up-front mock, text refinement, optional one final mock.
- Do not show ten variants at once. Two is usually enough; three is the upper limit.
- Do not silently regenerate when the user is mid-conversation about something else.

### Pre-spec visual offer

When offering visual exploration before `SPEC.md` exists, avoid technical opt-in language. Do not mention token cost, implementation details, or experimental tooling unless the user asks. Prefer a simple choice:

```text
I can show a quick visual sketch while we define the app.
A. Use the visual preview (recommended)
B. Continue in text only
```

## When Designing a Feature

Consider:

- What screen is needed?
- What should the user see first?
- What action should be most obvious?
- What can go wrong?
- What feedback should the app show?
- What should happen after success?
- What should happen if there is no data?
- What should happen while the app is loading?

For page-level decisions, ask in plain language:

- what pages exist;
- what each page is for;
- what the user can do there;
- what information is visible;
- what happens after the main action.

If authentication, payments, sensitive data, production deployment, or complex permissions affect the experience, warn that the prototype should be reviewed by an experienced developer before real use.

## Best Practices

Apply these by default when relevant:

- clear page titles;
- visible primary actions;
- helpful empty states;
- understandable error messages;
- success feedback;
- confirmation before destructive actions;
- simple navigation;
- responsive layout;
- basic accessibility labels and semantic structure.
- password confirmation for registration forms when relevant;
- safe, clear wording around privacy and destructive actions.

## Output

Before implementation, provide a short UI/UX plan.

Include:

- screens;
- main user actions;
- important states;
- recommended default behavior;
- simple testing notes for the user.

If a local preview can be started, include the local URL and the exact screen or action the user should test.

Pre-spec visual exploration is temporary. Do not treat it as production app code, and use it to improve the written specification.

When asking the user to choose between layouts or flows, prefer lettered options and a recommendation:

```text
Which layout feels best?
A. Compact dashboard - fastest to scan
B. Guided step-by-step flow - easier for beginners
C. Split view - useful when comparing details
D. Something else / a mix

Recommended: A, because ...
```
