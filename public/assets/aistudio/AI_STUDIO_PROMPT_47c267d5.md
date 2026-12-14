# Google AI Studio prompt: merge AVP100x into Toxicology Archive

Upload `1-full-avp-source/` (or its zip) and `2-crossover-drop-in/` to the Toxicology Archive app in AI Studio, then paste everything below the line.

---

You are updating the existing **Toxicology Archive** AI Studio app (Web3 research archive; dark black background, red crown logo, "Lab" button, "Sign in", and "Watch Breakdown / Explore Vault / How to Navigate" buttons). Keep everything that already works in it.

I'm also attaching the **Avp100x.ai** app source (React + Vite + Tailwind v4 + Express, with `motion`, `lucide-react`, and a Gemini server route). Its look is light/dark with an orange accent `#E06C47`.

## Goal

Add one new page, **Crossover**, to the Toxicology Archive app. It sits between the two worlds:

- **Left card: Toxicology Archive**, in the red `#E62B2B` theme. It opens the existing toxicology pages.
- **Right card: Avp100x.ai**, in the orange `#E06C47` theme. It opens the AVP content: Playbooks, Prompt Lab, What's New, and the "Set up my AI" wizard.

The two cards should feel like they complement each other. Keep both visual identities; don't blend them into one.

## Behaviour (must match exactly)

1. Default state: Toxicology is the front card (centred, full opacity). AVP sits to its right, scaled to 0.86, rotated, and dimmed.
2. Switching is a **slide with a flash**. The front card slides out to the left and the other slides in from the right. Clicking the dimmed card, pressing **← / →**, dragging the stage left or right (touch), or tapping the pill toggle all trigger the same swap.
3. Every switch fires a full-screen radial **flash** in the new side's colour, fading out over ~0.7s, plus a Three.js **shockwave ring** from the centre.
4. The pill toggle has a sliding highlight (`layoutId`) in the active colour.
5. Below the stage, a **ticker** scrolls endlessly: Toxicology Archive ◆ Evidence over hype ◆ Avp100x.ai ◆ Playbooks ◆ Prompt Lab ◆ …
6. Respect `prefers-reduced-motion`: turn off the ticker loop, the flash, and the springs, and drop the Three.js speed to about 25%.

## Three.js backdrop (required)

- Install `three` and `@types/three` (0.175.0 works).
- Use `CrossoverScene.tsx` as given. It renders a particle sphere, a red icosahedron wireframe (Toxicology), an orange torus-knot wireframe (AVP), mouse parallax, and the shockwave ring. It crossfades between the two objects when the side changes.
- Dispose all geometries, materials, and the renderer on unmount. Don't create a second WebGL context if the page re-renders.

## Motion (required)

- Import from `motion/react`: `motion`, `AnimatePresence`, `useReducedMotion`.
- Card transforms animate `x`, `scale`, `rotateY`, `opacity`, and `zIndex` with a spring (`stiffness: 240, damping: 26`).
- The stage uses `perspective: 1400px`.

## Layout

- Full-width section, min height `calc(100vh - 4rem)`, `#050507` background. The Three.js canvas is absolutely positioned behind everything.
- Header: small mono kicker "Crossover · Two archives, one signal", then a large display headline: "Evidence on the left. **Agents on the right.**" (the second half in orange).
- Cards: `w-[min(88vw,500px)]`, `rounded-[28px]`, glass (`bg-black/70 backdrop-blur-xl`), coloured border at 40% opacity, glow shadow on the front card.
- Toxicology card: "WEB3 RESEARCH ARCHIVE" label, title "Toxicology Archive", the existing description, "Watch Breakdown" (solid red pill) and "Explore Vault" (outlined), plus the 3-step footer (01 · 3-Step Filter · Incentives, load, real usage).
- AVP card: "CLAUDE AGENT HUB" label, title "Avp100x.ai" (with the orange `.ai`), description, a 2×2 grid of actions (Playbooks, Prompt Lab, **Set up my AI** solid orange, What's New), and a mono footer.
- Controls row: pill toggle (Toxicology ← | AVP100x →), hint text "← → keys to slide · drag or tap the cards on mobile".

## Accessibility and mobile

- Cards are `role="button"` with `tabIndex=0`, `aria-pressed`, and Enter/Space handling.
- Drag threshold: 80px. Use `dragSnapToOrigin`, so the stage springs back after the swap.
- Layout must hold at 375px wide. The stage height is `560px` on mobile and `580px` at `sm:` and up.
- Don't rely on hover for anything essential.

## Wiring

- Add `'crossover'` to the `NavTab` union.
- Add a `Crossover` item (badge "Lab") to the navbar links. Desktop and mobile drawer both loop the same array.
- In the App router, render `<CrossoverPage onSelectTab={...} onOpenWizard={...} onOpenToxicology={...} />` when the tab is `crossover`.
- `onOpenToxicology` must open the existing Toxicology Archive page or route. Use the real route from this app; don't invent one.
- Keep the existing Toxicology routes and the Gemini server route working. Don't rename existing files.

## Dependencies

- Fix the peer conflict in the AVP package: set `esbuild` to `^0.28.2`, since Vite 8 requires `esbuild` ^0.27 or ^0.28.
- Add `three` `^0.175.0` and `@types/three` `^0.175.0`.
- Use `motion` `^12` (already present).

## Before you write any code

Reply first with:
1. Your assumptions about the Toxicology app's existing routes and where the Navbar lives.
2. Any question about the files. Ask at most three.
3. A one-line confirmation that you will keep both visual identities.

Then build. When you're done, run `npm run build` and `npx tsc --noEmit`, both must pass, and list every file you changed.

## Secrets

Don't hard-code any API key. `GEMINI_API_KEY` comes from the AI Studio Secrets panel, as in the original app.
