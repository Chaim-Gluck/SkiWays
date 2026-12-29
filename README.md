# ⛷ SkiWays

**Navigate the slopes** - plan a route from point A to point B on a mountain by combining
downhill pistes and uphill lifts, respecting your ability, slope-color preferences,
allowed lift types, and available lift opening hours. Follow it with live GPS guidance,
or explore the mountain in 2D or 3D.

Web app: **React + TypeScript + Vite + MapLibre GL**, with **Material UI** and
**English / Hebrew (RTL)**. Ski data comes from **OpenStreetMap** and elevation datasets,
compiled ahead of time into static per-resort routing graphs. Routes are calculated in
the browser, with no account or installation required.

The app and GitHub repository are named **SkiWays**. The npm package remains `skiwaze`,
and existing browser-storage keys are preserved for compatibility.

## Features
- Choose from **18 resorts** using the country-grouped picker or resort markers on the map.
  With location permission, a nearby resort can be selected automatically; otherwise the
  default is **Madonna di Campiglio**.
- Choose **A** and **B** from named points (lift tops/bottoms, named piste ends), your
  current location, or by pinning on the map.
- Use **Add a stop** between the endpoints, or add a point before the start or after the
  finish. Move points with the arrows; the first and last points become the start and
  finish. Stops and the destination can be pinned partway down a mapped piste. When terrain
  permits, compare up to three complete itineraries that all visit the stops in order.
- Compare **Balanced**, **Fastest**, **Fewest lifts**, **My preferred runs**, and
  **Longest run** routing. Balanced compares different goals; individual modes offer up to
  three distinct options when the terrain allows, with time, distance, descent and lift stats.
- Find the **longest lift-free descent between A and B**, or use **This resort > Longest**
  to find up to three descents anywhere in the resort. If B cannot be reached without a
  lift, the A-to-B longest mode can offer a lift-assisted route instead.
- Plan for **now** or **arrive by** a chosen time, including the estimated time to leave.
- Set **From** with **Pin on map** or **My location** partway down a mapped piste. If you're
  already riding a lift, confirm the direction to start with the remaining ride, without a queue wait.
  Map taps for the start, destination and stops snap to a nearby mapped point within
  28 screen pixels and 60 metres, unless the tap clearly targets a different piste.
  Zoom in to place a pin more precisely near a junction.
- Set your **max difficulty**, **preferred colors**, **allowed lift types**, skiing pace,
  and whether to allow a bit of poling or avoid app-added bridges.
- Use **live GPS turn-by-turn guidance** with a following map, current-run label,
  next-turn instructions, remaining distance/time, ETA and available GPS speed.
  Off-route warnings offer a **Re-route** action.
- If the tab reloads during navigation, choose **Resume navigation** to replan from a fresh
  GPS fix through the remaining stops. The trip and stop progress stay in the tab's
  session storage, not a GPS history. Ending navigation or discarding the trip clears it.
  When testing with browser DevTools, set accuracy to 5 m and update the Sensors override
  after clicking **Resume navigation** so the browser sends a new location timestamp.
- **Voice guidance** is on by default for spoken turns, lift transitions and arrival. Turn it off
  in the **three-dot menu**. Your choice takes effect immediately and is saved in this browser. The navigation
  **speaker** opens the same menu. If voice fails to start or stops working, choose
  **Try voice again** when it appears; there is no need to toggle the saved setting.
  In Preview, **Skip to next turn** speaks the upcoming instruction even when playback is
  paused. Preview announces that its directions are simulated.
  Voice guidance follows the app’s English or Hebrew setting and needs a matching on-device
  voice exposed by your browser. SkiWays must stay visible with the screen awake.
- When location is unavailable or you are away from the mountain, an optional, clearly
  labelled **Preview** can play through the route. Preview is simulated, not live guidance.
- Switch between **Map** (OpenFreeMap Liberty), **Topo**, and **Satellite** bases, with
  optional **3D terrain** and piste, lift, area and label layers.
- Mark lifts and runs **closed** from the Closed panel or route steps. Saved closures
  affect routing and are shown on the map; reopen them when conditions change.
- Add **custom links** for connections you know are skiable. These remain local to your browser.
- **Share your location or a meeting point by link**, including through WhatsApp.
  A friend can open it in a browser and plan from their own start to the same destination,
  without installing the app. This shares a fixed point, not continuous live friend tracking.
- Use your **locally measured skiing speeds** to personalize estimates. Turn on **Show my location**
  and keep SkiWays visible to collect samples on identifiable pistes, with or without navigation.
- Light/dark themes and a mobile layout with bottom navigation and a bottom sheet.

## Safety, status and privacy
**There is no live queue feed.** Terrain is assumed open unless you mark it closed or a
reviewed operator closure applies through the optional live-status feature at a supported resort.
Opening-hours warnings use the hours recorded in the data, where available;
missing hours and queue waits rely on assumptions, not live resort information.
Follow official closures, signs and resort instructions. Times and GPS positions are estimates,
and dotted app-added connections are not proof that terrain is skiable.

**Off-piste is excluded from routing and hidden on the map by default.** Routing over it
requires an explicit preference, and displaying it uses a separate layer toggle. It is
unmarked, unpatrolled terrain, not an ordinary black run.

Location needs browser permission and **HTTPS**, or `localhost` during development.
Keep the app visible while navigating; background GPS and screen-wake behavior depend on
the browser and device. 3D performance also depends on the device; 2D remains available.

Routing runs on the client. Preferences, closures, custom links and per-colour speed totals and
counts are stored in the browser. Speed measurement does not store a location history.
**This does not mean there is no server communication:** the app
downloads static resort data and third-party map resources. Shared links include the meeting
point in their URL query, so the hosting service and the service used to send the link can
receive those coordinates.

The [SkiWays Privacy Policy](public/privacy.html) is served at `/privacy.html` and is
also available under **More → About → Privacy Policy**.
**More → About** reports the installed version and build number on Android,
and the deployed web version in a browser.

## Getting started
Use a supported **Node.js LTS** release (22.12 or newer) and npm.

```bash
npm ci
npm run dev        # start the web app
npm run build      # TypeScript project build + production bundle
npm run lint       # oxlint
npm run preview    # serve the production bundle after building
```

The compiled resort data is already included, so running the web app does **not** require
rebuilding it. App and pipeline APIs need no custom API keys. The committed lockfile uses
public npm; keep machine-specific npm configuration in a git-ignored `.npmrc`, not the lockfile.

### Android debug build

The Capacitor app in `android\` bundles the web UI and resort graphs. Starting a route
with precise location enabled starts an Android location service. It follows the active
route and speaks on-device cues while the screen is locked, without running the WebView
in the background. Stop it with the Android notification, by exiting navigation, or
by swiping SkiWays out of Recents. Locking the phone does not end the session.
If guidance pauses, reopen the app while stopped to review closures or reroute.
Downloadable offline basemaps are not included.

To try locked-screen speech away from a resort, plan a route, tap **Start**, accept the
usual **Preview** offer, then tap **Play** and lock the phone. Preview uses the selected
route and the usual playback controls. It does not use GPS for playback or validate
live tracking. **Stop Preview** in the notification pauses playback. Swiping SkiWays
out of Recents ends the Preview session.

With JDK 21, the Android SDK (platform 36), and `ANDROID_HOME` configured, build from
PowerShell:

```powershell
$env:VITE_ANDROID_WEB_ORIGIN = 'https://your-public-skiways-site.example'
$env:VITE_MADONNA_STATUS = 'true'
$env:VITE_SELLA_STATUS = 'true'
$env:VITE_RESORT_STATUS = 'true'
npm run android:sync
Set-Location android
.\gradlew.bat :app:assembleDebug
```

After `android:sync`, run `.\gradlew.bat :app:testDebugUnitTest` from `android\` to
exercise the bundled Preview engine in the same JavaScript runtime as Android.

Set the public web origin to the existing SkiWays site for share links and the optional
resort status API. The debug APK is written to
`android\app\build\outputs\apk\debug\app-debug.apk`.

### Wear OS companion

On a paired Wear OS watch (Wear OS 3 or later), open SkiWays on the watch and start
navigation or Preview on the phone. The watch shows the next instruction and
distance in the language selected on the phone for that session. For named or
numbered pistes and named lifts, the action and terrain appear on separate rows.
The icon badge uses
the upcoming piste's difficulty color, not the current piste's. While riding a lift,
the distance is to its station; an exit icon appears near the station. The layout
scales to the available watch face. Visible guidance can vibrate directly; allow
notifications on the watch for turn alerts while the display is asleep.
Alerts require a nearby connected phone and respect the watch's notification and
Do Not Disturb settings. The open watch app uses the same SkiWays header for
live navigation and Preview; the phone and watch notifications still identify
Preview. With watch notifications enabled, live navigation and
playing Preview use a silent Wear OS Ongoing Activity. If the watch returns to its
face, tap the SkiWays indicator to reopen guidance. This does not force the display
awake, and turn alerts don't require the guidance screen to stay open. The watch
clears expired instructions and does not plan
routes or use its own GPS. The watch uses the same SkiWays launcher icon as the
phone. Only the instruction and the state needed to display it are sent, not
coordinates or a trip history.

The watch's check-map warning counts down to the actual uncertain segment, not
the end of the grouped run. It appears as you approach the segment or are on it.
Live voice guidance says "Unverified connection ahead" instead of giving a turn
onto that terrain. Simulated Preview speaks the planned maneuver normally.
If the final connector leads into a known lift, the boarding alert can still
vibrate while the watch shows the connector warning.

Run `npm run android:sync` before building the phone APK. This refreshes both
the embedded web app that sends the watch labels and the native navigation engine;
rebuilding just the engine leaves older labels in the phone APK. Then build a matching test pair from `android\` with
`.\gradlew.bat -PwearSideBySide :app:assembleDebug :wear:assembleDebug`. Install
the phone APK on the phone and the Wear APK on the watch. This test pair uses the
same separate package ID and debug certificate on both devices, so it can coexist
with the installed Play phone app. Start the route in **SkiWays Watch Test**, not
the Play phone app. For Play distribution, build `:app:bundleRelease` and
`:wear:bundleRelease` without `wearSideBySide`; upload under the same SkiWays app
with the respective mobile and Wear OS form factors.

### Local Cervinia status pilot

With `npm run dev`, select **Zermatt - Cervinia**, then **This resort → Status (DEV)**.
Use **Refresh status** to fetch the operator's reported lift and slope/activity records,
grouped separately under **Breuil-Cervinia**, **Zermatt**, and any other reported area.
There is no automatic fetch or polling; requests
are limited to one per minute. Open the app through `localhost` or `127.0.0.1` on this
machine: the development endpoint rejects non-loopback and cross-origin requests.

The preview is **display-only by default, partial and unverified**, not a full closure list. Missing rows
from the previous report appear as unknown for the following refresh, rather than retaining
their old state; they are not kept as an indefinite history. Conflicting states are flagged,
and the raw source report time is shown
separately from retrieval time without inventing a timezone. The source may omit closed
terrain entirely. A failed refresh retains the previous snapshot with its original times
and an explicit error. With the local routing trial off, the source changes no routes,
navigation, map layers or saved closures.
All `PISTE` records are visible to match the operator's list, including non-alpine
activities such as `SN`, which are explicitly labelled rather than silently dropped or
treated as skiable terrain. No ref-only/name-only closure logic is applied.

The **Source-to-map matching preview** adds informational candidates from the loaded
effective graph. Expand an item's **Map** line to see the candidate name/type, approximate
position, elevation and segment counts. Lift services are split by type and connected
station chain; numbered stages and piste references remain distinct. Full-name/type
candidates are not approved closure mappings. Explicit research aliases stay **needs
review**; reused numbers, fragmented terrain and uncertain connector ownership are flagged.
This diagnostic list selects nothing and edits no graph, map or closure. The separate
local routing trial uses an explicit reviewed registry, never the diagnostic suggestions.

Lift hours come from the separate JSON timetable used by the official website, joined
only by source area and exact full lift name. The cable car and gondola named
Breuil-Plan Maison remain distinct (`FU` and `TC`). Published hours, seasonal context,
weather exceptions and operating notes are displayed as supplied, not converted into
routing rules or used to change an open/closed state. Blank or ambiguous hours stay
explicitly unknown. If the timetable request fails, fresh operating statuses can still
be shown, with an explicit warning and no reuse of previously fetched hours. Retrieval
times for status and timetable are separate; neither is an invented source-update time.
Each manual refresh makes at most one request to each of the two fixed upstream sources.

#### Optional local routing trial

The **Use reviewed closures for local Now routes** switch is off by default and never
persisted. It is available only in the Cervinia development preview. The user-approved
trial assumption is that `DATEINFO` is in **Europe/Rome**, not a verified provider
guarantee. Both the source report and its retrieval must be from **today at the resort**,
with a source time at or after 08:30. Reports remain usable until resort-local midnight;
more than 20 minutes since the source report or retrieval triggers a **refresh
recommendation, not a routing block**. Source age and retrieval time remain visible, and
refreshing the same report does not reset its source age. Refresh remains manual.
Invalid, future, ambiguous/nonexistent DST times, forecasts and previous-day reports
apply no operator closures. Midnight expiry is exclusive and is checked on a clock/focus
change and again at each planning/start/replay action, including after tab sleep.

Only explicitly reviewed source identities and current graph geometry/provenance may
restrict terrain. Changed or ambiguous mappings are declined; names/ref-only guesses,
custom links and the research aliases are never silently activated. Piste-derived
connector directions and effective-graph split descendants belong to the same reviewed
feature. An explicit `F` or `HP` closes an eligible item; missing, conflicting, expected
opening and unknown states do not.
Reviewed coverage is **17 lift services and 15 pistes** (17 November 2026), not the whole
resort or every item in the source totals. Explicit graph-name aliases distinguish the
four Plan Maison services. Piste mappings require every reviewed source way, including
the differently named upper pieces of Bontadini 2 and a specifically reviewed
connector-only way in Ventina Goillet; these are not general name/connector exceptions.
The physical drift tolerance remains 15 m, and missing/changed parts invalidate the
whole mapping rather than closing only the surviving pieces.

With the trial enabled, excluded rows show why they remain unused: source consistency,
unclear identity or extent, non-alpine activity, or changed graph membership. In particular,
Zermatt-Furi and Furi-Trockener Steg remain on hold after newer Swiss/operator-linked
reports differed from the older Cervinia snapshot. That dated comparison is not a
continuous source comparison or proof of a simultaneous error. Other reported items
receive no automatic restriction until reviewed.

The trial applies to **Now** planning, alternatives, longest searches, exact-chain replay
and starting/re-routing navigation. **Arrive-by plans never consume current operating
closures.** The published operator timetable is still informational; existing graph
opening-hours and all difficulty/off-piste/lift-type/synthetic-link gates remain intact.
Each result records its assessment rather than being relabelled with a later report.
Results computed from older same-day reports carry refresh advice; active navigation
also shows that advice without pausing guidance solely because 20 minutes have elapsed.
Same-day eligibility is the local trial policy, not a claim that conditions cannot
change during the day or that the provider guarantees the report is still accurate.

Manual localStorage closures remain separate and take precedence over source-open.
Operator closures appear read-only in **Closed today** and on the map while eligible;
clearing manual decisions cannot reopen them. Changed effective restrictions invalidate
current-time results, not the A/B selections. The snapshot/trial belongs to App, so
closing a mobile panel or entering navigation cannot discard it.

If a closure affects a remaining navigation leg, guidance and the ETA pause, simulated
playback pauses, and the skier is offered explicit re-routing from a usable on-resort
position. The route is not silently replaced or resumed when a report expires. Closures
already behind a reliable position do not trigger this block. A manual status-refresh
action remains accessible during navigation; there is still no upstream polling.

Shared closure/replay guards also cover manually closed piste-derived connectors,
current feasibility at navigation start and stale exact-chain replays. These are safety
corrections, not per-resort routing rules or new terrain.

The pilot UI is gated by `import.meta.env.DEV`; its lazy module is omitted from production
bundles, and the endpoint is not registered for builds or `npm run preview`. No cloud
service or public feed is deployed. Public data-use permission and a supported API
contract remain unresolved. Run `npm run probe:status-pilot` for the offline fixtures and
local HTTP boundary checks; that command does not query the operator or render a map.

### Local Madonna status preview

With `npm run dev`, open **More (⋮) → Live lift & piste status** and turn on **Use live
closures**. The switch saves immediately. **Preferences → Route** has a shortcut to the
same form, which lists supported and unsupported resorts. Select **Madonna** and open
**Closed today**. The preference is off by default and saved in the
browser, but operator closures never update saved manual closures. Enabling the
preference on Madonna or selecting Madonna with it already enabled requests a report.
Use **Refresh status** at the top of **Closed today** for another on-demand check. The report lists the items the
operator returned for Madonna di Campiglio, Pinzolo and Folgarida-Marilleva.

A report counts **from one opening to the next**, based on when it was retrieved. Opening is
the usual published lift hour, or 08:30 without enough hours. The app then fetches a new
report; until one arrives, the last one stands in for up to one more ski day. After 20
minutes, refreshing is recommended, not a validity block. **Source update time remains unknown**: neither retrieval time,
article metadata nor an opening-period date is relabelled as an operator update.

The list preserves the operator's categories, names, references and opaque row IDs.
Zip lines, parks, sledging and composite routes remain visible as those categories, not
silently treated as ordinary lifts or pistes. A shared physical lift can have two source
rows in different areas; source-entry counts are not physical-service totals. Blank or
`00:00-00:00` hours are unknown, and hours/opening periods are informational only.
Missing previous items appear as Unknown for one refresh; unknown or contradictory status
fields never become confirmed open/closed.

In development, requests are loopback-only, same-origin POSTs, at most once per minute. The
development middleware fetches only the two fixed official URLs, with bounded HTML and
timeouts; parse5 parses the pages on the server without executing their scripts. Both
pages must succeed: a failed refresh reports the failure and keeps the previous snapshot
with its original times, never a successful-looking empty inventory or mixed partial update.
App-owned preview state survives panel changes and is reset on resort changes.
Operator note rows are attached to the matching item within its own area table,
not counted as lifts or pistes. Recognized partial openings are shown as such.

#### Optional Madonna routing trial

The switch applies only explicit source-to-feature mappings that pass current graph
geometry/provenance guards. It is **partial reviewed coverage**, not a whole-resort
guarantee or automatic promotion of the diagnostic name matches. The panel reports
reviewed lift services, pistes and source rows separately and explains excluded items.
In the 28 November 2026 reference snapshot, the trial displays all 169 operator entries
across Madonna, Pinzolo and Folgarida-Marilleva. Reported restrictions cover 54 lift
services and 82 whole piste entries, plus the mapped layout of both Malghet Aut lifts
and verified sections of 12 other piste entries. Section-only coverage does not verify
the connected layout of the rest of the feature. Sixteen activity or itinerary rows and
the unmatched Carlo Magno lift are display-only. Plaza (120) joined the map on 29 December 2026. Coverage is reassessed
against the currently loaded graph and source.
Shared duplicate observations of one lift count as one service; conflicting observations
cannot produce a guessed closure. Source metadata changes and graph drift require review.
An explicitly partial opening restricts only the closed section if its note and physical
boundary have been reviewed. The trial conservatively avoids the entire matched feature
if it cannot establish that boundary. It does not report the whole feature as closed.
At Spinale Diretta (73), the verified Fortini (77) turn-off is the cutoff. Tulot A and B
each close only their own black descent from/to the Variante Tulot junction; the separate
blue approach does not inherit either status.

The same activation and closure composition now serve both local resort trials:
**Now** planning/all objectives, longest runs, replay, navigation start, map closure marks
and remaining-route holds. An arrive-by plan uses the closures if it ends before the resort's
next opening; for a later arrival it says the status isn't known yet.
Manual closures retain precedence over source-open. A remaining-route closure pauses
guidance for explicit review/rerouting and is not silently cleared by report expiry.
Unresolved identity, extent, grading or activity cases stay visible without automatic
restrictions; source statuses never change routing grades or invent terrain. Separate
DEV-only grade floors use the official 2026/27 grades for the mapped Skiweg Orti (#35,
black) and Skiweg Malghetto (#39, red). They raise, never lower, the difficulty in the
local graph and map together when the reviewed geometry matches. They do not change
the compiled resort data.

Each route records its actual source and assessment. Madonna records retrieval time,
leaving source-update time unknown; Cervinia retains its separate source-clock assumption.
Crossing 20 minutes changes refresh advice, not the closure set. Expiry is exclusive
and is rechecked at use time, including after a suspended tab wakes.

The `/__dev/madonna-status` endpoint is development-only.
The status-pilot probe covers parser, clock, HTTP, routing and server-rendered UI
behavior without rendering a map.

### Managed Madonna live status

The existing Azure Static Web App can serve `GET /api/madonna-status`. The function
fetches the two operator pages on demand, shares concurrent refreshes within the same
instance, and holds a successful snapshot in memory for up to one minute, never across the
resort's opening. An outage returns unavailable; it cannot masquerade as an empty
report. Memory caching does not enforce a global limit across multiple instances.
No new storage account, database, separate Function App or scheduled job is required.

The manual deployment from `main` includes the Madonna panel and API automatically.
`npm run build:status-api` packages the Node 22 function into `dist-api` separately from
the frontend. The deployed endpoint needs no Azure app setting. Confirm operator terms
for automated access and public reuse before deploying. The browser preference
remains off by default. The browser does not request the feed with the preference off or at an
unsupported resort. Only a usable report suppresses the assumed-open notice and adds
reviewed closures to routing. An expired or failed report restores manual-only
behavior and its warnings; old results are displayed for reference only. A deployment
with the feature enabled uses the same reviewed Madonna difficulty floors when
live status is opted in; the operator feed cannot change those floors.

### Managed Sella Ronda live status

The optional **Closed today → Resort report** covers **Sella Ronda (Dolomites)**,
not just the signed circuit. The [Open Data Hub feed](https://tourism.api.opendatahub.com/v1/MetaData/21bfb1f4-0274-45f0-8789-211955e95e20)
provides Dolomiti Superski lift and piste reports under CC0. Alpe di Siusi is
shown separately. The API filters out unpublished or unlicensed records and
known out-of-scope terrain. The report lists provider items; its coverage
counter shows which are matched to the SkiWays graph. The inventories do not
count the same things.

Only explicit, reviewed closures affect routing (Now, and arrivals before the next opening). Reported open never
overrides lift hours, routing preferences, or manual closures. A successful
retrieval is the observation time, not the operator's update time; record
modification dates are not freshness gates. A report counts until the
resort next opens; the app then fetches a new one. If it cannot, the last known closures
stay in use for up to one more ski day. Failed requests never advance the retrieval time. Unmatched and unknown
items do not automatically open or close any route segment. The report shows how
many of the selected area's lifts and runs are matched. When the operator lists the
same terrain more than once, a closure applies only if all of its records agree.

Vite development uses a loopback-only endpoint. The managed app uses
`GET /api/sella-status` (`VITE_SELLA_STATUS=true` with the server API build;
Android also requires `VITE_ANDROID_WEB_ORIGIN`). Successful snapshots are
shared for up to one minute per server instance, never across the
resort’s opening. The setting remains off by default.

### Managed operator-list live status

**Verbier – 4 Vallées** reads the operator's public live page on demand through
`GET /api/resort-status/verbier-4vallees`. Production builds need `VITE_RESORT_STATUS=true`
with the server API build. The report names Téléverbier SA as its source. Explicit, reviewed
closures affect routing the same way, and "in preparation" is treated as closed until the resort opens it.

**Sölden**, **Ski Arlberg**, **Pontedilegno–Tonale** and **Monterosa Ski** use the same path
(`/api/resort-status/soelden`, `st-anton-arlberg`, `passo-tonale`, `monterosa-ski`). Their pages state no update
time, so a report counts from when it was retrieved. Pistes that Monterosa reserves for training
or races are treated as closed. Matched on 28 December 2026: Sölden 31 of 31 lifts and 49 of 58
pistes, Tonale 25 of 29 and 44 of 46, Monterosa 25 of 26 and 35 of 39. Ski Arlberg, on 29
December: 81 of 85 lifts and 193 of 203 pistes.

During live navigation the app checks for a newer report every ten minutes. It interrupts only
when a check succeeds and something ahead on the route is closed.

> **Contributors / AI agents:** see [`AGENTS.md`](./AGENTS.md) for architecture, data model,
> domain invariants, gotchas, and conventions.

## Data pipeline
The Node/TypeScript pipeline fetches OpenStreetMap pistes, passenger lifts and road barriers
through Overpass. Elevations come primarily from **Skadi SRTM and Terrarium rasters** sampled
locally, with an **ASTER API tiebreaker** where needed.

It compiles `public/resorts/<id>/{graph.json, geo.json, meta.json}` and updates
`public/resorts/index.json`. Each build also emits `spines.json` for the debug map; the normal
app does not download that review artifact. **Overpass queries and routing-graph elevation
enrichment run only in the build pipeline.** The app reads compiled routing data; its basemap
and 3D terrain resources are loaded separately at runtime.

```bash
npm run data madonna-di-campiglio   # build one resort
npm run data:all                    # build every configured resort
npm run data:refresh                # refresh OSM inputs for every resort
npm run data -- madonna-di-campiglio --refresh  # refresh OSM for one resort
```

Overpass inputs use a **30-day disk cache** in the git-ignored `pipeline/.cache/`.
Elevation samples and downloaded rasters are persistent caches; `--refresh` refetches OSM,
not the entire elevation dataset. Compiled resort files are committed, raw caches are not.

### Resorts
The current 18 configured resorts are:

| Country / countries | Resorts |
|---|---|
| Italy | Madonna di Campiglio (including Pinzolo and Folgarida-Marilleva), Sella Ronda, Monterosa Ski, Pontedilegno-Tonale |
| France | Les 3 Vallées, Tignes - Val d'Isère, Paradiski (Les Arcs - La Plagne), Alpe d'Huez, Les 2 Alpes |
| Austria | Ski Arlberg (St. Anton, Lech, Zürs, Warth), Mayrhofen, Sölden |
| Switzerland | Verbier - 4 Vallées |
| Switzerland / Italy | Zermatt - Cervinia (Matterhorn Ski Paradise) |
| Austria / Switzerland | Ischgl - Samnaun (Silvretta Arena) |
| France / Switzerland | Portes du Soleil |
| Georgia | Gudauri |
| Israel | Mount Hermon |

`src/config/resorts.ts` is the source of truth for names, extraction boundaries and official
information links. Some areas contain genuine disconnected sectors or valley run-outs;
the graph does not invent connections to make them routable.

## How the graph is built (node identity & skiability)
The hard part is deciding when two nearby points are the **same** node and when a gap is
**skiable** (and in which direction). SkiWays models every node in 3D (lon, lat, **elevation**).

**Graph rules live in the shared pipeline** (`pipeline/build.ts`, `pipeline/lib/` and
`src/config/graphConstants.ts`) and apply to every resort. There is no per-resort routing code.
The full invariants and pass ordering are documented in [`AGENTS.md`](AGENTS.md).

- **Same point** only when two endpoints are within *both* a horizontal (`Hmerge`) *and*
  vertical (`Vmerge`) tolerance — so two huts a short distance apart but at different heights
  stay distinct.
- **Endpoint-to-line snapping** (`snapToLineRadius`, 45 m): a run whose endpoint touches
  another run's *middle* (a T-junction) is connected by splitting that run at the touch point.
  This closes the most common OSM gap class.
- **Gap-filling passes** can add short, explicitly synthetic connectors. Direction, climb,
  road-crossing and reachability guards limit these guesses; proximity alone is not evidence
  that a crossing exists.
- **Slopes are one-way** (descending only), **except near-flat cat-tracks** (gradient
  ≤ `flatGradeMax`) which can earn a reverse traverse within `maxTraverseClimb`.
  An explicit mapped `oneway=no` can waive the grade test, not the climb cap. Limited mapped
  lift-access climbs are handled separately and charged as climbing, not free skiing.
- **Lifts** are normally up-only. Gondolas, cable cars and funiculars can carry skiers down;
  explicit two-way tags can also grant a reverse direction to eligible aerial lifts or
  people movers. Non-passenger and lifecycle-dead lifts are filtered out.
- **Area pistes** contribute routing through interior spines and connections, while the map
  displays the polygons as fills instead of drawing their rims as extra runs.
- **Automatic elevation-consensus corrections** re-derive affected directions and use
  reachability guards. Where automatic evidence is insufficient, an evidence-backed human
  override can pin a correction.
- **App-added bridges** are dotted magenta and can be excluded with the corresponding
  preference. **User custom links** are dotted cyan and remain a separate, deliberate input.
- Per-resort `pipeline/overrides/<id>.json` files hold reviewed data corrections.
  `acceptedBasins` and `acceptedDeadEnds` record legitimate disconnections for the audits;
  they do not add graph connections.

## Adding a resort
Adding a resort uses the existing shared pipeline, with **no per-resort routing code**.
Mapping gaps and elevation faults still require acceptance review, and sometimes
evidence-backed overrides. A reusable defect belongs in a shared build-time rule.

1. **Define it** — add an entry to `RESORTS` in `src/config/resorts.ts`
   (`id`, `name`, `country`, `center`, `bbox`, `defaultZoom`, `timezone`). The **`bbox`** is the
   OpenStreetMap extraction area, so make it cover the whole ski area. Size it from data, not by
   eye — bbox clipping is invisible and has silently cut three resorts (procedure in `AGENTS.md`).
2. **Build its data** — `npm run data <id>`. Fetches OSM + elevation and writes
   `public/resorts/<id>/{graph,geo,meta}.json` and updates `resorts/index.json`. This also runs the
   elevation-consensus pass, which repairs mis-oriented piste segments automatically.
3. **Audit it — one command** —
   ```bash
   npm run check:resort <id>                     # the acceptance gate: one verdict table
   npm run check:resort -- <id> --skip-elevation  # skip the second-DEM cross-check
   ```
   Each line reports `ok` / `REVIEW` / `FAIL`. **`REVIEW` is not failure** — these tools report
   *candidates*, not certainties, and a valley run ending at a road is a legitimate "trapped" node.
   Review candidates using the investigation-specific debug-map recipe in `AGENTS.md`
   before writing an override. `FAIL` means the check itself errored - fix the tooling first.
4. **Sign off the islands** — `npm run check:basins` finds terrain you can ski *into* that cannot
   get back to the main body. Usually the biggest review job on a new resort, and most of what it
   finds is **not a bug** (ski-bus satellites, village run-outs, nursery pods). Record each verdict
   as an `acceptedBasins` entry with the evidence in `why`. **Never bridge a basin just to make the
   number go down**, and never invent terrain.
5. **Sanity-check the model** — `npm run probe:liftmix` and `npm run probe:liftspeed` (a new region
   can shift the measured per-type medians), then `npm run probe:badges <id>` (a route card must
   never contradict the number printed beside it).
6. **Preview** — `npm run dev`, pick the resort, try a few A→B routes and the longest-run widget.
7. **Ship** — commit `public/resorts/<id>/*` and `src/config/resorts.ts` (plus any override), push,
   then deploy (below).

Use `pipeline/overrides/<id>.json` only for corrections supported by real-world evidence;
see `pipeline/overrides/example.json.example` for examples and `pipeline/lib/overrides.ts`
for the schema. Overrides run after the initial graph build, followed by guarded corrections
and cleanup passes. Real-world dead-ends are signed off, not bridged.

### Pitfalls — see `AGENTS.md`
**Every pitfall we have discovered and handled, with its symptom, diagnosis and fix, lives in
[`AGENTS.md`](AGENTS.md)** — the maintainer/agent handbook. It is the single source of truth and is
updated with each pipeline change; keeping a second copy here is what let this section go stale
before. Go there for the override recipes (which primitive fixes which symptom), the bbox-sizing
procedure, the full pass-by-pass graph invariants, and the "gotchas / lessons learned" log — for
example why a line drawn on the map may still not route, why a basin with no entry edges is a
clipping symptom rather than a missing connector, and why a sector that "obviously" needs a lift may
just have an unbuilt one.

A few that bite every run of the pipeline itself:
- **Stop the Vite dev server before any `npm run data*`** — its watcher on `public/` causes
  `graph.json` open errors mid-write.
- The OSM cache is keyed by **resort id, not bbox and not the query text** — after changing a
  `bbox`, or `buildQuery`, you must `data:refresh` (not plain `data`) to actually re-fetch.
- **Never add per-resort routing code.** All corrections are data. If a defect is one a *future*
  resort could hit too, fix it as a build-time rule in the pipeline rather than an override — that
  is what keeps adding a resort cheap.
- Validate with **`npm run build`** (`tsc -b`) and **`npm run lint`** — both must stay green.

## Deploy
Hosted on a **static web host** as a plain static site. Deploys are **manual** — a plain
`git push` never publishes.

- **GitHub Actions (recommended):** Actions tab → *Deploy to Azure Static Web Apps (manual)* →
  **Run workflow** from `main`. Leave **Version override** blank to start at `1.0.0`
  or increment the patch number from the version currently published. A failed upload
  that leaves production unchanged does not consume a number. Set the override to a
  higher `X.Y.Z` version when you intentionally want another version (for example, `1.1.0`).
  From a terminal: `gh workflow run deploy.yml --ref main`.
  Set the repository Actions variable `WEB_PRODUCTION_ORIGIN` to the production site's HTTPS
  origin once. The workflow reads and republishes `/web-version.json` with the site and embeds
  the same version in **More → About**, independently of Android and Wear OS. The runner builds
  and uploads `dist/` and `dist-api/`. It reads the deploy token from
  the repository secret `AZURE_STATIC_WEB_APPS_API_TOKEN` (stored in GitHub, never in the repo)
  and installs the committed dependency versions from public npm with `npm ci`, so it
  doesn't depend on any local registry.
- **CLI (local):** If publishing outside the workflow, choose a version higher than the
  published one and set `VITE_WEB_VERSION` before `npm run build`. Run
  `node .github/scripts/web-version.mjs write` after the build and before uploading `dist/`
  so the next workflow has the correct version to increment.

Concrete resource names, the live URL, and provider-specific admin commands are kept out of the
repo in a git-ignored `NOTES.local.md`.

## Project layout
```
src/
  types/domain.ts        shared domain model
  config/                resorts, default speeds, graph constants
  utils/                 geo + formatting helpers
  routing/               graph index, cost, Dijkstra, alternatives, longest-streak, planner
  components/            MapView, PointPicker, PreferencesPanel, RouteOptions
  hooks/                 live GPS location
  i18n/, locales/        language setup and English/Hebrew catalogues
  data/, state/          static-data loaders and browser-local settings/contributions
  theme.tsx              shared MUI theme and CSS tokens
  App.tsx                main UI
pipeline/
  lib/                   overpass, normalize, elevation, buildGraph, overrides, validate, emit, cache
  build.ts               orchestrator (npm run data)
public/resorts/          compiled per-resort datasets (the saved data)
docs/                   speed-model and style references
```

## Not yet available
- User accounts.
- Cross-device synchronization.
- Strava integration.
- Live lift and piste status feeds.
- Live lift queue times.
- Planning for signposted iconic routes.
- Complete offline maps and PWA support.

## License & attribution
- **Code:** [MIT](./LICENSE).
- **Ski/route data:** derived from **© OpenStreetMap contributors**, licensed under the
  [Open Database License (ODbL)](https://www.openstreetmap.org/copyright). The compiled
  datasets in `public/resorts/*` are produced from OpenStreetMap via the Overpass API.
- **Reviewed piste lines:** Madonna's Plaza (120) is traced from Sentinel-2 imagery; contains
  modified Copernicus Sentinel data 2026.
- **Base maps:** OpenFreeMap Liberty (OpenStreetMap/OpenMapTiles and Natural Earth),
  OpenTopoMap (CC-BY-SA), and Esri World Imagery - each credited in the in-app map
  attribution control and subject to its provider's terms.
- **Elevation:** Skadi SRTM and Terrarium (Terrain Tiles / AWS Open Data), with ASTER via
  OpenTopoData for tiebreaking. Provider data and map assets retain their own terms;
  the code's MIT license does not replace them.
