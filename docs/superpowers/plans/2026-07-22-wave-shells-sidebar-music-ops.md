# Wave shells sidebar + music-ops density Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give admin a left sidebar curator console and densify web listener/creator music-ops UI using real API data and Wave corporate colors.

**Architecture:** Rebuild `apps/admin` shell from top nav to sidebar + denser dashboard from existing admin fetches. Regroup `AppShell` nav labels; tighten creator dashboard tables from existing `listCreatorTracks` / inbox / stats. No new Nest analytics endpoints.

**Tech Stack:** Next.js App Router, CSS modules (admin), Tailwind + shadcn (web), Clerk.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-07-22-wave-shells-sidebar-music-ops-design.md`
- Real API data only; honest empty states; no fake gender/geo/device charts
- Admin colors: VHS tokens (`--color-charcoal`, `--color-magenta`, `--color-orange`, `--color-yellow`, `--color-beige`, `--color-red`) — not indigo
- Web primary remains `#B026FF` / existing CSS vars; charcoal sidebars
- Solid colors on product surfaces (no decorative gradient KPI bars if replacing them)
- Prefer existing patterns; no Phase 5+ scope
- Commits scoped per task

---

## File structure

```
apps/admin/src/components/Nav.tsx                    # sidebar nav
apps/admin/src/components/Nav.module.css
apps/admin/src/components/admin-shell.module.css      # row layout
apps/admin/app/(admin)/layout.tsx                    # unchanged structure if Nav is sidebar
apps/admin/app/(admin)/dashboard/page.tsx            # dense panels
apps/admin/src/components/admin-pages.module.css     # table/panel helpers
apps/web/src/components/AppShell.tsx                 # nav groups
apps/web/app/(creator)/creator/page.tsx              # denser tables / KPIs
```

---

### Task 1: Admin sidebar shell

**Files:**
- Modify: `apps/admin/src/components/Nav.tsx`
- Modify: `apps/admin/src/components/Nav.module.css`
- Modify: `apps/admin/src/components/admin-shell.module.css`
- Modify: `apps/admin/app/(admin)/layout.tsx` (only if class names need update)

**Interfaces:**
- Produces: Left sidebar with grouped links; `UserButton` at bottom; active state via `usePathname` (client nav) or plain links with CSS

- [ ] **Step 1: Convert shell to horizontal flex row**

In `admin-shell.module.css`:

```css
.shell {
  min-height: 100vh;
  display: flex;
  flex-direction: row;
  align-items: stretch;
  background: var(--color-charcoal);
}

.main {
  flex: 1;
  min-width: 0;
  padding: var(--space-lg);
  background: color-mix(in srgb, var(--color-charcoal) 88%, black);
}
```

- [ ] **Step 2: Rewrite Nav as sidebar**

`Nav.tsx` — use client if highlighting active route:

```tsx
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { UserButton } from '@clerk/nextjs';
import styles from './Nav.module.css';

const GROUPS = [
  {
    title: 'Overview',
    links: [{ href: '/dashboard', label: 'Dashboard' }],
  },
  {
    title: 'Music ops',
    links: [
      { href: '/charts', label: 'Charts' },
      { href: '/partners', label: 'Partners' },
    ],
  },
  {
    title: 'Commission',
    links: [
      { href: '/commission', label: 'Campaigns' },
      { href: '/commission/new', label: 'Open campaign' },
    ],
  },
  {
    title: 'Trust',
    links: [{ href: '/claims', label: 'Contested claims' }],
  },
];

export function Nav() {
  const pathname = usePathname();
  return (
    <aside className={styles.sidebar}>
      <div className={styles.brand}>
        <span className={styles.brandMark}>Wave</span>
        <span className={styles.brandSub}>Curator</span>
      </div>
      <nav className={styles.nav}>
        {GROUPS.map((group) => (
          <div key={group.title} className={styles.group}>
            <p className={styles.groupTitle}>{group.title}</p>
            {group.links.map((link) => {
              const active =
                link.href === '/dashboard'
                  ? pathname === '/dashboard'
                  : pathname === link.href || pathname.startsWith(`${link.href}/`);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={active ? styles.linkActive : styles.link}
                >
                  {link.label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className={styles.footer}>
        <UserButton />
      </div>
    </aside>
  );
}
```

- [ ] **Step 3: Sidebar CSS with magenta active (not indigo)**

```css
.sidebar {
  width: 240px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
  padding: var(--space-md);
  border-right: 1px solid color-mix(in srgb, var(--color-magenta) 35%, transparent);
  background: #121212;
}

.brandMark {
  font-family: var(--font-display);
  color: var(--color-magenta);
  font-size: 1.25rem;
}

.brandSub {
  display: block;
  font-size: 0.7rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--color-muted);
}

.groupTitle {
  margin: 0 0 var(--space-xs);
  padding: 0 var(--space-sm);
  font-size: 0.65rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--color-muted);
}

.link,
.linkActive {
  display: block;
  padding: var(--space-sm) var(--space-sm);
  border-radius: 8px;
  text-decoration: none;
  color: var(--color-beige);
  font-size: 0.9rem;
}

.link:hover {
  background: color-mix(in srgb, var(--color-magenta) 14%, transparent);
}

.linkActive {
  background: color-mix(in srgb, var(--color-magenta) 28%, transparent);
  color: var(--color-white);
  box-shadow: inset 3px 0 0 var(--color-magenta);
}

.footer {
  margin-top: auto;
  padding-top: var(--space-md);
  border-top: 1px solid color-mix(in srgb, var(--color-muted) 40%, transparent);
}

.nav {
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
  flex: 1;
}

.group {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
```

Remove obsolete `.header` top-bar rules.

- [ ] **Step 4: Manual smoke** — open `http://localhost:3002/dashboard`; sidebar visible; links navigate

- [ ] **Step 5: Commit**

```bash
git add apps/admin/src/components/Nav.tsx apps/admin/src/components/Nav.module.css apps/admin/src/components/admin-shell.module.css
git commit -m "feat(admin): replace top nav with curator sidebar shell"
```

---

### Task 2: Admin dashboard music-ops density

**Files:**
- Modify: `apps/admin/app/(admin)/dashboard/page.tsx`
- Modify: `apps/admin/src/components/admin-pages.module.css`

**Interfaces:**
- Consumes: `fetchAdminCampaigns`, `fetchContestedClaims`, `fetchPartners`
- Produces: KPI row + tables/panels; empty states when arrays empty

- [ ] **Step 1: Add table/panel utility classes** in `admin-pages.module.css` if missing:

```css
.table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.875rem;
}

.table th,
.table td {
  text-align: left;
  padding: var(--space-sm);
  border-bottom: 1px solid color-mix(in srgb, var(--color-muted) 35%, transparent);
}

.table th {
  color: var(--color-muted);
  font-weight: 600;
  font-size: 0.7rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.panelGrid {
  display: grid;
  gap: var(--space-md);
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  margin-top: var(--space-lg);
}

.empty {
  color: var(--color-muted);
  font-size: 0.875rem;
  margin: 0;
}
```

- [ ] **Step 2: Expand dashboard page**

Keep KPI cards. Below them, render:

1. **Campaigns** — table of `campaigns.slice(0, 8)` with columns Status, Track ID, Shortlist size, Updated → link `/commission/[id]`
2. **Contested** — list titles from `contested` or empty copy
3. **Partners** — name, slug, `ingestJobCount`
4. **Charts ops** — panel with links to `/charts` (freeze/recompute live there; do not duplicate POST forms unless already trivial)

Use `StatusPill` where status strings exist.

- [ ] **Step 3: Smoke** — dashboard shows real counts; empty lists show empty copy when seed has no contested

- [ ] **Step 4: Commit**

```bash
git add apps/admin/app/(admin)/dashboard/page.tsx apps/admin/src/components/admin-pages.module.css
git commit -m "feat(admin): densify dashboard with campaigns partners and claims panels"
```

---

### Task 3: Web AppShell nav regroup

**Files:**
- Modify: `apps/web/src/components/AppShell.tsx`

**Interfaces:**
- Same hrefs; new group titles Listen / Library / Create

- [ ] **Step 1: Replace MAIN_NAV / COLLECTION_NAV structure**

```tsx
const LISTEN_NAV = [
  { href: '/discover', label: 'Discover', icon: LayoutGrid },
  { href: '/browse', label: 'Browse', icon: Search },
  { href: '/charts', label: 'Charts', icon: TrendingUp },
  { href: '/commission', label: 'Commission', icon: Sparkles },
];

const LIBRARY_NAV = [
  { href: '/library', label: 'Library', icon: Heart },
  { href: '/profile', label: 'Profile', icon: UserRound },
];

const CREATE_NAV = [
  { href: '/creator', label: 'Creator studio', icon: Mic2 },
  { href: '/studios', label: 'AI studios', icon: Building2 },
];

const MOBILE_NAV = [...LISTEN_NAV, ...LIBRARY_NAV, ...CREATE_NAV];
```

Render three labeled groups in the aside (mirror existing map pattern). Keep player footer and search.

- [ ] **Step 2: Smoke** — `http://localhost:3001/discover` sidebar groups look correct; active states work

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/components/AppShell.tsx
git commit -m "feat(web): regroup listener sidebar into Listen Library Create"
```

---

### Task 4: Creator dashboard densify

**Files:**
- Modify: `apps/web/app/(creator)/creator/page.tsx`

**Interfaces:**
- Consumes existing `listCreatorTracks`, `listCreatorInbox`, `getCreatorStats`
- Produces: clearer KPI hints; recent tracks table (or tighten `CreatorTrackList` slice); claim preview already present — ensure visible above the fold

- [ ] **Step 1: Remove decorative gradient under KPI cards** (solid color rule)

Replace:

```tsx
<div className="mt-4 h-10 rounded-md bg-linear-to-r from-primary/20 via-primary/5 to-transparent" />
```

with a solid accent bar:

```tsx
<div className="mt-4 h-1 rounded-full bg-primary/40" />
```

- [ ] **Step 2: Add recent tracks panel**

If not already prominent, render a compact table of `tracks.slice(0, 8)` with title, status, `generationPlatform?.name ?? 'Not set'`, link to `/creator/tracks/[id]`. Keep full `CreatorTrackList` or replace duplicate — prefer one clear “Recent tracks” table + “View all” link to `/creator/tracks` if that route exists; else link to library section on same page.

- [ ] **Step 3: KPI labels** — ensure counts include attributed/draft vs published from real `tracks` / `stats` (no invented metrics)

- [ ] **Step 4: Smoke** — signed-in `/creator` shows KPIs + recent tracks + claims

- [ ] **Step 5: Commit**

```bash
git add apps/web/app/(creator)/creator/page.tsx
git commit -m "feat(web): densify creator dashboard track ops without fake analytics"
```

---

### Task 5: Smoke checklist + README note

**Files:**
- Modify: `apps/admin/README.md` (portal sections — note sidebar)
- Optional one-line in root README if admin smoke mentions layout

- [ ] **Step 1: Update admin README** — sidebar groups listed; dashboard panels described

- [ ] **Step 2: Manual** — admin `:3002` + web `:3001` both look on-brand

- [ ] **Step 3: Commit**

```bash
git add apps/admin/README.md
git commit -m "docs(admin): document curator sidebar and dense dashboard"
```

---

## Spec coverage

| Spec item | Task |
|-----------|------|
| Admin left sidebar + groups | 1 |
| Admin dashboard real panels | 2 |
| Web AppShell regroup | 3 |
| Creator densify / no fake charts | 4 |
| Docs / smoke | 5 |

## Self-review

- No new Nest analytics endpoints
- Magenta/charcoal admin; Wave purple web primary preserved
- Placeholder scan: none intentional

---

## Execution handoff

Plan complete and saved to `docs/superpowers/plans/2026-07-22-wave-shells-sidebar-music-ops.md`.

**Two execution options:**

1. **Subagent-Driven (recommended)** — fresh subagent per task, review between tasks  
2. **Inline Execution** — run tasks in this session with checkpoints  

Which approach?
