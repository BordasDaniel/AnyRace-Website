/* =========================================================
 * ANYRACE // PIXEL CITY — website runtime
 * Everything is drawn as real low-res pixel art on <canvas>
 * (nearest-neighbour scaled), no images required.
 * ========================================================= */
(() => {
  'use strict';

  const CFG = window.ANYRACE_CONFIG || {};
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ------------------------------------------------------------------ utils
  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];

  function px(ctx, x, y, color, w = 1, h = 1) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  // Top-down car sprites (front faces +X). Letters map to palette entries.
  const CAR_BIG = [
    '..KK....KK..',
    'TBBBBBBBBBBH',
    'BBDWDDDDWWBB',
    'BLDWDDDDWWBB',
    'BBDWDDDDWWBB',
    'TBBBBBBBBBBH',
    '..KK....KK..',
  ];
  const CAR_SMALL = [
    '.KK..KK.',
    'TBBBBBBH',
    'BDWDDWWB',
    'TBBBBBBH',
    '.KK..KK.',
  ];

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const r = clamp(Math.round(((n >> 16) & 255) * f), 0, 255);
    const g = clamp(Math.round(((n >> 8) & 255) * f), 0, 255);
    const b = clamp(Math.round((n & 255) * f), 0, 255);
    return `rgb(${r},${g},${b})`;
  }

  function carPalette(body) {
    return {
      K: '#0b0d10',
      B: body,
      L: shade(body, 1.25),
      D: shade(body, 0.62),
      W: '#7ee8ff',
      H: '#fff3b0',
      T: '#ff3b2f',
    };
  }

  /** Nearest-neighbour rotated sprite blit (keeps hard pixel edges). */
  function drawSprite(ctx, sprite, pal, cx, cy, angle, alpha = 1) {
    const h = sprite.length;
    const w = sprite[0].length;
    const R = Math.ceil(Math.hypot(w, h) / 2) + 1;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const ox = Math.round(cx);
    const oy = Math.round(cy);
    ctx.globalAlpha = alpha;
    for (let dy = -R; dy <= R; dy += 1) {
      for (let dx = -R; dx <= R; dx += 1) {
        const sx = cos * dx + sin * dy;
        const sy = -sin * dx + cos * dy;
        const col = Math.floor(sx + w / 2);
        const row = Math.floor(sy + h / 2);
        if (row < 0 || row >= h || col < 0 || col >= w) continue;
        const ch = sprite[row][col];
        if (ch === '.') continue;
        ctx.fillStyle = pal[ch];
        ctx.fillRect(ox + dx, oy + dy, 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------------ config binding
  document.querySelectorAll('[data-cfg]').forEach((el) => {
    const v = CFG[el.dataset.cfg];
    if (v !== undefined) el.textContent = v;
  });
  document.querySelectorAll('[data-cfg-href]').forEach((el) => {
    const v = CFG[el.dataset.cfgHref];
    if (v) el.href = v;
  });
  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  // ------------------------------------------------------------------ SFX (Web Audio chiptune blips)
  const sfx = {
    ctx: null,
    on: false,
    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    },
    tone(f0, f1, dur, type = 'square', vol = 0.06) {
      if (!this.on || !this.ctx) return;
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      o.connect(g).connect(this.ctx.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    },
    hover() {
      this.tone(660, 700, 0.045);
    },
    click() {
      this.tone(880, 880, 0.06);
      setTimeout(() => this.tone(1320, 1320, 0.08), 60);
    },
    rev() {
      this.tone(70, 240, 0.28, 'sawtooth', 0.05);
      setTimeout(() => this.tone(240, 110, 0.3, 'sawtooth', 0.04), 260);
    },
    lane() {
      this.tone(280, 420, 0.05, 'triangle', 0.05);
    },
    pass() {
      this.tone(740, 1080, 0.08, 'square', 0.05);
    },
    crash() {
      this.tone(180, 42, 0.32, 'sawtooth', 0.11);
      setTimeout(() => this.tone(110, 32, 0.24, 'square', 0.08), 55);
    },
  };

  const sfxBtn = document.getElementById('sfx-toggle');
  sfxBtn?.addEventListener('click', () => {
    sfx.on = !sfx.on;
    if (sfx.on) sfx.ensure();
    sfxBtn.textContent = sfx.on ? 'SFX: ON' : 'SFX: OFF';
    sfxBtn.setAttribute('aria-pressed', String(sfx.on));
    sfx.click();
  });

  document.querySelectorAll('.btn, .top-nav a, .copy-btn, .fb-types span').forEach((el) => {
    el.addEventListener('mouseenter', () => sfx.hover());
    el.addEventListener('click', () => sfx.click());
  });
  document.querySelectorAll('.btn-primary').forEach((el) => el.addEventListener('mouseenter', () => sfx.rev()));

  // ------------------------------------------------------------------ toast
  let toastTimer = 0;
  function toast(msg) {
    document.querySelector('.toast')?.remove();
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    document.body.append(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.remove(), 1800);
  }

  // ------------------------------------------------------------------ PIXEL LOGO
  const GLYPHS = {
    A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
    N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
    Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
    R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
    C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
    E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  };

  const logoCanvas = document.getElementById('logo-canvas');
  const logo = (() => {
    if (!logoCanvas) return null;
    const text = 'ANYRACE';
    const cell = 5;
    const gap = 1;
    const slant = 1; // px shift per row -> racing italic
    const depth = 3;
    const speedLines = 34;
    const cols = text.length * (5 + gap) - gap;
    const W = speedLines + cols * cell + 7 * slant * cell * 0.4 + depth + 6;
    const H = 7 * cell + depth + 6;
    logoCanvas.width = Math.ceil(W);
    logoCanvas.height = H;
    const ctx = logoCanvas.getContext('2d');
    const faceRows = ['#fff1b8', '#ffd96b', '#ffc247', '#ffb847', '#ff9f38', '#ff8a2a', '#f06a1f'];

    // collect filled cells once
    const cells = [];
    for (let i = 0; i < text.length; i += 1) {
      const g = GLYPHS[text[i]];
      for (let r = 0; r < 7; r += 1) {
        for (let c = 0; c < 5; c += 1) {
          if (g[r][c] === '#') cells.push({ col: i * (5 + gap) + c, row: r });
        }
      }
    }
    const cellX = (col, row) => speedLines + col * cell + Math.round((6 - row) * slant * cell * 0.4) + 2;
    const cellY = (row) => row * cell + 2;

    function draw(t) {
      ctx.clearRect(0, 0, logoCanvas.width, logoCanvas.height);
      // speed lines
      const lines = [[4, 22], [12, 30], [20, 16], [28, 26]];
      lines.forEach(([y, len], idx) => {
        const shift = reduceMotion ? 0 : Math.floor((t * 40 + idx * 9) % 8);
        ctx.fillStyle = idx % 2 ? '#33c7e0' : '#ffb847';
        ctx.fillRect(speedLines - len - shift + 4, y, len - 6, 2);
      });
      // extrusion
      for (let d = depth; d >= 1; d -= 1) {
        ctx.fillStyle = d === depth ? '#1a0a02' : d === 2 ? '#5a2408' : '#8f3a0c';
        for (const { col, row } of cells) ctx.fillRect(cellX(col, row) + d, cellY(row) + d, cell, cell);
      }
      // face
      for (const { col, row } of cells) {
        const x = cellX(col, row);
        const y = cellY(row);
        ctx.fillStyle = faceRows[row];
        ctx.fillRect(x, y, cell, cell);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(x, y, cell, 1);
      }
      // shine sweep
      const period = 4.5;
      const p = (t % period) / period;
      if (!reduceMotion && p < 0.35) {
        const sx = lerp(-20, logoCanvas.width + 20, p / 0.35);
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        for (const { col, row } of cells) {
          const x = cellX(col, row);
          const y = cellY(row);
          for (let yy = 0; yy < cell; yy += 1) {
            const lineX = sx - (y + yy) * 0.6;
            if (x + cell > lineX && x < lineX + 4) {
              const a = Math.max(x, Math.floor(lineX));
              const b = Math.min(x + cell, Math.floor(lineX) + 4);
              if (b > a) ctx.fillRect(a, y + yy, b - a, 1);
            }
          }
        }
      }
    }
    return { draw, isDemoActive: () => mode !== 'auto' };
  })();

  // ------------------------------------------------------------------ BACKGROUND SKYLINE
  const bgCanvas = document.getElementById('bg-canvas');
  const bg = (() => {
    if (!bgCanvas) return null;
    const S = 4;
    const ctx = bgCanvas.getContext('2d');
    let W = 0;
    let H = 0;
    let horizon = 0;
    let stars = [];
    let layers = [];
    let skyCanvas = null;

    function buildLayer(seed, tileW, baseY, minH, maxH, color, windowChance, winColors) {
      const rng = mulberry32(seed);
      const c = makeCanvas(tileW, H);
      const g = c.getContext('2d');
      let x = 0;
      while (x < tileW) {
        const bw = 8 + Math.floor(rng() * 18);
        const bh = minH + Math.floor(rng() * (maxH - minH));
        const top = baseY - bh;
        g.fillStyle = color;
        g.fillRect(x, top, bw, H - top);
        // roof features
        if (rng() < 0.3) g.fillRect(x + Math.floor(bw / 2) - 1, top - 4, 2, 4); // antenna
        if (rng() < 0.2) g.fillRect(x + 2, top - 2, bw - 4, 2); // stepped roof
        if (rng() < 0.12) {
          g.fillStyle = '#ff3b2f';
          g.fillRect(x + Math.floor(bw / 2) - 1, top - 5, 1, 1); // aviation light
          g.fillStyle = color;
        }
        // windows
        if (windowChance > 0) {
          for (let wy = top + 3; wy < baseY - 2; wy += 3) {
            for (let wx = x + 2; wx < x + bw - 2; wx += 3) {
              if (rng() < windowChance) {
                g.fillStyle = pick(rng, winColors);
                g.fillRect(wx, wy, 1, 1);
              }
            }
          }
        }
        // neon sign on some near buildings
        if (windowChance > 0.2 && rng() < 0.12 && bh > 18) {
          g.fillStyle = pick(rng, ['#ff4fd8', '#33e6ff', '#ffb847', '#55ff99']);
          g.fillRect(x + 1, top + 4, Math.max(3, bw - 2), 2);
        }
        x += bw + (rng() < 0.25 ? 1 + Math.floor(rng() * 3) : 0);
      }
      return c;
    }

    function resize() {
      W = Math.ceil(window.innerWidth / S);
      H = Math.ceil(window.innerHeight / S);
      bgCanvas.width = W;
      bgCanvas.height = H;
      horizon = Math.floor(H * 0.8);

      // banded synthwave sky with ordered dithering
      skyCanvas = makeCanvas(W, H);
      const g = skyCanvas.getContext('2d');
      const bands = ['#050810', '#070b16', '#0a1020', '#0e1430', '#16163a', '#22183f', '#341b45', '#4a1f48', '#6a2648'];
      const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
      for (let y = 0; y < horizon; y += 1) {
        const f = (y / horizon) * (bands.length - 1);
        const i = Math.floor(f);
        const frac = f - i;
        for (let x = 0; x < W; x += 1) {
          const thr = (bayer[(y % 4) * 4 + (x % 4)] + 0.5) / 16;
          g.fillStyle = frac > thr ? bands[Math.min(i + 1, bands.length - 1)] : bands[i];
          g.fillRect(x, y, 1, 1);
        }
      }
      // retro sun on the horizon
      const sunR = Math.max(10, Math.floor(H * 0.12));
      const scx = Math.floor(W * 0.5);
      const scy = horizon - 2;
      for (let y = -sunR; y <= 0; y += 1) {
        const half = Math.floor(Math.sqrt(sunR * sunR - y * y));
        const band = (-y) % 6;
        if (-y < sunR * 0.55 && band < 2) continue; // stripes
        const t = (y + sunR) / sunR;
        g.fillStyle = t < 0.4 ? '#ffd96b' : t < 0.75 ? '#ff9f38' : '#ff4f6e';
        g.fillRect(scx - half, scy + y, half * 2, 1);
      }

      const rng = mulberry32(77);
      stars = Array.from({ length: Math.floor((W * horizon) / 260) }, () => ({
        x: Math.floor(rng() * W),
        y: Math.floor(rng() * horizon * 0.7),
        p: rng() * Math.PI * 2,
        b: rng(),
      }));

      const tileW = Math.max(W, 360);
      layers = [
        { c: buildLayer(11, tileW, horizon, 10, Math.floor(H * 0.3), '#141b33', 0.06, ['#2a3560']), speed: 2 },
        { c: buildLayer(23, tileW, horizon + 2, 8, Math.floor(H * 0.42), '#0c1222', 0.12, ['#ffb847', '#3a4a7a']), speed: 5 },
        { c: buildLayer(37, tileW, horizon + 4, 6, Math.floor(H * 0.55), '#070b14', 0.22, ['#ffb847', '#ffd96b', '#33c7e0', '#1c2540']), speed: 10 },
      ];
    }

    const cars = [];
    function draw(t, dt) {
      if (!skyCanvas) return;
      ctx.drawImage(skyCanvas, 0, 0);
      // moon
      const mx = Math.floor(W * 0.82);
      const my = Math.floor(H * 0.16);
      ctx.fillStyle = '#ffe9b0';
      for (let y = -5; y <= 5; y += 1) {
        const hw = Math.floor(Math.sqrt(25 - y * y));
        ctx.fillRect(mx - hw, my + y, hw * 2, 1);
      }
      ctx.fillStyle = '#e0c88a';
      ctx.fillRect(mx - 2, my - 1, 2, 2);
      ctx.fillRect(mx + 2, my + 2, 1, 1);
      // stars
      for (const s of stars) {
        const tw = Math.sin(t * (1 + s.b * 2) + s.p);
        if (tw < -0.6) continue;
        ctx.fillStyle = tw > 0.85 ? '#ffffff' : s.b > 0.7 ? '#9fd8ff' : '#6f7fa8';
        ctx.fillRect(s.x, s.y, 1, 1);
      }
      // skyline layers (parallax)
      for (const L of layers) {
        const tw = L.c.width;
        const off = reduceMotion ? 0 : Math.floor((t * L.speed) % tw);
        ctx.drawImage(L.c, -off, 0);
        ctx.drawImage(L.c, tw - off, 0);
      }
      // ground highway
      ctx.fillStyle = '#05070c';
      ctx.fillRect(0, horizon + 4, W, H - horizon - 4);
      ctx.fillStyle = '#151a24';
      ctx.fillRect(0, horizon + 6, W, 5);
      const dashOff = reduceMotion ? 0 : Math.floor((t * 30) % 8);
      ctx.fillStyle = '#ffb847';
      for (let x = -dashOff; x < W; x += 8) ctx.fillRect(x, horizon + 8, 4, 1);
      // passing car lights
      if (!reduceMotion && Math.random() < dt * 0.6) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        cars.push({ x: dir > 0 ? -6 : W + 6, dir, v: 40 + Math.random() * 50, lane: dir > 0 ? 10 : 7 });
      }
      for (let i = cars.length - 1; i >= 0; i -= 1) {
        const c = cars[i];
        c.x += c.dir * c.v * dt;
        if (c.x < -10 || c.x > W + 10) {
          cars.splice(i, 1);
          continue;
        }
        const y = horizon + c.lane - 1;
        ctx.fillStyle = c.dir > 0 ? '#fff3b0' : '#ff3b2f';
        ctx.fillRect(Math.round(c.x), y, 1, 1);
        ctx.fillRect(Math.round(c.x), y + 1, 1, 1);
        if (c.dir > 0) {
          ctx.fillStyle = 'rgba(255,243,176,0.25)';
          ctx.fillRect(Math.round(c.x) + 1, y, 5, 2);
        }
      }
    }
    return { resize, draw };
  })();

  // ------------------------------------------------------------------ HERO TOP-DOWN "GIF"
  const heroCanvas = document.getElementById('hero-canvas');
  const hero = (() => {
    if (!heroCanvas) return null;
    const W = 256;
    const H = 112;
    heroCanvas.width = W;
    heroCanvas.height = H;
    const ctx = heroCanvas.getContext('2d');
    const CW = 96; // chunk width
    const ROAD_TOP = 36;
    const ROAD_BOT = 76;
    const LANES_RIGHT = [61, 71];
    const LANES_LEFT = [51, 41];
    const PLAYER_SX = 70;
    const chunkCache = new Map();
    const ROOFS = ['#6b7380', '#8a6a55', '#56606e', '#9a8a70', '#7b5a6a', '#5f7a72', '#a0745a', '#4f5a78', '#86807a'];
    const TRAFFIC = ['#e13e2e', '#33c7e0', '#f5f5f5', '#55ff99', '#9a6bff', '#ff7ab8', '#3a5bd9', '#c9c9c9', '#2e8b57'];

    function drawTree(g, x, y, rng) {
      const s = 2 + Math.floor(rng() * 2);
      g.fillStyle = '#1e4d22';
      g.fillRect(x - s, y - s + 1, s * 2 + 1, s * 2);
      g.fillRect(x - s + 1, y - s, s * 2 - 1, s * 2 + 2);
      g.fillStyle = '#2f7a34';
      g.fillRect(x - s + 1, y - s + 1, s * 2 - 1, s * 2 - 1);
      g.fillStyle = '#4fae4a';
      g.fillRect(x - s + 1, y - s + 1, s, 1);
      g.fillRect(x - s + 1, y - s + 2, 1, 1);
    }

    function drawBuilding(g, x, y, w, h, rng) {
      const roof = pick(rng, ROOFS);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(x + 1, y + 1, w, h);
      g.fillStyle = shade(roof, 0.65);
      g.fillRect(x, y, w, h);
      g.fillStyle = roof;
      g.fillRect(x + 1, y + 1, w - 2, h - 2);
      g.fillStyle = shade(roof, 1.2);
      g.fillRect(x + 1, y + 1, w - 2, 1);
      g.fillRect(x + 1, y + 1, 1, h - 2);
      const kind = rng();
      if (kind < 0.25 && w > 12 && h > 12) {
        // helipad
        g.fillStyle = '#2a2f36';
        g.fillRect(x + Math.floor(w / 2) - 4, y + Math.floor(h / 2) - 4, 9, 9);
        g.fillStyle = '#ffb847';
        const hx = x + Math.floor(w / 2) - 2;
        const hy = y + Math.floor(h / 2) - 2;
        g.fillRect(hx, hy, 1, 5);
        g.fillRect(hx + 4, hy, 1, 5);
        g.fillRect(hx, hy + 2, 5, 1);
      } else if (kind < 0.45) {
        // solar panels
        g.fillStyle = '#1f3f8a';
        for (let sx = x + 2; sx < x + w - 3; sx += 4) {
          for (let sy = y + 2; sy < y + h - 3; sy += 3) g.fillRect(sx, sy, 3, 2);
        }
      } else if (kind < 0.6) {
        // roof garden
        g.fillStyle = '#3f8a3a';
        g.fillRect(x + 2, y + 2, w - 4, h - 4);
        g.fillStyle = '#5fbf55';
        for (let i = 0; i < 4; i += 1) g.fillRect(x + 2 + Math.floor(rng() * (w - 5)), y + 2 + Math.floor(rng() * (h - 5)), 2, 2);
      } else {
        // AC units & vents
        const n = 1 + Math.floor(rng() * 3);
        for (let i = 0; i < n; i += 1) {
          const ax = x + 2 + Math.floor(rng() * Math.max(1, w - 6));
          const ay = y + 2 + Math.floor(rng() * Math.max(1, h - 5));
          g.fillStyle = '#c9ced4';
          g.fillRect(ax, ay, 4, 3);
          g.fillStyle = '#6b7178';
          g.fillRect(ax + 1, ay + 1, 2, 1);
        }
        if (rng() < 0.4) {
          g.fillStyle = '#3a3f46';
          g.fillRect(x + w - 5, y + 2, 3, 3);
          g.fillStyle = '#9aa1a8';
          g.fillRect(x + w - 4, y + 3, 1, 1);
        }
      }
    }

    function drawParking(g, x, y, w, h, rng, bottom) {
      g.fillStyle = '#2b2f35';
      g.fillRect(x, y, w, h);
      g.fillStyle = '#d8d8d0';
      for (let sx = x + 1; sx < x + w; sx += 7) g.fillRect(sx, bottom ? y : y + h - 10, 1, 10);
      for (let sx = x + 1; sx + 7 < x + w; sx += 7) {
        if (rng() < 0.65) {
          drawSprite(g, CAR_SMALL, carPalette(pick(rng, TRAFFIC)), sx + 4, bottom ? y + 5 : y + h - 5, bottom ? -Math.PI / 2 : Math.PI / 2);
        }
      }
    }

    function buildChunk(idx) {
      const c = makeCanvas(CW, H);
      const g = c.getContext('2d');
      const rng = mulberry32(idx * 9973 + 17);

      // grass base
      g.fillStyle = '#2b4a2a';
      g.fillRect(0, 0, CW, H);
      for (let i = 0; i < 60; i += 1) {
        g.fillStyle = rng() < 0.5 ? '#335a31' : '#243f23';
        g.fillRect(Math.floor(rng() * CW), Math.floor(rng() * H), 1, 1);
      }

      // sidewalks
      g.fillStyle = '#8a8f96';
      g.fillRect(0, ROAD_TOP - 6, CW, 6);
      g.fillRect(0, ROAD_BOT, CW, 6);
      g.fillStyle = '#767b82';
      for (let x = 0; x < CW; x += 4) {
        g.fillRect(x, ROAD_TOP - 6, 1, 6);
        g.fillRect(x, ROAD_BOT, 1, 6);
      }
      g.fillStyle = '#c8ccd0';
      g.fillRect(0, ROAD_TOP - 1, CW, 1);
      g.fillRect(0, ROAD_BOT, CW, 1);

      // road
      g.fillStyle = '#3a3f46';
      g.fillRect(0, ROAD_TOP, CW, ROAD_BOT - ROAD_TOP);
      for (let i = 0; i < 120; i += 1) {
        g.fillStyle = rng() < 0.5 ? '#41474f' : '#33383e';
        g.fillRect(Math.floor(rng() * CW), ROAD_TOP + Math.floor(rng() * 40), 1, 1);
      }
      g.fillStyle = '#e6e6e0';
      g.fillRect(0, ROAD_TOP + 1, CW, 1);
      g.fillRect(0, ROAD_BOT - 2, CW, 1);
      for (let x = 0; x < CW; x += 12) {
        g.fillRect(x, 46, 6, 1);
        g.fillRect(x, 66, 6, 1);
      }
      g.fillStyle = '#ffc247';
      g.fillRect(0, 55, CW, 1);
      g.fillRect(0, 57, CW, 1);

      // potholes / patches / manholes (just like the game's road decals)
      const decals = Math.floor(rng() * 3);
      for (let i = 0; i < decals; i += 1) {
        const dx = 4 + Math.floor(rng() * (CW - 10));
        const dy = ROAD_TOP + 4 + Math.floor(rng() * 30);
        const k = rng();
        if (k < 0.4) {
          g.fillStyle = '#23272c';
          g.fillRect(dx, dy, 3, 2);
          g.fillRect(dx + 1, dy - 1, 2, 1);
          g.fillStyle = '#16191d';
          g.fillRect(dx + 1, dy, 1, 1);
        } else if (k < 0.75) {
          g.fillStyle = '#30353b';
          g.fillRect(dx, dy, 6, 4);
        } else {
          g.fillStyle = '#5a5f66';
          g.fillRect(dx, dy, 3, 3);
          g.fillStyle = '#2a2e33';
          g.fillRect(dx + 1, dy + 1, 1, 1);
        }
      }

      // lots on both sides
      for (const side of ['top', 'bottom']) {
        const y = side === 'top' ? 1 : ROAD_BOT + 8;
        const h = side === 'top' ? ROAD_TOP - 9 : H - ROAD_BOT - 9;
        let x = 0;
        while (x < CW) {
          const w = Math.min(CW - x, 14 + Math.floor(rng() * 16));
          if (w < 8) break;
          const k = rng();
          if (k < 0.66) drawBuilding(g, x + 1, y, w - 2, h, rng);
          else if (k < 0.82) drawParking(g, x + 1, y, w - 2, h, rng, side === 'bottom');
          else {
            g.fillStyle = '#356b33';
            g.fillRect(x + 1, y, w - 2, h);
            g.fillStyle = '#b8a77a';
            g.fillRect(x + 1, y + Math.floor(h / 2), w - 2, 1);
            for (let i = 0; i < 3; i += 1) drawTree(g, x + 4 + Math.floor(rng() * (w - 8)), y + 3 + Math.floor(rng() * (h - 6)), rng);
          }
          x += w;
        }
      }

      // cross street with zebra crossings
      if (rng() < 0.4) {
        const ix = 34 + Math.floor(rng() * 28);
        const iw = 14;
        g.fillStyle = '#3a3f46';
        g.fillRect(ix, 0, iw, H);
        g.fillStyle = '#8a8f96';
        g.fillRect(ix - 1, 0, 1, ROAD_TOP - 6);
        g.fillRect(ix + iw, 0, 1, ROAD_TOP - 6);
        g.fillRect(ix - 1, ROAD_BOT + 6, 1, H);
        g.fillRect(ix + iw, ROAD_BOT + 6, 1, H);
        g.fillStyle = '#e6e6e0';
        for (let x = ix + 1; x < ix + iw - 1; x += 2) {
          g.fillRect(x, ROAD_TOP - 5, 1, 4);
          g.fillRect(x, ROAD_BOT + 1, 1, 4);
        }
        for (let y = 2; y < ROAD_TOP - 7; y += 6) g.fillRect(ix + 7, y, 1, 3);
        for (let y = ROAD_BOT + 9; y < H; y += 6) g.fillRect(ix + 7, y, 1, 3);
      }

      // trees on the sidewalk edges + lamp posts
      for (let x = 6; x < CW; x += 24) {
        g.fillStyle = '#2a2e33';
        g.fillRect(x, ROAD_TOP - 4, 1, 1);
        g.fillRect(x + 12, ROAD_BOT + 3, 1, 1);
      }
      return c;
    }

    function getChunk(idx) {
      let c = chunkCache.get(idx);
      if (!c) {
        c = buildChunk(idx);
        chunkCache.set(idx, c);
        if (chunkCache.size > 12) {
          const oldest = chunkCache.keys().next().value;
          chunkCache.delete(oldest);
        }
      }
      return c;
    }

    // simulation state
    const ALL_LANES = [41, 51, 61, 71]; // 0,1 = oncoming (2x score!), 2,3 = with traffic
    const BEST_KEY = 'anyrace_demo_best';
    let bestScore = Number(localStorage.getItem(BEST_KEY) || 0) || 0;
    let mode = 'auto'; // 'auto' | 'playing' | 'gameover'
    let scroll = 0;
    let score = 0;
    let nitro = 100;
    let nitroHeld = false;
    let crashFlash = 0;
    const player = { y: ALL_LANES[2], lane: 2, v: 95, ang: 0, vy: 0 };
    const traffic = [];
    const marks = [];
    const rain = Array.from({ length: 70 }, () => ({ x: Math.random() * W, y: Math.random() * H, s: 120 + Math.random() * 80 }));
    let lap = 1;
    let lapTimer = 0;
    const speedEl = document.getElementById('hud-speed');
    const leftHudEl = document.getElementById('hud-left');
    const demoBtn = document.getElementById('demo-toggle');
    const nitroBox = document.getElementById('hud-nitro');
    const nitroFill = document.getElementById('hud-nitro-fill');
    const demoHint = document.getElementById('hud-demo-hint');
    const goBox = document.getElementById('demo-gameover');
    const goScoreEl = document.getElementById('go-score');
    const goBestEl = document.getElementById('go-best');
    const retryBtn = document.getElementById('demo-retry');
    const exitBtn = document.getElementById('demo-exit');
    let hudTimer = 0;

    function syncHudUi() {
      if (demoBtn) {
        demoBtn.textContent = mode === 'auto' ? '▶ DRIVE DEMO' : 'ESC AUTO';
        demoBtn.classList.toggle('is-playing', mode !== 'auto');
      }
      if (nitroBox) nitroBox.hidden = mode !== 'playing';
      if (demoHint) demoHint.hidden = mode !== 'playing';
      if (goBox) goBox.hidden = mode !== 'gameover';
      if (leftHudEl) {
        if (mode === 'auto') {
          leftHudEl.innerHTML = `LAP <span id="hud-lap">${lap}</span>/3`;
        } else {
          const wrongWay = player.lane < 2 ? ' • 2×' : '';
          leftHudEl.textContent = `SCORE ${Math.floor(score)}  •  BEST ${bestScore}${wrongWay}`;
        }
      }
    }

    function startDemo() {
      mode = 'playing';
      score = 0;
      nitro = 100;
      nitroHeld = false;
      crashFlash = 0;
      player.lane = 2;
      player.y = ALL_LANES[2];
      player.v = 100;
      player.ang = 0;
      // Clear any traffic right on top of the player for a fair start.
      for (let i = traffic.length - 1; i >= 0; i -= 1) {
        if (traffic[i].x > scroll + PLAYER_SX - 20 && traffic[i].x < scroll + PLAYER_SX + 95) {
          traffic.splice(i, 1);
        }
      }
      sfx.ensure();
      sfx.rev();
      syncHudUi();
    }

    function exitDemo() {
      mode = 'auto';
      nitroHeld = false;
      crashFlash = 0;
      player.lane = 2;
      syncHudUi();
    }

    function shiftLane(delta) {
      if (mode !== 'playing') return;
      const next = clamp(player.lane + delta, 0, ALL_LANES.length - 1);
      if (next !== player.lane) {
        player.lane = next;
        sfx.lane();
      }
    }

    function triggerCrash() {
      mode = 'gameover';
      nitroHeld = false;
      crashFlash = 1;
      const finalScore = Math.floor(score);
      if (finalScore > bestScore) {
        bestScore = finalScore;
        try { localStorage.setItem(BEST_KEY, String(bestScore)); } catch {}
      }
      if (goScoreEl) goScoreEl.textContent = String(finalScore);
      if (goBestEl) goBestEl.textContent = String(bestScore);
      sfx.crash();
      syncHudUi();
    }

    demoBtn?.addEventListener('click', () => {
      if (mode === 'auto') startDemo();
      else exitDemo();
    });
    retryBtn?.addEventListener('click', () => startDemo());
    exitBtn?.addEventListener('click', () => exitDemo());
    heroCanvas.addEventListener('click', (e) => {
      if (mode === 'auto') {
        startDemo();
      } else if (mode === 'playing') {
        const rect = heroCanvas.getBoundingClientRect();
        const relY = e.clientY - rect.top;
        shiftLane(relY < rect.height * 0.5 ? -1 : 1);
      }
    });

    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (mode === 'playing') {
        if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
          e.preventDefault();
          shiftLane(-1);
        } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
          e.preventDefault();
          shiftLane(1);
        } else if (e.key === ' ' || e.key === 'Shift') {
          e.preventDefault();
          nitroHeld = true;
        } else if (e.key === 'Escape') {
          exitDemo();
        }
      } else if (mode === 'gameover') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          startDemo();
        } else if (e.key === 'Escape') {
          exitDemo();
        }
      }
    });
    window.addEventListener('keyup', (e) => {
      if (e.key === ' ' || e.key === 'Shift') nitroHeld = false;
    });

    function laneFree(laneY, fromX, toX) {
      return !traffic.some((c) => c.dir > 0 && Math.abs(c.y - laneY) < 4 && c.x > fromX && c.x < toX);
    }

    function spawnTraffic() {
      const isGame = mode === 'playing';
      const maxSame = isGame ? 4 : 3;
      const maxOpp = isGame ? 4 : 3;
      const sameDir = traffic.filter((c) => c.dir > 0).length;
      const opp = traffic.length - sameDir;
      if (sameDir < maxSame && Math.random() < (isGame ? 0.045 : 0.03)) {
        const laneY = pick(Math.random, LANES_RIGHT);
        const x = scroll + W + 20 + Math.random() * 60;
        if (laneFree(laneY, x - 34, x + 34)) {
          traffic.push({ x, y: laneY, dir: 1, v: 42 + Math.random() * 24, color: pick(Math.random, TRAFFIC), passed: false });
        }
      }
      if (opp < maxOpp && Math.random() < (isGame ? 0.04 : 0.025)) {
        const laneY = pick(Math.random, LANES_LEFT);
        const x = scroll + W + 20 + Math.random() * 80;
        if (!traffic.some((c) => c.dir < 0 && Math.abs(c.y - laneY) < 4 && Math.abs(c.x - x) < 38)) {
          traffic.push({ x, y: laneY, dir: -1, v: 68 + Math.random() * 34, color: pick(Math.random, TRAFFIC), passed: false });
        }
      }
    }

    // day -> sunset -> night (rain) -> dawn cycle
    function envAt(t) {
      const c = t % 48;
      const keys = [
        [0, 0, [0, 0, 0]],
        [14, 0, [0, 0, 0]],
        [19, 0.28, [255, 110, 40]],
        [24, 0.62, [10, 14, 40]],
        [38, 0.62, [10, 14, 40]],
        [43, 0.22, [255, 150, 120]],
        [48, 0, [0, 0, 0]],
      ];
      for (let i = 0; i < keys.length - 1; i += 1) {
        const [t0, a0, c0] = keys[i];
        const [t1, a1, c1] = keys[i + 1];
        if (c >= t0 && c <= t1) {
          const k = (c - t0) / (t1 - t0);
          return {
            dark: lerp(a0, a1, k),
            color: c0.map((v, j) => Math.round(lerp(v, c1[j], k))),
            rain: c > 27 && c < 36,
          };
        }
      }
      return { dark: 0, color: [0, 0, 0], rain: false };
    }

    function headlight(x, y, dir, len) {
      for (let i = 2; i < len; i += 1) {
        const spread = Math.floor(i * 0.35);
        const a = 0.22 * (1 - i / len);
        ctx.fillStyle = `rgba(255,236,170,${a.toFixed(3)})`;
        ctx.fillRect(Math.round(x + dir * i), Math.round(y - 2 - spread), 1, 5 + spread * 2);
      }
    }

    function glow(x, y, rad, rgb, alpha) {
      for (let r = rad; r >= 1; r -= 1) {
        ctx.fillStyle = `rgba(${rgb},${(alpha * (1 - r / (rad + 1))).toFixed(3)})`;
        ctx.fillRect(Math.round(x - r), Math.round(y - r), r * 2 + 1, r * 2 + 1);
      }
    }

    function update(dt, t) {
      if (reduceMotion && mode === 'auto') dt = 0;
      if (crashFlash > 0) crashFlash = Math.max(0, crashFlash - dt * 2.5);
      if (mode === 'gameover') {
        player.v = lerp(player.v, 0, clamp(dt * 4, 0, 1));
        return;
      }

      const pxw = scroll + PLAYER_SX;
      const isPlaying = mode === 'playing';
      const boosting = isPlaying && nitroHeld && nitro > 2;

      if (isPlaying) {
        if (boosting) nitro = Math.max(0, nitro - dt * 36);
        else nitro = Math.min(100, nitro + dt * 16);
        const speedRamp = Math.min(55, score * 0.045);
        const targetV = (104 + speedRamp) * (boosting ? 1.48 : 1);
        player.v = lerp(player.v, targetV, clamp(dt * 3.0, 0, 1));
      } else {
        // player AI: overtake slower traffic inside right lanes (indices 2, 3)
        if (player.lane < 2) player.lane = 2;
        const curLane = ALL_LANES[player.lane];
        const blocker = traffic.find((c) => c.dir > 0 && Math.abs(c.y - curLane) < 4 && c.x > pxw && c.x < pxw + 42);
        let targetV = 96 + Math.sin(t * 0.5) * 10;
        if (blocker) {
          const other = player.lane === 2 ? 3 : 2;
          if (laneFree(ALL_LANES[other], pxw - 16, pxw + 34)) player.lane = other;
          else targetV = Math.min(targetV, blocker.v);
        }
        player.v = lerp(player.v, targetV, clamp(dt * 2, 0, 1));
      }

      const ty = ALL_LANES[player.lane];
      const prevY = player.y;
      player.y = lerp(player.y, ty, clamp(dt * (isPlaying ? 9.5 : 4.5), 0, 1));
      player.vy = dt > 0 ? (player.y - prevY) / dt : 0;
      player.ang = clamp(Math.atan2(player.vy, Math.max(player.v, 20)) * (isPlaying ? 1.3 : 1.6), -0.45, 0.45);
      scroll += player.v * dt;

      // skid marks on fast lane changes
      if (Math.abs(player.vy) > 9) {
        marks.push({ x: pxw - 5, y: Math.round(player.y - 3) });
        marks.push({ x: pxw - 5, y: Math.round(player.y + 3) });
        if (marks.length > 500) marks.splice(0, marks.length - 500);
      }

      for (const c of traffic) {
        c.x += c.dir * c.v * dt;
        if (isPlaying) {
          const dx = c.x - (scroll + PLAYER_SX);
          const dy = Math.abs(c.y - player.y);
          // Forgiving arcade hitbox for clean close overtakes.
          if (Math.abs(dx) < 9.5 && dy < 5.2) {
            triggerCrash();
            return;
          }
          if (!c.passed && dx < -10) {
            c.passed = true;
            score += dy < 12 ? 25 : 10;
            sfx.pass();
          }
        }
      }
      for (let i = traffic.length - 1; i >= 0; i -= 1) {
        if (traffic[i].x < scroll - 40 || traffic[i].x > scroll + W + 200) traffic.splice(i, 1);
      }
      spawnTraffic();

      if (isPlaying) {
        const mult = (player.lane < 2 ? 2 : 1) * (boosting ? 1.8 : 1);
        score += dt * 12 * mult;
        if (nitroFill) nitroFill.style.width = `${nitro.toFixed(1)}%`;
      } else {
        lapTimer += dt;
        if (lapTimer > 16) {
          lapTimer = 0;
          lap = (lap % 3) + 1;
        }
      }

      hudTimer += dt;
      if (hudTimer > 0.08) {
        hudTimer = 0;
        if (speedEl) speedEl.textContent = String(Math.round(player.v * 1.62)).padStart(3, '0');
        syncHudUi();
      }
    }

    function draw(t, dt) {
      update(dt, t);
      const s0 = Math.floor(scroll);
      // world chunks
      const first = Math.floor(s0 / CW);
      const last = Math.floor((s0 + W) / CW);
      for (let i = first; i <= last; i += 1) ctx.drawImage(getChunk(i), i * CW - s0, 0);

      // skid marks
      ctx.fillStyle = 'rgba(15,15,18,0.55)';
      for (const mk of marks) {
        const sx = mk.x - s0;
        if (sx >= -2 && sx <= W) ctx.fillRect(Math.round(sx), mk.y, 2, 1);
      }

      // traffic
      for (const c of traffic) {
        const sx = c.x - s0;
        if (sx < -10 || sx > W + 10) continue;
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(Math.round(sx) - 5, Math.round(c.y) - 2, 12, 6);
        drawSprite(ctx, CAR_BIG, carPalette(c.color), sx, c.y, c.dir > 0 ? 0 : Math.PI);
      }

      // player car
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(PLAYER_SX - 5, Math.round(player.y) - 2, 12, 6);
      drawSprite(ctx, CAR_BIG, carPalette('#ffb847'), PLAYER_SX, player.y, player.ang);
      // nitro flame flicker
      const flameOn = (mode === 'playing' && nitroHeld && nitro > 2) || (mode === 'auto' && Math.sin(t * 3) > 0.6);
      if (flameOn) {
        ctx.fillStyle = Math.random() < 0.5 ? '#33e6ff' : '#ffffff';
        const fl = mode === 'playing' ? 3 + Math.floor(Math.random() * 4) : 1 + Math.floor(Math.random() * 3);
        ctx.fillRect(PLAYER_SX - 6 - fl, Math.round(player.y) - 1, fl, 1);
        ctx.fillRect(PLAYER_SX - 5 - fl, Math.round(player.y) + 1, Math.max(1, fl - 1), 1);
      }
      if (crashFlash > 0.02) {
        ctx.fillStyle = `rgba(255,60,40,${(crashFlash * 0.45).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }

      // atmosphere
      const env = envAt(t);
      if (env.dark > 0.01) {
        ctx.fillStyle = `rgba(${env.color[0]},${env.color[1]},${env.color[2]},${env.dark.toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
      if (env.dark > 0.3) {
        const k = (env.dark - 0.3) / 0.32;
        ctx.globalCompositeOperation = 'lighter';
        // street lamps
        const lampStart = Math.floor(s0 / 24) * 24;
        for (let wx = lampStart; wx < s0 + W + 24; wx += 24) {
          glow(wx + 6 - s0, ROAD_TOP - 4, 6, '255,190,90', 0.16 * k);
          glow(wx + 18 - s0, ROAD_BOT + 3, 6, '255,190,90', 0.16 * k);
        }
        headlight(PLAYER_SX + 6, player.y, 1, 34);
        glow(PLAYER_SX - 6, player.y, 3, '255,40,30', 0.25 * k);
        for (const c of traffic) {
          const sx = c.x - s0;
          if (sx < -40 || sx > W + 40) continue;
          headlight(sx + c.dir * 6, c.y, c.dir, 26);
        }
        ctx.globalCompositeOperation = 'source-over';
      }
      if (env.rain && !reduceMotion) {
        ctx.fillStyle = 'rgba(170,200,255,0.45)';
        for (const d of rain) {
          d.y += d.s * dt;
          d.x -= d.s * 0.25 * dt + player.v * dt * 0.2;
          if (d.y > H) {
            d.y = -3;
            d.x = Math.random() * (W + 40);
          }
          if (d.x < -2) d.x += W + 4;
          ctx.fillRect(Math.round(d.x), Math.round(d.y), 1, 3);
        }
      }
    }

    return { draw, isDemoActive: () => mode !== 'auto' };
  })();

  // ------------------------------------------------------------------ MAP THUMBNAILS
  document.querySelectorAll('.map-thumb').forEach((c, idx) => {
    const S = 48;
    c.width = S;
    c.height = S;
    const g = c.getContext('2d');
    const rng = mulberry32(300 + idx * 31);
    const type = c.dataset.map;
    if (type === 'hills') {
      const greens = ['#1d3b22', '#24472a', '#2c5532', '#35643b'];
      for (let y = 0; y < S; y += 1) {
        for (let x = 0; x < S; x += 1) {
          const h = Math.sin(x * 0.18) * 3 + Math.cos(y * 0.15 + x * 0.05) * 4 + y * 0.12;
          g.fillStyle = greens[clamp(Math.floor((h + 8) / 4.5), 0, 3)];
          g.fillRect(x, y, 1, 1);
        }
      }
      for (let i = 0; i < 40; i += 1) px(g, rng() * S, rng() * S, '#14301a', 2, 2);
      g.fillStyle = '#b8b0a0';
      for (let y = 0; y < S; y += 1) g.fillRect(Math.round(24 + Math.sin(y * 0.22) * 12), y, 2, 1);
      g.fillStyle = '#3a8fd0';
      g.fillRect(30, 6, 9, 5);
      g.fillRect(32, 5, 5, 7);
    } else if (type === 'osm') {
      // Live OSM river + dry island cutout + suspension bridge + tiny sailboat!
      g.fillStyle = '#1f3622';
      g.fillRect(0, 0, S, S);
      // City blocks left & right of river
      for (let by = 2; by < S; by += 8) {
        for (let bx = 1; bx < 12; bx += 6) {
          g.fillStyle = pick(rng, ['#4a5360', '#635852', '#3c4957']);
          g.fillRect(bx, by, 4, 5);
        }
        for (let bx = 37; bx < S - 1; bx += 6) {
          g.fillStyle = pick(rng, ['#4a5360', '#635852', '#3c4957']);
          g.fillRect(bx, by, 4, 5);
        }
      }
      // Wide blue river curving slightly
      g.fillStyle = '#1c6ea4';
      for (let y = 0; y < S; y += 1) {
        const rx = Math.round(14 + Math.sin(y * 0.08) * 2);
        g.fillRect(rx, y, 20, 1);
      }
      // Water glints
      g.fillStyle = '#5bbce6';
      for (let i = 0; i < 18; i += 1) {
        px(g, 16 + rng() * 16, rng() * S, '#5bbce6', 2, 1);
      }
      // Green island cutout (Margaret Island style!)
      g.fillStyle = '#2d5a34';
      g.fillRect(21, 5, 6, 16);
      g.fillRect(22, 3, 4, 20);
      g.fillStyle = '#b7b0a0';
      g.fillRect(21, 5, 1, 16);
      g.fillRect(26, 5, 1, 16);
      // Pond on island
      g.fillStyle = '#2a87c4';
      g.fillRect(23, 8, 2, 4);
      // Pixel bridge crossing the river with amber lights
      g.fillStyle = '#d6d0c4';
      g.fillRect(4, 26, 40, 4);
      g.fillStyle = '#333b44';
      g.fillRect(4, 27, 40, 2);
      g.fillStyle = '#ffd166';
      for (let lx = 14; lx <= 34; lx += 6) {
        g.fillRect(lx, 25, 1, 1);
        g.fillRect(lx, 30, 1, 1);
      }
      // Tiny white sailboat south of bridge
      g.fillStyle = '#f8f6ee';
      g.fillRect(29, 36, 1, 4);
      g.fillRect(30, 37, 1, 3);
      g.fillStyle = '#b85038';
      g.fillRect(28, 40, 4, 1);
    } else if (type === 'grid') {
      g.fillStyle = '#16202a';
      g.fillRect(0, 0, S, S);
      for (let by = 2; by < S; by += 12) {
        for (let bx = 2; bx < S; bx += 12) {
          g.fillStyle = pick(rng, ['#4f5a78', '#6b7380', '#5f7a72', '#7b5a6a']);
          g.fillRect(bx, by, 8, 8);
        }
      }
      g.fillStyle = '#b8bcc2';
      for (let i = 0; i < S; i += 12) {
        g.fillRect(i, 0, 1, S);
        g.fillRect(0, i, S, 1);
      }
      g.fillStyle = '#ffb847';
      g.fillRect(0, 0, S, 1);
      g.fillRect(0, S - 1, S, 1);
      g.fillRect(0, 0, 1, S);
      g.fillRect(S - 1, 0, 1, S);
    } else {
      g.fillStyle = '#1a222c';
      g.fillRect(0, 0, S, S);
      for (let i = 0; i < 160; i += 1) px(g, rng() * S, rng() * S, pick(rng, ['#3a4452', '#4b5563', '#2f3946']), 2, 2);
      g.fillStyle = '#2f6fa8';
      for (let x = 0; x < S; x += 1) g.fillRect(x, Math.round(34 + Math.sin(x * 0.15) * 4), 1, 3);
      g.fillStyle = '#c8ccd0';
      for (let k = 0; k < 6; k += 1) {
        let x = rng() * S;
        let y = rng() * S;
        let a = rng() * Math.PI * 2;
        for (let s = 0; s < 40; s += 1) {
          g.fillRect(Math.round(x), Math.round(y), 1, 1);
          a += (rng() - 0.5) * 0.5;
          x += Math.cos(a);
          y += Math.sin(a);
        }
      }
      g.fillStyle = '#ffb847';
      g.fillRect(4, 22, 40, 2);
    }
    // map pin
    g.fillStyle = '#e13e2e';
    g.fillRect(22, 14, 4, 4);
    g.fillRect(23, 18, 2, 2);
    g.fillStyle = '#ffffff';
    g.fillRect(23, 15, 1, 1);
  });

  // ------------------------------------------------------------------ COFFEE CUP
  const coffeeCanvas = document.getElementById('coffee-canvas');
  const coffee = (() => {
    if (!coffeeCanvas) return null;
    const S = 32;
    coffeeCanvas.width = S;
    coffeeCanvas.height = S;
    const g = coffeeCanvas.getContext('2d');
    return {
      draw(t) {
        g.clearRect(0, 0, S, S);
        // steam
        for (let k = 0; k < 3; k += 1) {
          for (let i = 0; i < 6; i += 1) {
            const y = 13 - ((i * 2 + Math.floor(t * 8)) % 12);
            if (y < 1) continue;
            const x = 10 + k * 4 + Math.round(Math.sin(t * 3 + i * 0.9 + k) * 1.4);
            g.fillStyle = `rgba(230,236,242,${(0.15 + (y / 13) * 0.55).toFixed(2)})`;
            g.fillRect(x, y, 1, 1);
          }
        }
        // saucer
        g.fillStyle = '#b8bcc2';
        g.fillRect(4, 28, 24, 2);
        g.fillStyle = '#8a8f96';
        g.fillRect(6, 30, 20, 1);
        // cup
        g.fillStyle = '#f2efe6';
        g.fillRect(7, 15, 16, 12);
        g.fillRect(8, 27, 14, 1);
        g.fillStyle = '#d8d3c4';
        g.fillRect(20, 16, 3, 11);
        // handle
        g.fillStyle = '#f2efe6';
        g.fillRect(23, 17, 3, 2);
        g.fillRect(25, 19, 2, 4);
        g.fillRect(23, 23, 3, 2);
        // coffee + logo stripe
        g.fillStyle = '#6b3a1c';
        g.fillRect(8, 15, 14, 2);
        g.fillStyle = '#ffb847';
        g.fillRect(9, 20, 10, 2);
        g.fillStyle = '#e13e2e';
        g.fillRect(9, 22, 10, 1);
      },
    };
  })();

  // ------------------------------------------------------------------ CHANGELOG
  const clList = document.getElementById('changelog-list');
  const clToggle = document.getElementById('cl-toggle');
  const CL_DEFAULT_VISIBLE = 5;
  let clExpanded = false;
  if (clList && Array.isArray(CFG.changelog)) {
    const entries = [];
    CFG.changelog.forEach((entry, idx) => {
      const wrap = document.createElement('div');
      wrap.className = `cl-entry${idx === 0 ? ' is-latest' : ''}`;
      if (idx >= CL_DEFAULT_VISIBLE) wrap.classList.add('is-hidden');
      const head = document.createElement('div');
      head.className = 'cl-head';
      const ver = document.createElement('span');
      ver.className = 'cl-ver';
      ver.textContent = `v${entry.version}`;
      const title = document.createElement('span');
      title.className = 'cl-title';
      title.textContent = entry.title;
      const date = document.createElement('span');
      date.className = 'cl-date';
      date.textContent = entry.date;
      head.append(ver, title, date);
      const ul = document.createElement('ul');
      ul.className = 'cl-items';
      for (const item of entry.items) {
        const li = document.createElement('li');
        li.textContent = item;
        ul.append(li);
      }
      wrap.append(head, ul);
      clList.append(wrap);
      entries.push(wrap);
    });

    if (clToggle) {
      if (entries.length <= CL_DEFAULT_VISIBLE) {
        clToggle.hidden = true;
      } else {
        clToggle.textContent = `SHOW ALL (${entries.length})`;
        clToggle.addEventListener('click', () => {
          clExpanded = !clExpanded;
          entries.forEach((el, i) => {
            if (i >= CL_DEFAULT_VISIBLE) el.classList.toggle('is-hidden', !clExpanded);
          });
          clToggle.textContent = clExpanded ? 'SHOW LESS' : `SHOW ALL (${entries.length})`;
          clToggle.setAttribute('aria-expanded', String(clExpanded));
          sfx.click();
        });
      }
    }
  }

  // ------------------------------------------------------------------ fuel bar
  const fuel = clamp(Number(CFG.fuelPercent) || 0, 0, 100);
  const fuelVal = document.getElementById('fuel-val');
  if (fuelVal) fuelVal.textContent = `${fuel}%`;
  requestAnimationFrame(() => {
    const fill = document.getElementById('fuel-fill');
    if (fill) setTimeout(() => (fill.style.width = `${fuel}%`), 300);
  });

  // ------------------------------------------------------------------ copy button
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const src = document.getElementById(btn.dataset.copy);
      if (!src) return;
      const text = src.textContent.replace(/^\$\s?/gm, '');
      try {
        await navigator.clipboard.writeText(text);
        toast('COPIED TO CLIPBOARD ✓');
      } catch {
        toast('COPY FAILED');
      }
    });
  });

  // ------------------------------------------------------------------ feedback -> GitHub issue
  const form = document.getElementById('feedback-form');
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const type = form.querySelector('input[name="fb-type"]:checked')?.value || 'bug';
    const title = document.getElementById('fb-title').value.trim();
    const body = document.getElementById('fb-body').value.trim();
    if (!title) {
      toast('ENTER A TITLE FIRST');
      return;
    }
    const prefix = { bug: '[BUG]', idea: '[IDEA]', love: '[FEEDBACK]' }[type];
    const label = { bug: 'bug', idea: 'enhancement', love: 'feedback' }[type];
    const fullBody = `${body || '_No description_'}\n\n---\nSent from the AnyRace website • v${CFG.version || ''} • ${navigator.userAgent}`;
    const base = CFG.issuesUrl || 'https://github.com/BordasDaniel/AnyRace/issues/new';
    const url = `${base}?title=${encodeURIComponent(`${prefix} ${title}`)}&body=${encodeURIComponent(fullBody)}&labels=${encodeURIComponent(label)}`;
    window.open(url, '_blank', 'noopener');
    toast('THANKS, DRIVER! ♥');
    form.reset();
  });

  // ------------------------------------------------------------------ live GitHub stats
  (async function loadGitHubStats() {
    const statusEl = document.getElementById('gh-status');
    const starsEl = document.getElementById('gh-stars');
    const forksEl = document.getElementById('gh-forks');
    const issuesEl = document.getElementById('gh-issues');
    const commitEl = document.getElementById('gh-commit');
    if (!statusEl || !starsEl || !forksEl || !issuesEl) return;

    const match = String(CFG.repoUrl || '').match(/github\.com\/([^/]+)\/([^/#?]+)/i);
    if (!match) {
      statusEl.textContent = 'OFFLINE';
      return;
    }
    const owner = match[1];
    const repo = match[2].replace(/\.git$/i, '');
    const cacheKey = `anyrace_gh_${owner}_${repo}`;

    const applyData = (data, label, cls) => {
      starsEl.textContent = String(data.stars ?? '—');
      forksEl.textContent = String(data.forks ?? '—');
      issuesEl.textContent = String(data.issues ?? '—');
      statusEl.textContent = label;
      statusEl.className = `tag ${cls}`;
      if (commitEl && data.commitMsg) {
        commitEl.hidden = false;
        commitEl.innerHTML = '';
        const sha = document.createElement('b');
        sha.textContent = data.commitSha || '';
        const text = document.createTextNode(
          ` ${data.commitMsg}${data.commitDate ? ` (${data.commitDate})` : ''}`
        );
        commitEl.append(document.createTextNode('LATEST COMMIT: '), sha, text);
      }
    };

    try {
      const cachedRaw = sessionStorage.getItem(cacheKey);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw);
        if (Date.now() - cached.ts < 10 * 60 * 1000) {
          applyData(cached.data, 'CACHED', 'is-cached');
          return;
        }
      }
    } catch {}

    try {
      const [repoRes, commitRes] = await Promise.all([
        fetch(`https://api.github.com/repos/${owner}/${repo}`),
        fetch(`https://api.github.com/repos/${owner}/${repo}/commits?per_page=1`),
      ]);
      if (!repoRes.ok) throw new Error(`GitHub API ${repoRes.status}`);
      const repoJson = await repoRes.json();
      let commitSha = '';
      let commitMsg = '';
      let commitDate = '';
      if (commitRes.ok) {
        const commits = await commitRes.json();
        const latest = Array.isArray(commits) ? commits[0] : null;
        if (latest) {
          commitSha = String(latest.sha || '').slice(0, 7);
          commitMsg = String(latest.commit?.message || '').split('\n')[0].slice(0, 56);
          commitDate = String(latest.commit?.committer?.date || '').slice(0, 10);
        }
      }
      const data = {
        stars: repoJson.stargazers_count,
        forks: repoJson.forks_count,
        issues: repoJson.open_issues_count,
        commitSha,
        commitMsg,
        commitDate,
      };
      try { sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data })); } catch {}
      applyData(data, 'LIVE', 'is-live');
    } catch {
      statusEl.textContent = 'OFFLINE';
    }
  })();

  // ------------------------------------------------------------------ PRESS ENTER TO START
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    if (hero?.isDemoActive()) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'A') return;
    sfx.rev();
    setTimeout(() => {
      if (CFG.playUrl) window.location.href = CFG.playUrl;
    }, 250);
  });

  // ------------------------------------------------------------------ main loop
  function resizeAll() {
    bg?.resize();
  }
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resizeAll, 120);
  });
  resizeAll();

  let last = performance.now();
  let bgAcc = 0;
  let coffeeAcc = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now / 1000;
    logo?.draw(t);
    hero?.draw(t, dt);
    bgAcc += dt;
    if (bgAcc >= 1 / 30) {
      bg?.draw(t, bgAcc);
      bgAcc = 0;
    }
    coffeeAcc += dt;
    if (coffeeAcc >= 1 / 12) {
      coffee?.draw(t);
      coffeeAcc = 0;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
