# Eutaxia — Design guide

Reference for anyone writing UI in `frontend/`. It is not an aspirational style guide: these are the rules that keep the identity stable when more than one person touches the code.

If something is not here, ask before inventing a token.

---

## Context

Eutaxia is a desktop app for developers that runs a local AI model. The user leaves it open for hours, full screen, while working on something else. That drives almost every decision below: high density, dark background, scarce color.

**Dark-first, not dark-mode.** Dark mode is the product. The light theme exists because shadcn's tokens require it, but it is not the use case we optimize for.

---

## 1. Color

### The rule

Never write a raw Tailwind scale. No `bg-zinc-900`, no `text-amber-400`, no `border-neutral-800`.

Every color comes from a semantic token. The base is neutral: color appears only when it carries information.

| Color | Token | Use |
|---|---|---|
| neutral | `background`, `card`, `foreground`, `muted-foreground`, `primary` | Secondary buttons, filters, capability labels, sizes |
| brand | `brand`, `brand-foreground`, `brand-muted`, `logo` | Main action (the only fill per view), 1–2px lines (sidebar, tab, focus, caret), work in progress; `logo` only for the logo bars |
| success | `success`, `success-muted` | Fits the hardware, successful run, passed evaluation |
| warning | `warning`, `warning-muted` | Barely fits, needs attention |
| error | `destructive`, `destructive-muted` | Does not fit, failed, destructive actions |

Also:

- Status badges: `*-muted` background and full-color text (`<Badge variant="success">`).
- Selected filter: `bg-accent border-foreground text-foreground` (`FilterChip`).
- Disabled button: outline and `muted-foreground` text, no fill (`ui/button`). The exception is the chat's Send, which stays dimmed red when disabled.
- Cards and inputs have a border (`border-border`, `border-input`).
- Node, file and result types use `chart-1` to `chart-5`; rendered documents use `bg-paper`.

If you need a color no token covers, the problem is the design, not the token. Bring it up for discussion instead of hardcoding a hex.

### The brand is red, the interface is neutral

Dose: at most one `--brand`-filled element per view (the main action); the rest of the red is a 1–2px line.

`--brand` is used for:

- The main action button (`Button` default): `brand` fill, `brand-foreground` text.
- Active sidebar item: 2px left bar, over `bg-sidebar-accent` (`AppSidebar`).
- Active tab: 2px underline, over `bg-accent` (`tab-underline`).
- 1px focus ring on inputs and the composer, and the text caret.
- Spinners (`LogoLoader`) and running flows or agents.

`--logo` (the stronger red) is only for the two bars of the logo; the rest of the shape uses `foreground`.

No red: switches (on `foreground`/`background`, off `border`), selected filters and chips (`foreground` border, `accent` fill), secondary buttons (neutral outline), the composer border at rest, icons, links (neutral and underlined), text selection and progress.

Errors: `destructive` as outline or text, always with an icon and a message, never color alone. No destructive button is filled, so it cannot be mistaken for the main action.

### Neutral base

Neutrals are slightly cool grays. Do not mix Tailwind scales with the tokens.

---

## 2. Typography

Two families, three sizes. More than that is noise.

### Families

**Inter** (`font-sans`): all interface and conversation text.

**JetBrains Mono** (`font-mono`): machine territory. This is not decorative: monospace marks what the system runs or identifies, not what it says.

Goes in mono:
- Plugin names (`FileSearchPlugin`)
- Shell commands and their output
- File paths
- Node states, IDs, technical values

Does not go in mono:
- Prose, not even the agent's
- Button labels
- Error messages addressed to the user

### Loading

Both families are self-hosted through Fontsource, imported at the top of `src/index.css`.

**Never add a font through the Google CDN.** The app runs offline; an external link breaks it without a network and leaks a request on every launch, which contradicts the product premise.

Only these two families. If the shadcn preset drags in a third (Geist, for example), remove it: it is dead weight in the binary.

### Scale

| Role | Class | Use |
|---|---|---|
| System | `text-xs font-mono` | Labels, plugin names, timestamps |
| Body | `text-sm` | Chat messages, general text |
| Input | `text-base` | Only the chat input |
| Display | `text-display text-lg` | Section titles |

`text-sm` for the body is deliberate: the app is dense and 16px wastes vertical space in a desktop window.

### Display

`text-display` is declared as a Tailwind utility in `index.css` (weight 600, tight tracking). It is the only place where the typography draws attention to itself: reserve it for headings, not for emphasis inside a paragraph.

It is a `@utility` and not a loose class on purpose. A class outside the layers beats Tailwind utilities by cascade-layer precedence, so `className="text-display font-normal"` would ignore `font-normal` with no visible explanation. As a utility it behaves like any other and can be overridden.

The wordmark is not set in text: `<Logo withWordmark />` draws it from the brand SVG (outlined), so it does not depend on the font.

---

## 3. Logo

A block-built phoenix on an 8×8 grid: six neutral blocks and two red pairs.

Usage rules:

- Use it from `@/components/Logo`. Do not copy the SVG into another file.
- The neutral blocks inherit `currentColor`; the red ones are always `fill-logo`.
- Animated, it alternates between the logo and its mirror every 1.2 s. With `prefers-reduced-motion` it stays still.
- The animation is only used as a loading indicator (`LogoLoader`); the new-chat logo stays still. Do not use `lucide-react` spinners.

The favicon and the app icons in `public/` are the same drawing with hardcoded colors (`#FAFAFA` and `#FF453A`) on `#0B0B0D`, because there are no tokens available there. The logo files for docs and marketing live in `brand/`.

---

## 4. Components

### Two folders, two rules

**`components/ui/`**: generated by the shadcn CLI. Do not edit it by hand unless you are sure you will never run `shadcn add` on that file again, because it overwrites without warning. If you need a new variant of a component, wrap it in your own. (The base components Button, Switch, Tabs, Input and Textarea carry the brand rules above and are already customized.)

**`features/<feature>/`**: our components, grouped by feature (`chats`, `executions`, `plugins`...):

```
features/chats/
├── api/            backend calls
├── components/     Chat.tsx, ChatInput.tsx ...
├── hooks/          useChatSession.ts
├── ChatsContext.tsx
└── types.ts
```

PascalCase, one per file, props explicitly typed with an interface such as `ChatWindowProps`. No `any`. Components shared by several features go in `components/`.

A feature's types go in its `types.ts`, not duplicated in each component. The `Message` type lives in `features/chats/types.ts`.

### Before installing a new component

The final binary embeds all of `dist/`. Today it is a few hundred KB and starts instantly; every unused dependency makes it worse for whoever downloads the installer.

Ask before adding. In particular, do not install `form`, `table`, `select` or `command` until there are real forms or tabular data.

---

## 5. State and structure

- Local state with `useState`. No Redux or Zustand.
- No form library. The chat input is the only "form" and is handled by hand.
- Tests with Vitest + Testing Library.
- No runtime CSS-in-JS. Everything is Tailwind.

When persistence or state shared between views shows up, we revisit. Not before.

---

## 6. Quality floor

These are not extras, they are requirements for any component that gets merged:

- **Visible keyboard focus.** Do not remove the `ring` from shadcn components.
- **`prefers-reduced-motion` respected** in any animation.
- **Empty states that invite action**, not ones that report there is nothing. An empty chat suggests what to ask.
- **Errors that say what happened and what to do.** They do not apologize and are not vague. "The plugin could not read the path" works; "Something went wrong" does not.
- **Active voice in controls.** The button says exactly what happens when pressed. A button that says "Run" produces a message that says "Ran", not "Sent".
- **Sentence case** across the whole interface. Neither Title Case nor ALL CAPS.

---

## 7. When in doubt

1. Does the color exist as a token? If not, do not use it.
2. Is it text the system runs or identifies? Mono. Is it text someone reads? Sans.
3. Is it in the list of `brand` uses? It may carry it. If not, it may not.
4. Are you about to install something? Ask.
