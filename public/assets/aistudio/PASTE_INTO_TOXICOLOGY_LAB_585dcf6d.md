# Paste guide: AVP100x → Toxicology Archive lab

## What's in this folder

- `1-full-avp-source/`: the full, working AVP100x project with the Crossover page already wired in. It builds clean (`vite build` and `tsc --noEmit` both pass).
- `2-crossover-drop-in/`: only the two new files, for merging into the Toxicology app if you'd rather not replace its code.
- `AI_STUDIO_PROMPT.md`: the prompt to paste into Google AI Studio.

## Option A: paste the full AVP source (fastest)

Use this if the Toxicology lab app is a fresh or small project.

1. Copy everything in `1-full-avp-source/` into the Toxicology lab folder, but keep the lab's own `.env.local` and its `GEMINI_API_KEY`.
2. Run:
   ```bash
   npm install
   npm run dev
   ```
3. Open `/?tab=crossover` to see the new page directly, or click **Crossover** in the navbar.

## Option B: drop the Crossover page into an existing Toxicology app

Use this if the lab already has its own pages and you only want the new page.

1. Copy `CrossoverScene.tsx` into `src/components/` and `CrossoverPage.tsx` into `src/pages/`.
2. Install the Three.js dependencies and the esbuild fix:
   ```bash
   npm install three@^0.175.0
   npm install -D @types/three@^0.175.0 esbuild@^0.28.2
   ```
3. Apply the patches below.

### Patch 1: `src/types/index.ts`

Add `'crossover'` to the `NavTab` union (keep your existing tabs):

```ts
export type NavTab = /* your existing tabs */ | 'crossover';
```

### Patch 2: `src/App.tsx`

Add the import:

```tsx
import { CrossoverPage } from './pages/CrossoverPage';
```

Add this block next to your other `activeTab === ...` renders:

```tsx
{activeTab === 'crossover' && (
  <CrossoverPage
    onSelectTab={handleSelectTab}
    onOpenWizard={() => setIsWizardOpen(true)}
    onOpenToxicology={() => {
      // Point this at the Toxicology Archive page in your lab, e.g. handleSelectTab('toxicology').
    }}
  />
)}
```

Use the real tab or route for the Toxicology Archive page. If the lab doesn't have one yet, leave the callback empty for now. It won't break the build.

### Patch 3: `src/components/Navbar.tsx`

Add one entry to the `navLinks` array. The desktop bar and the mobile drawer both loop this array:

```tsx
{ tab: 'crossover', label: 'Crossover', badge: 'Lab' }
```

### Patch 4 (only if you use the AVP sub-routes)

`CrossoverPage` calls `onSelectTab('playbooks')`, `onSelectTab('prompt-lab')`, and `onSelectTab('whats-new')`. Those tabs must exist in the lab's `NavTab` type and router. If they don't, remove those buttons from the AVP card in `CrossoverPage.tsx`.

## Check it works

- `npm run build` passes.
- `npx tsc --noEmit` passes.
- At 375px wide: the cards stack and slide, the pill toggle sits under the stage, and the ticker doesn't overflow.
- Arrow keys switch sides. Dragging on a phone switches sides and snaps back if the drag is short.
- With "reduce motion" on in your OS, the ticker and flash stop.

## Known gaps

- The Toxicology lab's own pages aren't in this bundle. The left card's buttons call `onOpenToxicology`, which is a placeholder until the real route is wired in.
- `bun.lock` in the AVP source is out of date. Use `npm install`, which generates `package-lock.json`.
- The `esbuild` bump from `^0.25` to `^0.28.2` fixes a peer conflict that stopped `npm install` in the original export. Keep it.
