/* ==========================================================
 * AnyRace website config — edit links & version here.
 * ========================================================== */
window.ANYRACE_CONFIG = {
  version: '0.8.4',
  buildDate: '2026-12-30',
  // Where the playable web build is hosted (e.g. GitHub Pages / Vercel / itch.io).
  playUrl: 'https://github.com/BordasDaniel/AnyRace',
  repoUrl: 'https://github.com/BordasDaniel/AnyRace',
  repoGit: 'https://github.com/BordasDaniel/AnyRace.git',
  releasesUrl: 'https://github.com/BordasDaniel/AnyRace/releases',
  issuesUrl: 'https://github.com/BordasDaniel/AnyRace/issues/new',
  // TODO: replace with your own Buy Me a Coffee / Ko-fi page.
  coffeeUrl: 'https://www.buymeacoffee.com/',
  fuelPercent: 82,

  changelog: [
    {
      version: '0.8.4', date: '2026-12-30', title: 'MAP GEN, WATER & GUARDRAILS',
      items: [
        'Recessed water channels, mitered shorelines & culvert decks over creeks',
        'Nested island-pond hierarchy (ponds located on islands render cleanly)',
        'Sloped bridge parapets, smooth S-curve mid-bridge turnoff ramps & flush shore blending',
        'Continuous roadside & riverfront guardrails with sliding collision physics',
        'Cars lock firmly on the starting grid during race countdown on steep hills',
        'Modularized city mesh generator with 600×600 m frustum-culled building chunks',
        'Expanded automated test suite (12 files, 96 tests)',
      ],
    },
    {
      version: '0.8.3', date: '2026-12-26', title: 'GAMEPAD & UX POLISH',
      items: [
        'Full controller / gamepad support across menus and driving',
        'Auto-hiding mouse cursor while driving',
        'Tuned headlights and beam visibility at dusk & night',
        'Custom pixel-art favicon and menu navigation polish',
      ],
    },
    {
      version: '0.8.2', date: '2026-12-25', title: 'LIVE OSM IMPORT, DEM & BRIDGES',
      items: [
        'In-game OpenStreetMap picker with Nominatim search (Square / Circle / Custom Box up to 4×4 km)',
        'High-resolution AWS Terrarium DEM terrain heightmaps (~13–26 m/px) with Open-Meteo fallback',
        'Multipolygon water relations with inner island cutouts (e.g. Margaret Island)',
        'Pixel-art suspension & arch bridges strictly over water with night lamps and piers',
        'Separated moored OSM ships/barges plus cruising sailboats & motorboats',
        'Water immersion drag/sinking physics with English IN WATER / RESET [R] rescue prompt',
        'IndexedDB persistence for saving & managing custom imported maps',
      ],
    },
    {
      version: '0.8.0', date: '2026-12-24', title: 'DYNAMIC SKY & WEATHER',
      items: [
        'Continuous 180 s day / sunset / starry night cycle',
        'Dynamic clear, fog, and rain weather transitions with subtle lightning flashes',
        'Smooth gradient sky dome with crisp pixel clouds and twinkling stars',
        'Fixed 2.6 m road-to-building clearance and seamless isotropic pixel asphalt',
      ],
    },
    {
      version: '0.7.0', date: '2026-12-23', title: 'CIRCUIT RACES',
      items: [
        'Multi-lap circuit races on every map (2 / 3 / 5 laps)',
        'Lap counter, live lap timer and best lap on the HUD',
        'Separate best times & ghosts per lap count',
        'Closed-loop neon race borders and minimap loops',
      ],
    },
    {
      version: '0.6.2', date: '2026-12-22', title: 'HILL PHYSICS',
      items: ['Slope gravity fine tuned', 'Smoother downhill speed, fairer uphill climbs'],
    },
    {
      version: '0.6.0', date: '2026-12-21', title: 'PHYSICS OVERHAUL',
      items: [
        'Each car category has its own driving style',
        'Real slip, drift, understeer, oversteer & power oversteer',
        'FWD / RWD / AWD drivetrains • hill climbing',
        '9 new playable cars with unique engine sounds',
        'Instant car swap from the Garage',
        'Varied city building textures & fictional signboards',
      ],
    },
    {
      version: '0.5.0', date: '2026-12-21', title: 'CLASSES & LIGHTS',
      items: [
        'Car classes and categories + info panel',
        'Headlights & brake lights',
        'Handbrake smoke that follows the time of day',
        'Preset races with ghost car recording',
      ],
    },
    {
      version: '0.4.0', date: '2026-12-20', title: 'LIVING CITY',
      items: [
        'Pixel-art sky and weather overlays',
        'Procedural building facades & world props (trees, rocks, bus stops)',
        'Inner and outer neon borders',
      ],
    },
    {
      version: '0.3.0', date: '2026-12-20', title: 'MINIMAP & GPS',
      items: [
        'Zoomable minimap that follows the car',
        'Drag-to-pan big map, click-to-pin, shortest-path GPS',
        'Free roam continues after a race ends',
      ],
    },
    {
      version: '0.2.0', date: '2026-12-20', title: 'RACE MODE',
      items: ['Race checkpoints & HUD', 'Random race routes on every map', 'Lillafured map added • wider roads'],
    },
    {
      version: '0.1.0', date: '2026-12-20', title: 'FIRST COMMIT',
      items: ['Hello, Pixel City!'],
    },
  ],
};
