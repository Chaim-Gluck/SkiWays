# SkiWays UI & UX Style Guide

The SkiWays UI uses **React + TypeScript (strict) + Vite + Material UI (MUI)** with a shared
light/dark theme. This guide describes the look & feel to keep. It is about **presentation
only** — read §0 first; it overrides everything else here.

## 0. Non-negotiable: do not harm functionality, algorithms, or logic
Visual/UX work is **purely presentational**. When styling, you MUST:
- **Never change** routing/graph/geo/ETA/navigation math, geolocation, state transitions, or
  module public signatures to make something look a certain way. Styling wraps/re-arranges
  existing output; it does not rewrite what produces it.
- **Keep logic in pure modules** (`src/routing`, `src/state`, `src/hooks`, the `pipeline/`).
  Components render and dispatch; they do not contain algorithms.
- Make **surgical, reversible** changes; don't refactor unrelated code "while you're there".
- **Verify behavior is unchanged**: `npm run build` (tsc -b + vite) and `npm run lint` must
  stay green, and routing/nav must behave exactly as before.
- If a visual request seems to require a logic change, **stop and ask**.

## 1. Going forward (convention)
**New or changed UI uses MUI components + the theme tokens, following this guide, whenever
possible** — not ad-hoc CSS. Prefer the theme + `sx` prop over new CSS files/classes.

## 2. What MUI owns vs. what stays CSS
MUI can only style **React DOM**. The map visuals are **MapLibre GL** and are *not* reachable
by MUI — style those with tokenized CSS.
- **MUI ("chrome")**: top `AppBar`, the left controls panel / mobile bottom sheet, the 5
  `Accordion` cards and their contents, Route options, the floating **nav banner** (`Paper`),
  the map **legend** and **layer selector** (`Paper` overlays), and notifications
  (`Snackbar`/`Alert`, `Dialog`).
- **CSS, tokenized** (MapLibre-coupled, drawn on the map): the **location puck**, **nav
  arrow**, **accuracy circle**, on-map **direction arrows**, **route lines**, **piste
  badges/shields**, and **pin hints**. These must read over the *unchanging* map tiles in both
  themes (white borders / shadows / bright accent) — do **not** tie them to the light panel
  colour or they vanish over a light map.

## 3. Theme & tokens
- `src/themeStyles.ts` defines the palette and shared MUI styles. `src/theme.tsx`
  mirrors the tokens onto CSS variables (`--bg`, `--panel`, `--panel2`, `--text`,
  `--muted`, `--line`, `--accent`, `--primary`, `--glass`) so the map-overlay CSS follows the
  theme. Use `useThemeMode()` for the light/dark toggle (persisted to `localStorage`).
- **Light + dark** both supported. Default is dark. `--glass` is the translucent panel used by
  map overlays so they stay legible over the map.

## 4. Visual language
- **Clean, flat, modern.** Cards are `Paper elevation={0}` + a `1px solid divider` border +
  rounded corners. Reserve elevation/shadow for genuinely floating things (nav banner, map
  overlays, bottom sheet).
- **Primary buttons** use the shared contained-primary style: deep blue with white text.
  Selected bottom tabs use the same palette's blue tint and accent text. Keep disabled and
  destructive styles distinct. The **orange `--accent`** is the route/warm highlight.
  Disabled shared action rows are muted, with no hover highlight or default chevron.
  Slope colours (green/blue/red/black) are **semantic** — keep them, and
  keep black legible (a colour dot + normal text, or a ring, not black-on-dark).
- **Terrain inspection:** Tap visible pistes and lifts while browsing at resort zoom.
  If the tap is ambiguous, let the skier choose. Keep **Tap pistes and lifts for details**
  in **More** only, and keep pin placement and guidance separate. Show operating status
  separately from personal closures and avoids. Use outlined pills for reported open
  (green), partially open (amber), and closed (red); show unknown as neutral text.
  Show a lift's recorded ride time as minutes and seconds (e.g. **8 min 54 sec**),
  without queue time. Keep route and guidance times at their existing precision.
  Mark selected terrain with a strong tap dot and a soft slate halo that preserves the
  original line color and dashes. Route steps have a thin trailing chevron; select one
  to highlight it on the map. On eligible steps, selection reveals the personal actions
  directly below the row. Use short labels and keep the buttons in one row; let
  their labels wrap on narrow screens without shrinking their targets. **View on map** frames the highlighted segment and
  closes the mobile sheet without clearing the selected step. The terrain card
  uses the same neutral outlined buttons for personal actions, inside a compact disclosure.
- **Personal exclusions:** Manual marks expire at resort-local midnight. Avoids persist,
  keep normal terrain colors, and use a neutral text label on the optional map layer.
  A closure takes priority over an avoid marker. Backup, restore, and reset treat these
  as separate categories.
- **Route direction:** Use thin white chevrons that span the orange preview highlight.
  Repeat them along the route with closer spacing as the user zooms in, without
  breaking the difficulty colors. Omit arrows on shared return segments.
- **Big, glanceable numbers** for what a skier reads at a glance (next distance, ETA, speed).
- **Icons**: MUI icons, consistent, paired with a text label where space allows.
- **Map ink:** Solid, zoom-scaled pistes and longer purple lift dashes are shared across
  basemaps. Satellite adds a light casing to marked pistes only. Keep off-piste dashed,
  selected routes orange-cased, and closure marks distinct. `mapInk.ts` shares the line
  vocabulary with the legend; blue means browsing location, orange means active guidance.

## 5. Layout
- **Map-first.** The map fills the screen; UI floats over/beside it.
- **Map tools:** Layers, Legend, Locate, and Share use the same rounded-square buttons.
  Keep their physical positions in both languages. The closed resort picker
  looks like a labeled outline field; the popover keeps country flags and identifies the
  current resort. The zoomed-out map uses a dismissible hint that points to the map flags
  and the resort picker in the header. Layers group basemap, terrain, and
  overlays. The legend groups rated pistes and lifts first, then other line styles and
  routes/closures. Among the piste swatches, only black gets a light outline.
- **Share a point:** The popover aligns with the top of the right-hand map controls.
  Use a bordered header with a dismiss button and a rounded, divided group for the
  two icon-led choices. Keep the native sharing flow unchanged.
- **Shared destination:** Show the received place name in a compact card over the
  map, with separate **Show on map** and **Navigate here** actions. Map inspection centers
  the original shared coordinates without requesting GPS or planning a route.
- **Desktop/tablet (>820px)**: persistent **left panel** + top `AppBar`.
- **Mobile (≤820px)**: full-screen map, four fixed tabs (**Plan / Resort / Closed / Filters**),
  and a non-modal bottom sheet above the tabs. The sheet keeps one fixed height and scrolls
  internally so switching tabs doesn't move the map.
- **Task first.** Plan groups Start, Destination, and Departure in that order, with one row
  per field. Start and Destination share the same choice-first picker and use **Set** before
  a point is selected and **Change** afterward. Show ordered stops inline, with a small **+**
  at the leading edge of each insertion divider. Before Start and after Destination, the
  selected point becomes the new endpoint and the old endpoint becomes a stop. Do not insert
  ahead of an in-progress lift start. Closing a picker without selecting does not change the plan.
  Offer **Save this place** in the selected point's **Change** picker when it has a reusable
  anchor. **More → Saved places** remains the entry point for saving without a plan.
  Keep the form title **Plan a route** whether or not the endpoints are set. Put **Remove stop**
  in that stop's **Change** picker, not on the row, so reorder controls align.
  Place reorder arrows before the trailing **Set** or **Change** text so point edits
  line up with **Departure → Change**.
  Departure is the only entry point for arrival-time settings. Show a quiet **Clear plan**
  in the header only when there are inputs or results to clear, and confirm before clearing.
  Point search and timing dialogs use the header close button rather than duplicating it in the footer.
  The start is not filled from GPS by default. Keep location, map pin, and Saved choices
  in the picker rather than repeating them below search results. Disable Saved when the
  selected resort has no saved places.
  When a map pin snaps to a named point, use its point-search label. Keep the pinned-location
  fallback for unnamed nodes instead of borrowing a nearby point's name.
  Point search uses a muted gondola-on-a-cable glyph for stations and a difficulty dot plus text for
  pistes whose mapped rating can be identified. Reuse that same gondola throughout app-owned lift UI;
  don't use a train pictogram or a platform emoji. In the guidance banner, center the instruction
  in its own column and show one maneuver at a time. Put the gondola inside the lift instruction
  and reserve the separate readout for distance and the approach turn, if applicable. Aboard a lift show only the current maneuver,
  without a generic exit hint, following run, or itinerary stop. Keep closure review and
  off-route instructions prominent. While
  rerouting, give visible progress without showing a maneuver or ETA; a closure still
  takes precedence over the progress message.
  Report voice playback failures in the transient notice; keep the speaker control
  available for retry without using a route-warning triangle for audio.
  In the Iconic catalog, put each difficulty dot beside its color name below the title,
  including routes with a mix of difficulties. Mark loop routes with a filled neutral
  Loop badge beside the title, followed by the signed direction arrow (orange clockwise,
  green counterclockwise). Keep difficulty and distance below. In route details, reuse
  the colored arrow beside the written direction.
  Resort Stats uses three centered metric tiles and a schematic, not a terrain profile, for the
  vertical range. Stack tappable high and low elevation cards beside it; preserve the data scope
  and open the map at the actual endpoint rather than offering a route to it.
  Group choices in divided rows, highlight the selected route with a
  tinted card, and reserve the full-width primary action for the current step.
  A successful **Find routes** opens the floating map preview first; failures stay in the panel
  with recovery actions. **Options** opens the comparison. The preview's **Details** opens that
  same comparison with the selected route expanded. Each option's chevron expands or collapses
  its inline details without hiding the other options or clearing the selection.
  In the floating map preview, put the selected option's objective pills above the metrics
  and the lift count (with a gondola glyph) between the metrics and difficulty bar. Use tinted
  pills with a visible outline and keep the white-on-blue Navigate button in both themes.
  Use those same pills in the comparison and detail headers, with duration separate from the labels.
  Label alternatives by visible differences, not by their position.
  Keep collapsed options to time, distance, lift count, and ETA or departure. In the expanded
  option, put planning notices in one collapsed warning row with **See more** and a chevron.
  Name lifts whose hours are unknown when possible. In the steps list, use dots for pistes
  (hollow when unrated), traverse arrows for connectors, and gondolas for lifts. Flag an
  unverified connection with a small amber triangle beside the step name and explain it in the
  expandable warning row. Label custom connections in the affected step's metadata.
  Keep only brief, route-specific safety cues on the preview before navigation. During
  planning, don't repeat the resort outage on the map when the selected route already carries
  an unapplied-report notice in Details. Keep operator coverage in **Closed** and estimate notes
  under **More route stats**. Use **Plan** to edit the itinerary rather than repeating an Edit plan button.
  A successful route with lifts is not a failure. Keep the chosen destination rather
  than suggesting a different ski-only endpoint.
  Keep Plan / Options as segmented tabs. The Resort overview stays a task list.
  Inside a Resort view, use Longest / Iconic / Stats tabs to switch directly; on phones
  the switcher stays visible while scrolling and the header chevron returns to the overview.
  Entering Longest from the Resort task list calculates the results and shows the map selector
  automatically. Switching to Longest from a peer tab on phones keeps the sheet open.
  Keep the poling switch in Details and recalculate there without closing the
  sheet. Use **Show on map** to return to the selector; only the selector offers **Ski this run**.
  Longest Details and the map card share a pager with **Option X of Y** centered between
  the chevrons. In Details, omit the chevrons when only one descent is available.
  On mobile, return from Longest, Iconic, and Resort Stats with a leading chevron; close
  the sheet with the trailing ×. Use the same map action row for Longest, Iconic, and
  regular route previews, and share the option header where there is pagination.
  Keep the Longest preview summary short and preserve descent-specific safety cues.
  If the report wasn't applied, show one collapsed **Live closures not applied** row
  in Longest Details and don't repeat it on the map while those results are in view.
  Keep the report and refresh action in **Closed → Resort report**.
  The approach dialog groups the GPS and map-pin choices above
  the full-width descent-only action.
  Iconic start dialogs use those same compact approach rows. Circuits show the signed
  direction and offer the nearest entry, a marked entry, or a map pin. Keep the
  return-to-entry note, but leave lift hours and live status in their existing surfaces.
  The empty Iconic catalog uses mock 54's compact tinted feature card and heading,
  with the leading back chevron in place of the mock's text button on mobile.
  With live status enabled, Closed has compact Resort report and Manual closures
  tabs, with the report selected first. Otherwise it keeps the manual-only view.
  The report opens directly to lifts and pistes by area. Retrieval time and applied
  restrictions stay below the rows in collapsed sections, but previous or unavailable
  reports show their qualification above the rows. Live status
  settings list supported and not-yet-supported resorts directly. The switch saves
  immediately without closing the dialog; the setting remains off by default.
  Filters uses the sheet title once on mobile and starts with the shared compact rows
  and muted `PlanRowValue` for short values and small chevrons. Skier settings groups
  maximum difficulty, pace, and learned speeds; Routing preferences groups the route
  and lift controls. Difficulty and pace open their own pickers directly. Filter subpages use
  the same leading `PanelBackButton` chevron as Longest, Iconic, and Stats. In Learned ski
  speeds, show the pace in use and a learned value when it is ready to apply; keep exact sample
  counts under Learning details.
  More and its Language and Voice popovers use the shared compact
  typography: 14px title, 13px row labels, and muted 11px secondary values.
  Direct toggles in More show **On** or **Off** as text, without a switch or chevron.
  The theme action switches modes immediately. Screens opened from More use the
  shared chevron to navigate back; the X dismisses the flow.
- **Feedback**: `Snackbar`/`Alert` for transient messages, `Dialog` for important explainers.
  Alerts default to the shared neutral, outlined surface in both themes, with color on the
  severity icon rather than the whole surface. Map-pick prompts use the same themed paper.
  Keep active navigation warnings distinct.
  Resort-load failures, connectivity notices, and missed-pin recovery use compact
  map cards above the bottom navigation so the search area stays visible.
  Live status notices use a neutral map card with a colored severity icon, refresh and
  dismiss actions, separate from active route warnings.
  The resort closure reminder is a compact, dismissible card above the mobile tabs,
  with a warning icon and direct actions. Keep manual-closure instructions in Closed.
- **English and Hebrew**: localize new text in both catalogues and let interface chrome follow
  reading direction. Map geography and physical turn directions never mirror.

## 6. What NOT to do
- ❌ Don't change algorithms/data/behavior for a visual result (§0).
- ❌ Don't tie map-drawn overlays to the light panel colour (they disappear over a light map).
- ❌ Don't hide the map behind large opaque panels on mobile — use the bottom sheet.
- ❌ Don't add ad-hoc CSS when an MUI component + `sx` will do.
