// Smoke test: starts the game in a real browser and fails if anything is broken.
// Usage: node tests/smoke.cjs [folder]   (default: repository root)
// Runs in GitHub Actions before every deploy; a failure stops the deploy.
// The multiplayer part runs only locally, see 'Mehrspieler' below.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
// Note: CI machines have no GPU, so WebGL is software-rendered at only a few frames per second.
// Clicks therefore use force (no waiting for 'stable' elements) and waits are generous.

const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
// The browser test runs on a temporary copy, so it can pretend that a new version was deployed.
const SERVE = fs.mkdtempSync(path.join(require('os').tmpdir(), 'kk-smoke-'));
function setVersion(v) {
  const edit = (f, re, to) => { const p = path.join(SERVE, f); fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace(re, to)); };
  edit('index.html', /<meta name="kk-version" content="[^"]*" data-date="[^"]*">/, `<meta name="kk-version" content="${v}" data-date="2026-01-02">`);
  edit('sw.js', /const VERSION = '[^']*';/, `const VERSION = 'kk-${v}';`);
  fs.writeFileSync(path.join(SERVE, 'version.json'), JSON.stringify({ version: v, date: '2026-01-02' }));
}
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

let failed = 0;
const ok = msg => console.log('  ok   ' + msg);
const bad = msg => { failed++; console.log('  FAIL ' + msg); };
const check = (cond, msg) => (cond ? ok(msg) : bad(msg));
// On GitHub the browser test runs in eight parts at the same time (KK_PART=1..8, see .github/workflows/pages.yml), about
// equal in length: 1 game, offline, save, the leader; 2 graphics; 3 measuring and calm edges; 4 day/night and weather,
// update notice; 5 Christmas edition, airport, city; 6 sound studio, music test, jungle; 7 desert, volcano, tap to start;
// 8 mountain, moon, Christmas market. Without KK_PART everything runs. The multiplayer part only runs locally: after every
// part, or on its own with KK_PART=mp; KK_MP_TEST=0 leaves it out. tests/alle.sh runs all of it, four at a time.
const ONLY_MP = process.env.KK_PART === 'mp', PART = +process.env.KK_PART || 0;
if (process.env.KK_PART && !ONLY_MP && !(PART >= 1 && PART <= 8)) { console.log('KK_PART muss 1 bis 8 oder mp sein, nicht ' + process.env.KK_PART); process.exit(1); }
const part = n => !ONLY_MP && (!PART || PART === n);

function serve() {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(SERVE, p);
    if (!file.startsWith(SERVE) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r(server)));
}

function staticChecks() {
  console.log('Dateien');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const pre = [...sw.match(/const PRECACHE = \[([\s\S]*?)\];/)[1].matchAll(/'\.\/([^']*)'/g)].map(m => m[1]).filter(Boolean);
  for (const f of pre) if (!fs.existsSync(path.join(ROOT, f))) bad('sw.js speichert ' + f + ', aber die Datei fehlt');
  const refs = new Set();
  for (const page of ['index.html', 'tonstudio.html', 'musiktest.html', 'fonts/fonts.css', 'manifest.webmanifest']) {
    const txt = fs.readFileSync(path.join(ROOT, page), 'utf8'), dir = path.dirname(page);
    for (const m of txt.matchAll(/(?:src|href)="([^"#:]+)"|url\(([^):]+)\)|"src":\s*"([^"]+)"/g)) {
      const ref = (m[1] || m[2] || m[3]).replace(/^\.\//, '');
      if (/^https?:/.test(ref)) continue;
      const norm = path.posix.normalize(path.posix.join(dir, ref));
      refs.add(norm === '.' ? 'index.html' : norm);   // a link to ./ is the start page
    }
  }
  for (const r of refs) {
    if (!fs.existsSync(path.join(ROOT, r))) bad('verlinkt, aber fehlt: ' + r);
    else if (!pre.includes(r)) bad(r + ' wird geladen, steht aber nicht in sw.js (PRECACHE) – offline würde es fehlen');
  }
  check(!/https?:\/\/(?!threejs\.org)/.test(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')), 'index.html lädt nichts von fremden Servern');
  ok(refs.size + ' verlinkte Dateien geprüft, ' + pre.length + ' Einträge im Offline-Speicher');
}

async function main() {
  staticChecks();
  fs.cpSync(ROOT, SERVE, { recursive: true, filter: src => !/node_modules|\.git$/.test(src) });
  setVersion('aaa111');
  const server = await serve();
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  // sound without a tap, so that „Tippe zum Starten“ does not stand in front of every page; that screen has its own
  // test below („Tippe zum Starten“) in a browser that is as strict as the iPhone
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.addInitScript(() => {
    window.__osc = 0;
    const C = window.AudioContext;
    window.AudioContext = class extends C { createOscillator() { window.__osc++; return super.createOscillator(); } };
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(process.env.CI ? 90000 : 30000);   // GitHub's machines differ by a factor of two; without a graphics card a page load took up to 37 s there
  const errors = [], foreign = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  page.on('request', r => { if (!r.url().startsWith(base) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) foreign.push(r.url()); });

  // the new menu: „Spielen“ opens the start screen, „Los geht's“ starts the round
  // the forced clicks go through the loading screen; a player cannot do that, so wait until it has lifted
  const startRound = async p => { await p.waitForFunction(() => window.kkReady, null, { timeout: 60000 }).catch(() => {}); if (await p.isVisible('#playBtn')) await p.click('#playBtn', { force: true }); await p.click('#startBtn', { force: true }); };
  const openPlay = async p => { await p.waitForSelector('#playBtn', { state: 'visible' }); await p.click('#playBtn', { force: true }); };
  // a tap on a map card only chooses it, without loading anything; the reload here stands for the next visit
  const pickMap = async (p, m, q) => {
    let nav = 0; const on = () => nav++; p.on('framenavigated', on);
    await p.click('#mapSeg [data-m="' + m + '"]', { force: true }); await p.waitForTimeout(300); p.off('framenavigated', on);
    const quiet = nav === 0 && await p.evaluate(m => mapPick === m && MAP !== m && document.querySelector('#mapSeg [data-m="' + m + '"]').getAttribute('aria-pressed') === 'true', m);
    check(quiet, 'Kartenwahl: ' + m + ' antippen wählt sofort aus, ohne neu zu laden');
    await p.goto(base + (q || '?normal')); await openPlay(p);
  };
  // shared checks for the maps with buildings (Stadt, Flughafen, Wüste): map choice, no crate on a roof, routes, round, shots
  async function urbanMapChecks(page, m, name, q) {
    await page.goto(base + (q || '?normal'));
    await openPlay(page);
    await pickMap(page, m, q);
    await page.waitForSelector('#startBtn', { state: 'visible' });
    check(await page.evaluate(m => MAP === m && URBAN && URB.boxes.length >= (m === 'mond' ? 10 : 17) && localStorage.getItem('kk-map') === m, m), name + ': Kartenwahl, Gebäude stehen');
    check(await page.evaluate(() => {
      // crates never land on a roof: 600 drop spots, and a crate the wind pushes towards a house stays on the ground
      for (let i = 0; i < 600; i++) { const sp = dropSpot(DROPS[i % 2], i % 3 ? 1 : -1, i % 7 === 0); if (!urbanFree(sp.x, sp.z, 1)) return false; }
      DN.setWeather('regen', true, 1); DN.wx.s = 1; updateMood(0.05); const b = URB.boxes[0];
      const c = spawnCrate(b.x0 - 1.4, (b.z0 + b.z1) / 2, true, false, 'blau'); WX.dir = 0;
      for (let i = 0; i < 200; i++) wxCrate(c, 0.1);
      const ok = urbanFree(c.x, c.z, 1); removeCrate(c); DN.setWeather('klar', false); DN.wx.s = 0; return ok;
    }), name + ': Kisten landen nie auf Dächern, auch nicht durch Wind');
  if (m === 'wueste' || m === 'mond' || m === 'dschungel' || m === 'weihnachtsmarkt') check(await page.evaluate(() => URB.zones.every(zs => {
    // each crate colour lands on both halves of the field: on average as close to one base as to the other
    const d = b => zs.reduce((a, r) => a + r.w * Math.hypot((r.x0 + r.x1) / 2 - b.x, (r.z0 + r.z1) / 2 - b.z), 0);
    return Math.abs(d(BASES[0]) - d(BASES[1])) < 0.5 && zs.some(r => r.z1 > 0) && zs.some(r => r.z0 < 0);
  })), name + ': blaue und gelbe Kisten landen auf beiden Seiten, für beide Basen gleich weit');
    check(await page.evaluate(() => {
      // every unit, on foot and in a tank, from both bases to every drop zone, the gold spot, the pads and the enemy HQ: arrives, never inside a building
      const goals = [];
      for (const zs of URB.zones.concat([URB.gold])) for (const z of zs) goals.push({ x: (z.x0 + z.x1) / 2, z: (z.z0 + z.z1) / 2 });
      goals.push({ x: hqs[1].x, z: hqs[1].z + 4 }, { x: pads[0].x, z: pads[0].z }, { x: pads[1].x, z: pads[1].z });
      for (const kind of [undefined, 'tank']) for (const team of [0, 1]) for (const g of goals) {
        const B = BASES[team], u = spawnUnit(team, B.x + 2, B.z + (team ? 3 : -3), 'kaempfer', kind); let i = 0, inside = 0;
        const gg = navNearest(navGrid(kind ? 1 : 0), navCell(g.x), navCell(g.z)), gx = NAV.O + gg[0] + 0.5, gz = NAV.O + gg[1] + 0.5;
        for (; i < 4000; i++) { if (moveToward(u, gx, gz, 0.05, ALLY, 1.6)) break; resolve(u); if (!urbanFree(u.x, u.z, (u.r || 0.45) - 0.05)) inside++; }
        u.alive = false; scene.remove(u.bot.g); scene.remove(u.bot.blob); u.tag.el.remove(); units.splice(units.indexOf(u), 1);
        if (i >= 4000 || inside) return false;
      }
      return true;
    }), name + ': Wegfindung: Blechling und Panzer beider Teams kommen überall hin, durch Gassen, Tore und um Gebäude');
    await startRound(page);
    await page.waitForTimeout(1500);
    check(await page.evaluate(() => state === 'play' && renderer.info.render.calls > 50 && renderer.info.render.calls < 500), name + ': Runde läuft, unter 500 Zeichenvorgänge pro Bild');
    check(await page.evaluate(() => {
      // a house stops direct shots; the mortar lobs over it (the shots themselves are followed, other units may join the fight)
      peaceT = 0; const b = URB.boxes.find(b => ['house', 'hangar', 'gate', 'pyr', 'boulder', 'temple', 'stall'].includes(b.k) && b.x0 > -40 && b.x1 < 40), cz = (b.z0 + b.z1) / 2;
      const a = spawnUnit(0, b.x0 - 2, cz, 'kaempfer'), e = spawnUnit(1, b.x1 + 2, cz, 'kaempfer');
      const pin = () => { a.x = b.x0 - 2; a.z = cz; e.x = b.x1 + 2; e.z = cz; };
      pin(); a.cd = 0; const before = new Set(shots); fire(a, Math.PI / 2); const mine = shots.filter(s => !before.has(s)); let maxX = -99;
      for (let i = 0; i < 60; i++) { update(0.02); pin(); for (const s of mine) if (shots.includes(s)) maxX = Math.max(maxX, s.x); }
      const direct = mine.length > 0 && mine.every(s => !shots.includes(s)) && maxX < b.x1 && urbanBlocked(a.x, a.z, e.x, e.z);
      a.alive = false; const mo = spawnUnit(0, b.x0 - 2, cz, 'fahrzeug', 'moerser'); e.hp = e.maxHp; const hp2 = e.hp;
      mo.cd = 0; mo.h = mo.hull = Math.PI / 2; const b2 = new Set(shots); fire(mo, Math.PI / 2, 1, e); const shell = shots.find(s => !b2.has(s));
      for (let i = 0; i < 200; i++) { update(0.02); mo.x = b.x0 - 2; mo.z = cz; e.x = b.x1 + 2; e.z = cz; }
      const lob = !!shell && shell.arc && shell.x1 > b.x1 && !shots.includes(shell) && e.hp < hp2;
      for (const u of [a, e, mo]) { u.alive = false; scene.remove(u.bot.g); scene.remove(u.bot.blob); u.tag.el.remove(); units.splice(units.indexOf(u), 1); }
      return direct && lob;
    }), name + ': Gebäude halten Schüsse auf, nur der Mörser schießt darüber');
  }
  const clickHidden = (p, sel) => p.evaluate(sel => document.querySelector(sel).click(), sel);
  // streets with standing water (Stadt, Flughafen, Weihnachtsmarkt): the puddles mirror the scene, rain fills them
  const streetChecks = async (page, name) => { const r = await page.evaluate(() => {
    const keep = updateMood, cam = updateCamera, pose = (c, l) => { updateCamera = () => { camera.position.set(...c); camera.lookAt(...l); camera.updateMatrixWorld(); }; updateCamera(); };
    updateMood = () => {};
    // a puddle in the open, seen at a flat angle
    // the hollows are random with every load; on the market, mostly under snow, there may be no big one in the open: then let the water rise as in rain
    const cov = STREET.cover.value; let P = null;
    for (let c = cov; c <= 0.41 && !P; c += 0.03) { STREET.cover.value = c; for (let x = -30; x <= 30 && !P; x += 1.5) for (let z = -30; z <= 30 && !P; z += 1.5) if (STREET.water(x, z) && STREET.water(x + 0.7, z) && STREET.water(x, z + 0.7) && STREET.water(x - 0.7, z - 0.7) && urbanFree(x, z, 1.5) && urbanFree(x, z + 5, 1)) P = [x, z]; }
    const cover = +STREET.cover.value.toFixed(2);
    if (!P) { STREET.cover.value = cov; updateMood = keep; updateCamera = cam; return { ok: false, P }; }
    pose([P[0], 1.9, P[1] + 5], [P[0], 0.3, P[1]]);
    const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const shot = () => { const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    gfxRender(); gfxRender(); const a = MIRROR.on.value === 1 && MIRROR.seen ? shot() : null, calls = renderer.info.render.calls;
    const r = window.mirrorRender; window.mirrorRender = null; MIRROR.on.value = 0; gfxRender(); const b = shot(); window.mirrorRender = r;
    let diff = 0; if (a) for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 18) diff++;
    const ground = scene.children.find(o => o.material === STREET.mat), own = (ground.userData.kkTiles || [ground])[0].layers, hidden = !own.test(new THREE.Layers()) && own.test(camera.layers);   // split into tiles (tiles.js): they carry the layer
    const m = GFX.mode; GFX.mode = 'schnell'; const f = MIRROR.frames; gfxRender(); gfxRender(); const low = MIRROR.frames === f; GFX.mode = m;
    updateMood = keep; updateCamera = cam; STREET.cover.value = cov;
    // rain raises the water
    const c0 = STREET.cover.value, wet = WX.wet; WX.wet = 1; updateMood(0.001); const more = STREET.cover.value > c0 + 0.1 && STREET.film.value > 0.9; WX.wet = wet; updateMood(0.001);
    return { ok: !!a && diff > w * h * 0.004 && hidden && low && more && calls < 500 && gl.getError() === 0, P, cover, seen: !!a, diff: +(diff / (w * h)).toFixed(4), hidden, low, more, calls };
  }); check(r.ok, name + ': Pfützen spiegeln die Umgebung, bei Regen steigt das Wasser, auf „Niedrig“ ohne Spiegelbild (' + JSON.stringify(r) + ')'); };

  // small animals (animals.js): the right kinds, in places that are free, they flee, one draw call each, nothing on „Niedrig“
  const animalChecks = async (page, name, kinds) => {
    const res = await page.evaluate(() => {
      const keep = units.map(u => [u.x, u.z]), o = { kinds: Object.keys(ANIMALS.kinds).sort().join(','), meshes: 0, bad: [], fled: {} };
      scene.traverse(q => { if (q.name === 'kkTier') o.meshes++; });
      const away = () => { for (const u of units) { u.x = 0; u.z = LIM + 60; } };
      const run = n => { for (let i = 0; i < n; i++) ANIMALS.step(0.03); };
      away(); run(500);   // 15 s on their own
      for (const a of ANIMALS.list) {
        if (![a.x, a.y, a.z, a.h].every(Number.isFinite)) o.bad.push(a.k + ' NaN');
        else if (a.st !== 'flug' && a.st !== 'weg' && !(JUNGLE && a.k !== 'eidechse') && !urbanFree(a.x, a.z, 0)) o.bad.push(a.k + ' im Haus');
        else if (Math.abs(a.x) > LIM + 5 || Math.abs(a.z) > LIM + 5) o.bad.push(a.k + ' draußen');
      }
      for (const k in ANIMALS.kinds) {   // someone steps up to one of them
        o.fled[k] = false;
        for (const a of ANIMALS.kinds[k].items.filter(a => a.st === 'ruhe' || a.st === 'lauf').slice(0, 4)) {
          const x = a.x, z = a.z; units[0].x = x + 1.4; units[0].z = z + 0.3; run(45);
          if (a.st === 'weg' || Math.hypot(a.x - x, a.z - z) > 0.8) o.fled[k] = true;
          away(); run(5);
          if (o.fled[k]) break;
        }
      }
      units.forEach((u, i) => { [u.x, u.z] = keep[i]; });
      const m = GFX.mode; GFX.mode = 'schnell'; updateMood(0.02); o.low = ANIMALS.meshes.every(q => !q.visible); GFX.mode = m; updateMood(0.02); o.high = ANIMALS.meshes.every(q => q.visible);
      return o;
    });
    const want = kinds.slice().sort();
    check(res.kinds === want.join(',') && res.meshes === want.length && !res.bad.length && Object.values(res.fled).every(Boolean) && (!want.length || (res.low && res.high)),
      name + ': kleine Tiere (' + (want.join(', ') || 'keine') + ') laufen frei herum und flüchten, wenn jemand kommt' + (res.bad.length || !Object.values(res.fled).every(Boolean) ? ' ' + JSON.stringify(res) : ''));
  };
  // the ground wears real materials (ground.js): view = [camera, look], spots = [x, z, number of the material that must lie there]
  const groundChecks = async (page, name, view, spots, plants) => { const r = await page.evaluate(([view, spots, plants]) => {
    const keep = updateMood, cam = updateCamera; updateMood = () => {};
    updateCamera = () => { camera.position.set(...view[0]); camera.lookAt(...view[1]); camera.updateMatrixWorld(); }; updateCamera();
    const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, c = document.querySelector('[data-gopt=ground]');
    const shot = () => { gfxRender(); const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    const differ = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 12) n++; return +(n / (w * h)).toFixed(3); };
    const o = { layers: GROUND.on && GROUND.layers.length === 4 };
    o.spots = spots.every(([x, z, i]) => GROUND.weightAt(x, z)[i] > 0.6);
    shot(); const on = shot(), deep = GROUND.U.uGP.value, d0 = deep.clone(); o.mirrorBack = GFX.grd.value === 1; deep.set(0, 0, 0, 0); o.depth = differ(on, shot()); deep.copy(d0);
    // the switch, live: old ground, no plants; and back again
    c.click(); o.off = GFX.grd.value === 0 && GROUND.plants.every(p => !p.visible) && localStorage.getItem('kk-g-ground') === '0'; o.change = differ(on, shot());
    c.click(); o.on = GFX.grd.value === 1 && GROUND.plants.every(p => p.visible) && c.getAttribute('aria-checked') === 'true';
    const m = GFX.mode; gfxSet('schnell', false); o.low = GFX.grd.value === 0 && GROUND.plants.every(p => !p.visible); gfxSet(m, false);
    // plants stand at the water, never on a bridge
    const M = new THREE.Matrix4(), P = new THREE.Vector3(); o.wrong = 0; o.plants = GROUND.plants.length === plants && (!plants || GROUND.counts.Shore > 20);
    for (const p of GROUND.plants) for (let i = 0; i < p.count; i++) { p.getMatrixAt(i, M); P.setFromMatrixPosition(M);
      if (onBridge(P.x, P.z) || onJBridge(P.x, P.z) || !(DESERT ? URB.ponds.some(q => Math.hypot(P.x - q.x, P.z - q.z) < q.r + 1) : hgtRaw(P.x, P.z) < -1.05)) o.wrong++; }
    o.gl = gl.getError(); updateMood = keep; updateCamera = cam;
    return Object.assign(o, { ok: o.layers && o.spots && o.mirrorBack && o.depth > 0.03 && o.off && o.change > 0.15 && o.on && o.low && o.plants && !o.wrong && !o.gl });
  }, [view, spots, plants]); check(r.ok, name + ': Boden mit vier Materialien und Tiefe, Pflanzen und Steine nur am Ufer, Schalter wirkt sofort, „Niedrig“ wie früher (' + JSON.stringify(r) + ')'); };
  if (part(1)) {   // Spiel
  console.log('Spiel');
  await page.goto(base);
  await page.waitForSelector('#playBtn', { state: 'visible' });
  check(await page.evaluate(() => typeof THREE === 'object' && THREE.REVISION === '128'), 'three.js r128 geladen');
  check(await page.evaluate(() => [...document.querySelectorAll('#panelStart button')].filter(b => b.offsetParent).map(b => b.id).join() === 'playBtn,netBtn,settingsBtn'), 'Hauptmenü: nur Spielen, Mehrspieler, Einstellungen');
  check(await page.evaluate(() => {
    // the multiplayer screen shows the connection steps and copies a log without addresses (#48)
    document.querySelector('#netBtn').click();
    const steps = [...document.querySelectorAll('#netSteps li')].map(li => li.textContent);
    netLog('Test 192.168.178.20 und fe80::1c2b:3a4d:5e6f:7a8b');
    const t = netDiagText(); diagReset(); document.querySelector('#netBack').click();
    return steps.length === 5 && /Vermittlungsserver erreicht/.test(steps[0]) && /Art der Verbindung/.test(steps[3]) && /Spiel läuft/.test(steps[4])
      && /^Kistenkrawall Verbindungsprotokoll/.test(t) && /Version: .* · /.test(t) && !/192\.168|fe80/.test(t) && /\[Adresse\]/.test(t)
      && !!document.querySelector('#netDiagCopy') && !!document.querySelector('#netOverlayCopy');
  }), 'Mehrspieler: Verbindungsdetails mit fünf Schritten, „Details kopieren“ ohne Adressen');
  check(/^Zuletzt: Insel, normal/.test(await page.textContent('#lastLine')), 'Hauptmenü zeigt die letzte Wahl');
  check(await page.evaluate(() => [...document.querySelectorAll('#menu button')].filter(b => b.offsetParent).every(b => b.getBoundingClientRect().height >= 44)), 'Tippflächen im Menü mindestens 44 px hoch');
  check(await page.evaluate(() => /user-scalable=no/.test(document.querySelector('meta[name=viewport]').content) && /maximum-scale=1/.test(document.querySelector('meta[name=viewport]').content)), 'Seite lässt sich nicht versehentlich zoomen');
  check(await page.evaluate(() => document.fonts.check("20px 'Bowlby One SC'")), 'Schrift Bowlby One SC geladen');
  // software rendering makes the start slow, so record whether the hint ever appeared instead of looking at one moment
  await page.evaluate(() => { const el = document.querySelector('#joyHint'); new MutationObserver(() => { if (!el.hidden) window.__jhShown = true; }).observe(el, { attributes: true }); });
  await startRound(page);
  await page.waitForSelector('#hud', { state: 'visible' });
  check(await page.evaluate(() => window.__jhShown === true), 'Starthinweis erscheint bei neuem Spiel');
  await page.waitForTimeout(1500);
  check(await page.evaluate(() => renderer.info.render.calls > 50), '3D-Szene wird gezeichnet');
  check(await page.evaluate(() => state === 'play' && units.length >= 6), 'Runde läuft mit beiden Teams');
  check(await page.evaluate(() => music && /^ruhe(_x)?$/.test(music.playing || '')), 'Musik: Bauruhe läuft beim Rundenstart');
  check(await page.evaluate(() => soundVol === 0.7 && musicVol === 0.1 && mainVol === 1 && natVol === 0.5 && natureOut && mainOut), 'Standardlautstärke: Gesamt 100 %, Musik 10 %, Effekte 70 %, Natur und Wetter 50 %');
  await page.click('#pauseBtn', { force: true });
  check(await page.evaluate(() => state === 'pause'), 'Pause funktioniert');
  check(await page.evaluate(() => ['resumeBtn', 'pauseSetBtn', 'restartBtn', 'quitBtn'].every(id => document.getElementById(id).offsetParent) && document.querySelector('#quitBtn').textContent === 'Hauptmenü'), 'Pausenmenü: Weiter, Einstellungen, Neu starten, Hauptmenü');
  await page.click('#pauseSetBtn', { force: true });
  check(await page.evaluate(() => document.querySelector('#setBack').textContent === 'Zurück zur Pause' && document.querySelector('.later').offsetParent !== null), 'Einstellungen aus der Pause: „Zurück zur Pause“ und Hinweis „Gilt ab der nächsten Runde“');
  check(await page.evaluate(() => {
    const c = sel => document.querySelector(sel).click(), r = [];
    c('#diffSegS [data-d=schwer]'); r.push(diffKey === 'schwer' && D === DIFFS.normal && localStorage.getItem('kk-diff') === 'schwer'); c('#diffSegS [data-d=normal]');
    c('.tile[data-s=grafik]'); c('#shadowToggle'); r.push(renderer.shadowMap.type === THREE.PCFShadowMap && localStorage.getItem('kk-soft') === '0'); c('#shadowToggle'); r.push(renderer.shadowMap.type === THREE.PCFSoftShadowMap);
    c('#trailToggle'); r.push(!SNOW.trails && localStorage.getItem('kk-trails') === '0'); c('#trailToggle');
    c('.tile[data-s=spiel]'); c('#tipsToggle'); r.push(document.documentElement.classList.contains('notips') && localStorage.getItem('kk-tips') === '0'); c('#tipsToggle');
    c('.tile[data-s=steuerung]'); c('#invertToggle'); r.push(lookInv === -1 && localStorage.getItem('kk-inv') === '1'); c('#invertToggle');
    c('.tile[data-s=ton]'); const m = document.querySelector('.musVol input'); m.value = 0.3; m.dispatchEvent(new Event('input')); const n = document.querySelector('.natVol input'), g = document.querySelector('.mainVol input'); n.value = 0.2; n.dispatchEvent(new Event('input')); g.value = 0.6; g.dispatchEvent(new Event('input'));
    r.push(musicVol === 0.3 && document.querySelector('#musNum').textContent === '30' && natVol === 0.2 && localStorage.getItem('kk-nat') === '0.2' && mainVol === 0.6 && document.querySelector('#mainNum').textContent === '60');
    m.value = 0.1; m.dispatchEvent(new Event('input')); n.value = 0.5; n.dispatchEvent(new Event('input')); g.value = 1; g.dispatchEvent(new Event('input')); localStorage.removeItem('kk-nat'); localStorage.removeItem('kk-main');
    c('.tile[data-s=spiel]');
    return r.join();
  }) === 'true,true,true,true,true,true,true', 'Einstellungen wirken sofort und werden gespeichert (Schwierigkeit erst nächste Runde)');
  await page.keyboard.press('Escape');
  check(await page.evaluate(() => state === 'pause' && !document.querySelector('#panelPause').hidden && document.querySelector('#panelSettings').hidden), 'Escape in den Einstellungen führt zurück zur Pause');
  await page.click('#attackNowBtn', { force: true });
  await page.waitForTimeout(800);
  check(await page.evaluate(() => window.__osc > 0 && AC && AC.state === 'running'), 'Ton: Angriffssignal wird abgespielt');
  await page.keyboard.down('Space'); await page.waitForTimeout(1500); await page.keyboard.up('Space');
  check(await page.evaluate(() => window.__osc > 1), 'Ton: Schüsse werden abgespielt');
  await page.evaluate(() => AC.suspend());
  await page.mouse.click(480, 300);
  await page.waitForTimeout(300);
  check(await page.evaluate(() => AC.state === 'running'), 'Ton kommt nach Unterbrechung beim nächsten Tippen zurück');
  await page.waitForTimeout(3000);
  check(await page.evaluate(() => state === 'play'), 'Spiel läuft nach 3 Sekunden Kampf weiter');
  check(await page.evaluate(() => /^angriff(_x)?$/.test(music.playing || '')), 'Musik: Angriffsmusik während der Welle');
  check(await page.$eval('#fail', el => el.hidden), 'kein Fehlerbildschirm');
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  check(await page.evaluate(() => state === 'pause'), 'pausiert automatisch, wenn die App in den Hintergrund geht');
  await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
  await page.click('#resumeBtn', { force: true });
  // the jingle lasts only about 3.6 s; on a busy test machine a later look can come after it has ended,
  // so record which piece the round end starts instead of sampling what is playing afterwards
  check(await page.evaluate(() => { const played = [], p = music.play; music.play = function (n, o) { played.push(n); return p.call(this, n, o); };
    try { endGame(true, 'Test.'); } finally { music.play = p; }
    return played.length > 0 && played.every(n => /^sieg(_x)?$/.test(n)) && /^sieg(_x)?$/.test(music.playing || ''); }), 'Musik: Sieg-Jingle am Rundenende');

  console.log('App / offline');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(500);
  const cached = await page.evaluate(async () => { const k = await caches.keys(); return k.length ? (await (await caches.open(k[0])).keys()).length : 0; });
  check(cached >= 25, 'Service Worker hat ' + cached + ' Dateien gespeichert');
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('#playBtn', { state: 'visible' });
  await startRound(page);
  await page.waitForTimeout(1500);
  check(await page.evaluate(() => state === 'play' && renderer.info.render.calls > 50), 'Spiel startet offline');
  await ctx.setOffline(false);

  console.log('Spielstand');
  await page.evaluate(() => { pause(true); });
  await page.click('#attackNowBtn', { force: true });
  await page.waitForTimeout(2500);
  // build up a richer situation: stacked crates, a turret, a buggy, a shield, damaged HQ, a carried crate
  await page.evaluate(() => {
    const free = crates.filter(c => c.state === 'ground');
    for (const c of free.slice(0, 3)) addToPad(c, pads[0], null);
    buildTurret(0, 8, 20, true);
    const b = spawnUnit(0, -6, 30, 'fahrzeug', 'buggy'); b.hp = 99;
    giveShield(player, 77);
    hqs[1].hp = hqs[1].max * 0.6;
    const loose = crates.find(c => c.state === 'ground');
    const carrier = units.find(u => u.alive && u.team === 0 && u !== player && u.kind === 'bot' && !u.carry);
    if (loose && carrier) { carrier.carry = loose; loose.state = 'carry'; }
    stats.kills = 4;
  });
  const sum = () => page.evaluate(() => ({
    wave: waveNo, peace: Math.round(peaceT), diff: diffKey, kills: stats.kills,
    hq: hqs.map(h => Math.round(h.hp)), stacks: pads.map(p => p.stack.length),
    player: player && player.id, shield: player && Math.round(player.shield || 0),
    carried: units.filter(u => u.alive && u.carry).map(u => u.id).sort(),
    units: units.filter(u => u.alive).map(u => [u.id, u.team, u.kind, u.weapon, Math.round(u.hp), Math.round(u.x * 10), Math.round(u.z * 10), u.name]).sort((a, b) => a[0] - b[0]),
  }));
  await page.click('#pauseBtn', { force: true });
  const saved = await sum();
  const size = await page.evaluate(() => (localStorage.getItem('kk-save') || '').length);
  check(size > 1000 && size < 400000, 'Spielstand gespeichert (' + Math.round(size / 1024) + ' KB)');
  await page.reload();
  await page.waitForSelector('#playBtn', { state: 'visible' });
  check(/gespeicherte Runde/.test(await page.textContent('#lastLine')), 'Hauptmenü weist auf die gespeicherte Runde hin');
  await openPlay(page);
  await page.waitForSelector('#continueBtn', { state: 'visible' });
  const info = await page.textContent('#continueInfo');
  check(/Welle 1 läuft · Normal · gespeichert (gerade eben|vor 1 Min\.)/.test(info), 'Menü zeigt „Weiterspielen“: ' + info);
  check((await page.textContent('#startBtn')) === 'Neues Spiel', 'Startknopf heißt jetzt „Neues Spiel“');
  await page.click('#continueBtn', { force: true });
  await page.waitForTimeout(500);
  check(await page.evaluate(() => state === 'pause'), 'Fortsetzen startet im Pausenmenü');
  check(await page.$eval('#joyHint', el => el.hidden), 'kein Starthinweis nach dem Fortsetzen');
  const after = await sum();
  for (const k of Object.keys(saved)) {
    const same = JSON.stringify(saved[k]) === JSON.stringify(after[k]);
    check(same, 'wiederhergestellt: ' + k + (same ? '' : ' (vorher ' + JSON.stringify(saved[k]).slice(0, 200) + ', nachher ' + JSON.stringify(after[k]).slice(0, 200) + ')'));
  }
  await page.click('#resumeBtn', { force: true });
  await page.keyboard.down('Space'); await page.waitForTimeout(2500); await page.keyboard.up('Space');
  check(await page.evaluate(() => state === 'play' && renderer.info.render.calls > 50), 'fortgesetzte Runde läuft weiter');
  await page.evaluate(() => endGame(false, 'Test.'));
  check(await page.evaluate(() => localStorage.getItem('kk-save') === null), 'Spielstand nach Rundenende gelöscht');
  await page.click('#toMenuBtn', { force: true });
  check(await page.$eval('#continueBtn', b => b.hidden), 'danach kein „Weiterspielen“ mehr');
  }

  if (part(6)) {   // Tonstudio
  console.log('Tonstudio');
  await page.goto(base + 'tonstudio.html');
  const before = await page.evaluate(() => window.__osc);
  await page.click('#snd-shot', { force: true });
  await page.waitForTimeout(200);
  check(await page.evaluate(() => document.querySelectorAll('.pad').length === SOUND_LIST.reduce((n, g) => n + g[1].length, 0) && SOUND_LIST.length >= 6), 'alle Töne im Tonstudio, auch Weihnachten');
  check(await page.evaluate(b => window.__osc > b, before), 'Tonstudio spielt Töne ab');
  check(await page.evaluate(() => document.querySelectorAll('.track').length === Object.keys(MUSIC.tracks).length && !!MUSIC.tracks.ruhe_x), 'alle Musikstücke im Tonstudio, auch Weihnachten');
  await page.click('#play-ruhe', { force: true });
  await page.waitForTimeout(2500);
  check(await page.evaluate(() => music && music.playing === 'ruhe'), 'Musik: Bauruhe spielt');
  check(await page.$eval('#play-ruhe', b => b.closest('.track').querySelector('.pos').textContent.startsWith('Teil')), 'Musik: Taktanzeige läuft');
  await page.click('#toAttack', { force: true });
  await page.waitForTimeout(6000);
  check(await page.evaluate(() => music.playing === 'angriff'), 'Musik: Wechsel Bauruhe → Angriff am Taktanfang');
  await page.click('#play-angriff', { force: true });
  await page.waitForTimeout(300);
  check(await page.evaluate(() => music.playing === null), 'Musik: Stopp funktioniert');
  }

  if (part(6)) {   // music test page for the iPhone (Teil 4): one piece as a sound file in an <audio> element
  console.log('Musiktest');
  await page.goto(base + 'musiktest.html');
  check(await page.evaluate(() => /Media Session: ja/.test(document.querySelector('#facts').textContent) && document.querySelectorAll('[aria-pressed]').length === 3),
    'Musiktest-Seite lädt: drei Stücke, Angaben zum Gerät');
  { const r = await page.evaluate(async () => { const c = await MUSIKTEST.render('ruhe', 2); const b = await (await fetch(c.url)).arrayBuffer(), h = new DataView(b);
      await MUSIKTEST.play(c); await new Promise(f => setTimeout(f, 600));
      let peak = 0; for (let i = 44; i < b.byteLength; i += 2) peak = Math.max(peak, Math.abs(h.getInt16(i, true)));
      return { riff: String.fromCharCode(...new Uint8Array(b, 0, 4)), rate: h.getUint32(24, true), size: b.byteLength, peak, playing: !MUSIKTEST.audio.paused, loop: MUSIKTEST.audio.loop,
        title: navigator.mediaSession.metadata && navigator.mediaSession.metadata.title, state: navigator.mediaSession.playbackState }; });
    check(r.riff === 'RIFF' && r.rate === 22050 && r.size > 150000 && r.peak > 1000 && r.playing && r.loop && r.title === 'Kistenkrawall – Bauruhe' && r.state === 'playing',
      'Musiktest: Stück als Tondatei gerechnet, spielt in Schleife, Titel für Sperrbildschirm und Dynamic Island (' + JSON.stringify(r) + ')'); }
  { const r = await page.evaluate(async () => { MUSIKTEST.cache.angriff = await MUSIKTEST.render('angriff', 2); await MUSIKTEST.switchTo('angriff', 'ohne Tippen');
      return { want: MUSIKTEST.want, playing: !MUSIKTEST.audio.paused, src: MUSIKTEST.audio.src === MUSIKTEST.cache.angriff.url, title: navigator.mediaSession.metadata.title,
        log: MUSIKTEST.events.some(e => /Wechsel zu Angriffswelle \(ohne Tippen\): geklappt/.test(e)), pressed: document.querySelector('#tAngriff').getAttribute('aria-pressed') }; });
    check(r.want === 'angriff' && r.playing && r.src && r.title === 'Kistenkrawall – Angriffswelle' && r.log && r.pressed === 'true',
      'Musiktest: Wechsel ohne Tippen auf ein vorbereitetes Stück, Titel wechselt mit, Ablauf wird mitgeschrieben (' + JSON.stringify(r) + ')'); }
  { const r = await page.evaluate(async () => { MUSIKTEST.audio.pause(); MUSIKTEST.cache.ruhe = await MUSIKTEST.render('ruhe', 2); document.querySelector('#tRuhe').click();
      await MUSIKTEST.handStart();
      const a = { muted: MUSIKTEST.audio.muted, playing: !MUSIKTEST.audio.paused, live: MUSIKTEST.live.playing };
      MUSIKTEST.handOver(true); await new Promise(f => setTimeout(f, 400)); const h = { muted: MUSIKTEST.audio.muted, playing: !MUSIKTEST.audio.paused, vol: MUSIKTEST.live.volume };
      MUSIKTEST.handOver(false); await new Promise(f => setTimeout(f, 400)); const v = { muted: MUSIKTEST.audio.muted, vol: MUSIKTEST.live.volume };
      MUSIKTEST.live.stop(0); return { a, h, v }; });
    check(r.a.muted && r.a.playing && r.a.live === 'ruhe' && !r.h.muted && r.h.playing && r.h.vol < 0.05 && r.v.muted && r.v.vol > 0.5,
      'Musiktest Runde 3: im Vordergrund Spielmusik laut und Tondatei stumm, im Hintergrund umgekehrt (' + JSON.stringify(r) + ')'); }
  await page.evaluate(() => MUSIKTEST.audio.pause());
  await page.goto(base);
  await page.waitForSelector('#playBtn', { state: 'visible' });
  check(await page.evaluate(() => { const a = document.querySelector('.pane[data-s="ton"] a[href="musiktest.html"]'); return !!a; }), 'Einstellungen › Ton verlinkt den Musiktest');
  // background music (Teil 4): the game keeps its live music in front; a sound file plays muted alongside and takes
  // over when the app goes to the background
  check(await page.evaluate(() => !BGM.on && !BGM.el && document.querySelector('#bgmToggle').getAttribute('aria-checked') === 'false'),
    'Musik im Hintergrund ist ab Werk aus und rechnet nichts');
  await page.evaluate(() => document.querySelector('#bgmToggle').click());
  await page.mouse.click(5, 5);
  { const r = await page.evaluate(async () => {
      const w = BGM.wanted(); await BGM.prepare(w[0], 2); BGM.sync(); await new Promise(f => setTimeout(f, 400));
      const a = { want: w[0], on: BGM.on, unlocked: BGM.unlocked, muted: BGM.el.muted, playing: !BGM.el.paused, src: BGM.el.src === BGM.files[w[0]].url, title: navigator.mediaSession.metadata && navigator.mediaSession.metadata.title,
        level: Math.abs(BGM.files[w[0]].level - musicVol * mainVol) < 1e-9 };
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'));
      await new Promise(f => setTimeout(f, 400)); const h = { muted: BGM.el.muted, playing: !BGM.el.paused };
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange'));
      await new Promise(f => setTimeout(f, 400)); const v = { muted: BGM.el.muted, playing: !BGM.el.paused };
      const stale = (musicVol = musicVol * 2, !BGM.fresh(w[0])); musicVol = musicVol / 2;
      return { a, h, v, stale }; });
    check(r.a.on && r.a.unlocked && r.a.muted && r.a.playing && r.a.src && /^Kistenkrawall – /.test(r.a.title) && r.a.level && !r.h.muted && r.h.playing && r.v.muted && r.v.playing && r.stale,
      'Musik im Hintergrund: Tondatei läuft vorne stumm mit, im Hintergrund laut, Titel für den Sperrbildschirm, neu gerechnet bei anderer Lautstärke (' + JSON.stringify(r) + ')'); }
  // a map change reloads the page: the rendered pieces come back from the Cache Storage instead of being rendered again
  await page.reload(); await page.waitForSelector('#playBtn', { state: 'visible' });
  // like iOS: a touch counts as a tap only on touchend (or click), not on pointerdown; a refused start must not
  // block the next attempt (before #55 the switch had to be turned off and on again)
  { const r = await page.evaluate(async () => {
      const orig = HTMLMediaElement.prototype.play; let calls = 0;
      HTMLMediaElement.prototype.play = function () { calls++; return Promise.reject(new DOMException('no tap', 'NotAllowedError')); };
      const tick = () => new Promise(f => setTimeout(f, 100));
      window.dispatchEvent(new Event('pointerdown')); await tick(); const afterDown = { calls, unlocked: BGM.unlocked };
      window.dispatchEvent(new Event('touchend')); await tick(); const afterRefused = { calls, unlocked: BGM.unlocked };
      HTMLMediaElement.prototype.play = function () { calls++; return orig.call(this); };
      window.dispatchEvent(new Event('touchend')); for (let i = 0; i < 30 && !BGM.unlocked; i++) await tick(); const afterTap = { calls, unlocked: BGM.unlocked };
      HTMLMediaElement.prototype.play = orig;
      return { afterDown, afterRefused, afterTap }; });
    check(r.afterDown.calls === 0 && !r.afterDown.unlocked && r.afterRefused.calls === 1 && !r.afterRefused.unlocked && r.afterTap.calls >= 2 && r.afterTap.unlocked,
      'Musik im Hintergrund: startet beim Tippen ohne Aus- und Einschalten, ein abgelehnter Versuch blockiert den nächsten nicht (' + JSON.stringify(r) + ')'); }
  await page.mouse.click(5, 5);
  { const r = await page.evaluate(async () => {
      for (let i = 0; i < 50 && !BGM.loaded; i++) await new Promise(f => setTimeout(f, 100));
      const w = BGM.wanted(); BGM.info();
      return { on: BGM.on, loaded: BGM.loaded, has: !!BGM.files[w[0]], fresh: BGM.fresh(w[0]), info: document.querySelector('#bgmInfo').textContent, keys: await caches.keys() }; });
    check(r.on && r.loaded && r.has && r.fresh && /^Bereit: /.test(r.info) && r.keys.includes('kk-bgm'),
      'Musik im Hintergrund: fertige Stücke bleiben nach dem Neuladen (Kartenwechsel) erhalten, Anzeige „Bereit“ (' + JSON.stringify(r) + ')'); }
  check(/key !== VERSION && key !== 'kk-bgm'/.test(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8')), 'Service Worker behält die vorbereiteten Stücke bei einem Update');
  await page.click('[data-s="ton"].tile', { force: true }).catch(() => {});
  await page.evaluate(() => document.querySelector('#bgmToggle').click());
  check(await page.evaluate(() => !BGM.on && BGM.el.paused && localStorage.getItem('kk-bgm') === '0' && document.querySelector('#bgmToggle').getAttribute('aria-checked') === 'false'),
    'Schalter „Musik im Hintergrund“ aus: Tondatei hält an, Einstellung wird gemerkt');
  await page.evaluate(() => { document.querySelector('#bgmToggle').click(); });
  }

  if (part(5)) {   // Weihnachtsedition
  console.log('Weihnachtsedition');
  await page.goto(base + '?weihnachten');
  await page.waitForSelector('#playBtn', { state: 'visible' });
  check(await page.evaluate(() => XMAS && document.documentElement.classList.contains('xmas')), 'mit ?weihnachten aktiv');
  check(await page.evaluate(() => [new Date(2026, 9, 31), new Date(2026, 10, 1), new Date(2026, 11, 31), new Date(2027, 0, 10), new Date(2027, 0, 11)].map(d => xmasSeason(d)).join() === 'false,true,true,true,false'),
    'Saison: 1. November bis 10. Januar');
  check(await page.isVisible('.xribbon') && await page.$eval('#xmasRow', e => !e.hidden), 'Banderole „Weihnachtsedition“ und Schalter in den Einstellungen');
  await startRound(page);
  await page.waitForTimeout(1200);
  check(await page.evaluate(() => { const b = units.filter(u => u.kind === 'bot'); return b.length > 0 && b.every(u => ['santa', 'elf', 'snowman'].includes(u.bot.costume)) && new Set(b.map(u => u.bot.costume)).size >= 2; }), 'Blechlinge als Weihnachtsmänner, Elfen und Schneemänner');
  check(await page.evaluate(() => crates.length > 0 && crates.every(c => c.bow)), 'Kisten mit Geschenkschleife');
  check(await page.evaluate(() => { const v = []; for (let x = -40; x <= 40; x += 4) for (let z = -40; z <= 40; z += 4) v.push(snowCover(x, z)); return SNOW.deep > 8 && v.some(a => a < 0.2) && v.some(a => a > 0.8); }),
    'Schnee liegt ungleich: dünne Stellen und tiefe Schneefelder mit Verwehungen');
  check(await page.evaluate(() => {
    // by day snow keeps some tone instead of burning out, at night its light and colour stay as they were; tufts and baubles are few; hollows inland hold snow, not sand
    const f = DN.fixed, p = DN.phase, at = q => { DN.fixed = q; DN.phase = q; for (let i = 0; i < 4; i++) updateMood(0.05); return [SNOW.day.value, SNOW.domes.material.color.r]; };
    const n = at(0), d = at(0.5); DN.fixed = f; DN.phase = p; updateMood(0.05);
    const grass = scene.children.find(o => o.name === 'kkGrass'), balls = scene.children.find(o => o.name === 'kkFlowers');
    const g = scene.children.find(o => o.material && o.material.map === TX.ground && o.geometry.attributes.color && o.geometry.attributes.position.count > 9000), P = g.geometry.attributes.position, C = g.geometry.attributes.color;
    let sandy = 0, low = 0; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); if (P.getY(i) > -0.8 || Math.abs(z) < 11 || Math.max(Math.abs(x), Math.abs(z)) > 44) continue; low++; if (C.getX(i) - C.getZ(i) > 0.06) sandy++; }
    const ok = d[0] === 1 && n[0] < 0.05 && n[1] > d[1] + 0.1 && grass.count > 300 && grass.count < 4500 && balls.count <= 45 && low > 20 && sandy === 0;
    if (!ok) console.log('Schnee am Tag: ' + JSON.stringify({ n, d, grass: grass.count, balls: balls.count, low, sandy }));
    return ok;
  }), 'Schnee am Tag nicht überstrahlt und nachts wie bisher, wenige Grasbüschel und Kugeln, kein Sand in Senken');
  check(await page.evaluate(() => {
    // a speech bubble above a robot at the upper edge of the picture is pushed below the bar, one at the side stays inside the screen
    const t = makeTag(), bar = document.querySelector('#top').getBoundingClientRect().bottom, mm = document.querySelector('#mm').getBoundingClientRect(), r = [];
    t.say.textContent = 'Nicht schütteln, da ist Glas drin!'; t.say.hidden = false;
    for (const [x, y] of [[innerWidth / 2, 20], [6, innerHeight / 2], [innerWidth - 6, innerHeight / 2], [innerWidth - 60, mm.top + 40], [innerWidth / 2, innerHeight * 0.6]]) {
      t.el.style.transform = `translate(${x}px,${y}px)`; placeSay(t, x, y, innerWidth); const b = t.say.getBoundingClientRect(); r.push(b.top >= bar && b.left >= 0 && b.right <= innerWidth + 1 && (b.right <= mm.left || b.top >= mm.bottom || b.bottom <= mm.top)); }
    const plain = !t.say.classList.contains('off'); t.el.remove(); if (!r.every(Boolean) || !plain) console.log('Sprechblase: ' + JSON.stringify({ r, plain }));
    return r.every(Boolean) && plain;
  }), 'Sprechblasen bleiben unter der Leiste oben und ganz im Bild');
  { const size = page.viewportSize(), hits = [];   // the pills in the middle never lie on the team bars, the map or the camera button (iPhone sizes, small phone, tablet)
    for (const [width, height] of [[932, 430], [844, 390], [667, 375], [1180, 820]]) { await page.setViewportSize({ width, height });
      hits.push(...await page.evaluate(() => { const pills = [...document.querySelectorAll('#status .pill')], was = pills.map(p => [p.hidden, p.textContent]), R = e => e.getBoundingClientRect(), out = [], put = ['Bauruhe · Welle 10 in 5:59', 'Pfefferkuchen · Schrotflinte · 99', 'Trägt Kiste', 'Update bereit'];
        pills.forEach((p, i) => { p.hidden = false; p.textContent = put[i]; });
        for (const p of pills) for (const q of ['#card0', '#card1', '#mm', '#toggles', '#pauseBtn']) { const a = R(p), b = R(document.querySelector(q)); if (a.width && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) out.push(innerWidth + ': ' + p.id + ' auf ' + q); }
        pills.forEach((p, i) => { p.hidden = was[i][0]; p.textContent = was[i][1]; }); return out; })); }
    await page.setViewportSize(size);
    check(hits.length === 0, 'Schilder in der Mitte (Bauruhe, Waffe, Kiste) verdecken keine Leiste, Karte oder Kamera-Taste (' + (hits.join(', ') || 'frei') + ')'); }
  await page.evaluate(() => { const t = spawnUnit(0, player.x + 3, player.z, 'fahrzeug', 'tank'); pause(true); });
  await page.click('#attackNowBtn', { force: true });
  await page.waitForTimeout(400);
  check(await page.evaluate(() => { const t = units.find(u => u.kind === 'tank' && u.team === 0); const n = shots.length; t.cd = 0; fire(t, t.h, 1); const s = shots.slice(n); player.cd = 0; fire(player, player.h, 1); const all = shots.slice(n); return s.length > 0 && all.length >= 2 && all.every(x => x.m.userData.xmas) && s[0].m.userData.spin; }),
    'Schlitten verschießt Geschenke, Knipser Christbaumkugeln');
  check(await page.evaluate(() => !!(window.xmasSleigh && xmasSleigh.deer.length === 6)), 'Weihnachtsmann-Schlitten mit Rentieren bereit');
  check(await page.evaluate(() => /_x$/.test(music.playing || '') && wantedMusic() === 'angriff_x'), 'Weihnachtsmusik läuft: ' + await page.evaluate(() => music.playing));
  check(await page.evaluate(() => NAMES.includes('Zimtstern') && LINES.kill.includes('Ab in den Kamin!')), 'weihnachtliche Namen und Sprüche');
  await page.waitForTimeout(2000);
  check(await page.evaluate(() => state === 'play' && renderer.info.render.calls > 50 && !GROUND.on && !GROUND.plants.length), 'Weihnachtsrunde läuft, der Schnee behält seinen eigenen Boden');
  await page.goto(base + '?normal');
  await page.waitForSelector('#playBtn', { state: 'visible' });
  check(await page.evaluate(() => !XMAS && !document.documentElement.classList.contains('xmas') && units.every(u => !u.bot.costume)) && !(await page.isVisible('.xribbon')), 'mit ?normal die normale Version');
  }

  if (part(8)) {   // Gebirge
  console.log('Gebirge');
  await page.goto(base + '?normal');
  await page.waitForSelector('#playBtn', { state: 'visible' });
  check(await page.evaluate(() => MAP === 'insel' && document.querySelector('#mapSeg [data-m="insel"]').getAttribute('aria-pressed') === 'true'), 'Standardkarte ist die Insel');
  await openPlay(page);
  // the whole way: choose, „Los geht's“, loading screen, the round starts on its own
  await page.click('#mapSeg [data-m="gebirge"]', { force: true });
  check(await page.evaluate(() => MAP === 'insel' && mapPick === 'gebirge' && document.querySelector('#lastLine').textContent.includes('Gebirge')), 'Kartenwahl: „Zuletzt“ zeigt die angetippte Karte');
  { const seen = page.evaluate(() => { const r = []; const f = kkLoading; window.kkLoading = t => { f(t); r.push(t); }; document.querySelector('#startBtn').click();
      return document.documentElement.classList.contains('loading') && getComputedStyle(document.querySelector('#loading')).display === 'flex' && /Gebirge/.test(document.querySelector('#loadText').textContent); });
    await Promise.all([page.waitForNavigation(), seen]);
    check(await seen, '„Los geht\'s“ auf einer anderen Karte zeigt den Ladebildschirm mit dem Kartennamen'); }
  await page.waitForFunction(() => typeof WARM !== 'undefined' && WARM.done && state === 'play', null, { timeout: 60000 }).catch(() => {});
  check(await page.evaluate(() => MAP === 'gebirge' && state === 'play' && !document.documentElement.classList.contains('loading') && !sessionStorage.getItem('kk-go')), 'nach dem Laden startet die Runde von selbst, der Ladebildschirm ist weg');
  // the first moments of a round (Daniela's hint of 28 Dec 2026): nothing is left to prepare, no picture is left out
  await page.waitForFunction(() => gameT > 1.2, null, { timeout: 60000 }).catch(() => {});
  check(await page.evaluate(() => {
    const late = renderer.info.programs.filter(p => !WARM.programs.has(p.id)).map(p => p.name), r = [late.length === 0 || late.join(), GFX.hz > 0, SNOW.stamps > 0 || 'keine Spur'];
    const hz = GFX.hz; GFX.hz = 0; GFX.probe(); r.push(fpsSkip(performance.now() + 1e4) === false); GFX.hz = hz;   // no measuring of the screen in a round
    return r.every(v => v === true) || JSON.stringify(r);
  }).then(r => r === true || (console.log('  ' + r), false)), 'Rundenstart: alle Grafikprogramme sind schon da, der Bildschirm ist schon gemessen, kein Bild wird ausgelassen');
  // multiplayer: the host plays on the chosen map, so it is built before the multiplayer screen opens
  await page.goto(base + '?normal'); await openPlay(page);
  await page.click('#mapSeg [data-m="insel"]', { force: true });
  await Promise.all([page.waitForNavigation(), page.evaluate(() => document.querySelector('#netBtn').click())]);
  await page.waitForSelector('#panelNet', { state: 'visible' });
  check(await page.evaluate(() => MAP === 'insel' && state === 'menu'), 'Mehrspieler öffnet mit der gewählten Karte');
  await page.evaluate(() => localStorage.setItem('kk-map', 'gebirge'));
  await page.goto(base + '?normal'); await openPlay(page);
  check(await page.evaluate(() => MAP === 'gebirge' && localStorage.getItem('kk-map') === 'gebirge' && document.querySelector('#mapSeg [data-m="gebirge"]').getAttribute('aria-pressed') === 'true'), 'Kartenwahl: Gebirge gewählt und gemerkt');
  check(await page.evaluate(() => hgtRaw(0, 0) < -8 && Math.abs(hgt(-18, 5) - 0.38) < 0.05 && Math.abs(hgt(18, 4.5) - 0.4) < 0.1 && hgtRaw(21.5, 4.5) > 4 && hgt(0, 44) < 1.5),
    'Gebirge: tiefe Schlucht, Brücke und Pass auf Laufhöhe, Felswände am Pass, Basis im Tal');
  check(await page.evaluate(() => {
    const out = [];
    for (const kind of [undefined, 'tank']) for (const bx of BRIDGES) for (const team of [0, 1]) {
      const s = team ? -1 : 1, u = spawnUnit(team, bx * 0.6, s * 36, 'kaempfer', kind); let i = 0, via = false;
      for (; i < 6000; i++) { if (moveToward(u, bx * 0.6, -s * 36, 0.05, ALLY, 1.5)) break; if (Math.abs(u.z) < 1 && Math.abs(u.x - bx) < crossW(bx)) via = true; }
      out.push(i < 6000 && via);
      u.alive = false; scene.remove(u.bot.g); scene.remove(u.bot.blob); u.tag.el.remove(); units.splice(units.indexOf(u), 1);
    }
    return out.every(Boolean);
  }), 'Wegfindung: Blechling und Panzer beider Teams kommen über Brücke und Pass');
  await startRound(page);
  await page.waitForTimeout(1500);
  check(await page.evaluate(() => state === 'play' && renderer.info.render.calls > 50 && !!window.mountainDrift), 'Runde auf dem Gebirge läuft, mit Schneetreiben');
  await animalChecks(page, 'Gebirge', ['hase']);
  { const s0 = await page.evaluate(() => SNOW.stamps); await page.waitForTimeout(2500);
    check(await page.evaluate(s0 => SNOW.stamps > s0, s0), 'Schnee: Blechlinge hinterlassen im laufenden Spiel Fußspuren (ohne Nachhilfe im Test)'); }
  check(await page.evaluate(() => {
    const rt = SNOW.target(), R = rt.width, px = new Uint8Array(4), x0 = player.x, z0 = player.z;
    for (let i = 0; i < 40; i++) { moveUnit(player, 1, 0, 0.05, 1); updateMood(0.05); }
    let mx = 0; for (let k = 0; k < 50; k++) { const x = x0 + k * 0.3, i = Math.floor((x / 112 + 0.5) * R), j = Math.floor((z0 / 112 + 0.5) * R); renderer.readRenderTargetPixels(rt, i, j, 1, 1, px); mx = Math.max(mx, px[0]); }
    player.x = x0; player.z = z0;
    const d = SNOW.drifts[0], u = spawnUnit(0, d.x, d.z, 'kaempfer'); const a = u.x; moveUnit(u, 1, 0, 0.1, 1); const slow = u.x - a; u.x = 30; u.z = 30; const b = u.x; moveUnit(u, 1, 0, 0.1, 1); const fast = u.x - b;
    u.alive = false; scene.remove(u.bot.g); scene.remove(u.bot.blob); u.tag.el.remove(); units.splice(units.indexOf(u), 1);
    return SNOW.on && mx > 60 && SNOW.domes.count > 50 && SNOW.drifts.length > 20 && Math.abs(slow / fast - SNOW.slow) < 0.01 && crates.every(c => c.snowCap);
  }), 'Schnee: Fußspuren in der Spurenkarte, Verwehungen bremsen leicht, Schneehauben auf Kisten');
  check(await page.evaluate(() => mountainCut.on.value === 1 && mountainCut.p.value.distanceTo(new THREE.Vector3(player.x, mountainCut.p.value.y, player.z)) < 0.5), 'Gebirge: Durchblick-Loch folgt der Figur');
  await page.evaluate(() => pause(true));
  await page.goto(base + '?normal&karte=insel');
  await openPlay(page);
  await page.waitForSelector('#continueBtn', { state: 'visible' });
  check((await page.textContent('#continueInfo')).startsWith('Gebirge · '), 'Spielstand merkt die Karte: ' + await page.textContent('#continueInfo'));
  await Promise.all([page.waitForNavigation(), page.click('#continueBtn', { force: true })]);
  await page.waitForFunction(() => typeof state !== 'undefined' && state === 'pause', null, { timeout: 60000 }).catch(() => {});
  check(await page.evaluate(() => MAP === 'gebirge' && state === 'pause'), 'Weiterspielen lädt das Gebirge und setzt fort');
  await page.goto(base + '?weihnachten&karte=gebirge');
  await page.waitForSelector('#playBtn', { state: 'visible' });
  await startRound(page);
  await page.waitForTimeout(1200);
  check(await page.evaluate(() => XMAS && MOUNTAIN && units.filter(u => u.kind === 'bot').every(u => u.bot.costume) && crates.every(c => c.bow) && !!window.xmasSleigh), 'Weihnachtsedition auf dem Gebirge');
  await page.evaluate(() => { endGame(true, 'Test.'); localStorage.setItem('kk-map', 'insel'); });
  }

  if (part(2)) {   // Grafik
  console.log('Grafik');
  await page.goto(base + '?normal&karte=insel');
  await page.waitForSelector('#playBtn', { state: 'visible' });
  check(await page.evaluate(() => GFX.mode === 'schoen' && document.querySelector('#gfxSeg [data-g=schoen]').getAttribute('aria-pressed') === 'true' && typeof gfxRender === 'function'), 'Grafik: Standard ist „Schön“');
  await startRound(page);
  await page.waitForTimeout(1500);
  const lit = () => page.evaluate(() => {
    gfxRender(); const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(4); let sum = 0;
    for (const [fx, fy] of [[0.5, 0.5], [0.25, 0.3], [0.75, 0.3], [0.5, 0.8]]) { gl.readPixels(Math.floor(w * fx), Math.floor(h * fy), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); sum += px[0] + px[1] + px[2]; }
    return sum;
  });
  check(await page.evaluate(() => GFX.ok && !!GFX.water && !!GFX.contact && GFX.contact.visible && sun.shadow.mapSize.x === 2048) && await lit() > 200, 'Grafik „Schön“: Bildeffekte zeichnen ein Bild, Uferschaum und Schattenflecken sind da');
  check(await page.evaluate(() => {
    DN.fixed = 0.5; for (let i = 0; i < 40; i++) updateMood(0.05); updateCamera(0.05); gfxRender();
    const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let hot = 0; for (let i = 0; i < w * h; i++) if (Math.max(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) >= 250) hot++;
    DN.fixed = null; return hot / (w * h) < 0.02;
  }), 'Grafik „Hoch“ überstrahlt nicht: unter 2 % ganz helle Bildpunkte am Mittag');
  check(await page.evaluate(() => {
    // depth in the distance: far away colours fade into the haze (aerial perspective inside the fog step, no extra pass)
    const prog = renderer.info.programs.map(p => p.name).length > 0;
    return GFX.aerialOn && GFX.aerial > 0.3 && /kkAir/.test(THREE.ShaderChunk.fog_fragment) && prog;
  }), 'Tiefe in der Ferne: Luftperspektive im Nebel, ohne zusätzlichen Bilddurchgang');
  check(await page.evaluate(() => {
    // grass gives way: a pusher next to the camera bends the blades (the picture changes); on „Niedrig“ no pushers
    const keep = updateMood, cam = updateCamera, cx = -20, cz = 30; updateMood = () => {}; updateCamera = () => { camera.position.set(cx, 14, cz + 0.1); camera.lookAt(cx, 0, cz); }; updateCamera();
    const shot = () => { gfxRender(); const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    const n0 = GFX.bend.n.value; GFX.bend.n.value = 0; const a = shot(); GFX.bend.u.value[0].set(cx, cz, 8, 1); GFX.bend.n.value = 1; const b = shot();
    let diff = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) > 40) diff++;
    GFX.bend.n.value = n0; updateMood = keep; updateCamera = cam;
    const m = GFX.mode; GFX.mode = 'schnell'; updateMood(0.05); const low = GFX.bend.n.value === 0; GFX.mode = m; updateMood(0.05);
    return diff > 300 && low;
  }), 'Gras biegt sich, wo Blechlinge laufen, auf „Niedrig“ aus');
  check(await page.evaluate(() => {
    // shinier metal: arms, feet and plates mirror more, the head too, the paint gets a clear coat; the lower half of the reflection is the map's ground
    const u = units.find(o => o.bot && o.bot.paint && o.kind !== 'turm');
    return M.metal.reflectivity >= 0.45 && M.metal.shininess >= 130 && !!u && u.bot.head.reflectivity > 0.25 && (u.bot.paint.userData.kkTags || []).includes('coat')
      && !!LOOK.envGround && LOOK.envScene.children.length >= 2;
  }), 'Blechlinge: glänzenderes Metall, Klarlack, Spiegelung mit dem Boden der Karte');
  check(await page.evaluate(() => {
    const u = spawnUnit(0, 0, 30, 'kaempfer'); let n = 0; u.bot.g.traverse(o => { if (o.isMesh && o.visible) n++; });
    u.alive = false; scene.remove(u.bot.g); scene.remove(u.bot.blob); u.tag.el.remove(); units.splice(units.indexOf(u), 1);
    return n <= 3 && renderer.shadowMap.autoUpdate === false || n;
  }) === true, 'Blechlinge: ein Netz für Körper, Arme, Beine und Schlüssel, stehende und bewegte Schatten sind getrennt');
  check(await page.evaluate(() => {   // the joints still move the right corners: where the shader puts them, worked out by hand
    const u = spawnUnit(0, 0, 30, 'kaempfer'), b = u.bot, m = b.mesh, a = m.geometry.attributes, r = [], v = new THREE.Vector3(), P = b.paint.userData.kkU.parts.value;
    const joints = [b.g, ...b.legs, ...b.arms, b.antP, b.key], rest = i => v.fromBufferAttribute(a.position, i).applyMatrix4(P[a.aPart.getX(i)]).clone();
    b.g.updateMatrixWorld(true); const used = new Set(a.aPart.array); r.push([0, 1, 2, 3, 4, 6].every(j => used.has(j)));
    const all = [...a.aPart.array.keys()], before = all.map(rest), far = [0, 0, 0, 0, 0, 0, 0];   // how far the corner that moves most has moved, per joint
    b.legs[0].rotation.x = 0.5; b.arms[1].rotation.x = -2.7; b.key.rotation.z = 1; b.g.updateMatrixWorld(true);
    for (const i of all) { const j = a.aPart.getX(i); far[j] = Math.max(far[j], rest(i).distanceTo(before[i])); }
    r.push([1, 4, 6].every(j => far[j] > 0.05) && [0, 2, 3, 5].every(j => far[j] < 1e-6) || far);
    r.push([1, 2, 3, 4, 5, 6].every(j => P[j] === joints[j].matrix) && P[0].equals(new THREE.Matrix4()));
    r.push(m.customDepthMaterial.userData.parts.value === P && m.castShadow);   // the shadow moves along
    let out = 0; for (let i = 0; i < a.position.count; i++) if (rest(i).distanceTo(m.geometry.boundingSphere.center) > m.geometry.boundingSphere.radius) out++; r.push(out === 0 || out);
    const v2 = spawnUnit(0, 3, 30, 'kaempfer'); r.push(v2.bot.paint !== b.paint && v2.bot.mesh.customDepthMaterial !== m.customDepthMaterial);
    for (const w of [u, v2]) { w.alive = false; scene.remove(w.bot.g); scene.remove(w.bot.blob); w.tag.el.remove(); units.splice(units.indexOf(w), 1); }
    return r.every(q => q === true) || JSON.stringify(r);
  }) === true, 'Blechlinge: Arme, Beine und Schlüssel bewegen sich im gemeinsamen Netz, der Schatten auch');
  check(await page.evaluate(() => {
    // a figure's shadow sits right in every single picture: move it, draw once, look into the shadow map at the old and the new place
    const u = units.find(q => q !== player && q.team === 0 && q.bot.g.visible && !isVeh(q)) || player, g = u.bot.g, p0 = g.position.clone();
    // the map is depth only and cannot be read directly: draw the one spot into a small picture and read that
    const spot = new THREE.WebGLRenderTarget(1, 1), look = new THREE.Scene(), eye = new THREE.Camera(), mt = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, p: { value: new THREE.Vector2() } }, depthTest: false, vertexShader: 'void main(){gl_Position=vec4(position.xy*2.0,0.0,1.0);}',
      fragmentShader: '#include <packing>\nuniform highp sampler2D t;uniform vec2 p;void main(){gl_FragColor=packDepthToRGBA(min(texture2D(t,p).r,0.99999));}' }), sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mt); sheet.frustumCulled = false; look.add(sheet);
    const depth = (x, y, z) => { const v = new THREE.Vector4(x, y, z, 1).applyMatrix4(sun.shadow.matrix), q = new Uint8Array(4), keep = renderer.getRenderTarget(); mt.uniforms.t.value = sun.shadow.map.texture; mt.uniforms.p.value.set(v.x, v.y); renderer.setRenderTarget(spot); renderer.render(look, eye); renderer.readRenderTargetPixels(spot, 0, 0, 1, 1, q); renderer.setRenderTarget(keep); return q[0] / 255 / 16777216 + q[1] / 255 / 65536 + q[2] / 255 / 256 + q[3] / 255 - v.z; };   // above 0: open to the sun, below: something casts a shadow here
    let good = 0, tried = 0; const full = SHADOW.full;
    for (let i = 0; i < 24; i++) {
      const x = player.x + Math.cos(i * 2.4) * 3, z = player.z + 4 + Math.sin(i * 2.4) * 2, y = hgt(x, z) + 0.9;
      g.position.set(0, -60, 0); g.updateMatrixWorld(true); gfxRender(); const off = depth(x, y, z);
      g.position.set(x, hgt(x, z), z); g.updateMatrixWorld(true); gfxRender(); const on = depth(x, y, z);
      if (off < 0.01) continue;   // somebody else already stands in the light there
      tried++; if (on < 0) good++;
    }
    g.position.copy(p0); spot.dispose(); mt.dispose(); sheet.geometry.dispose();
    // nothing copies the whole map any more, and it has no colour
    const gl = renderer.getContext(), copy = gl.blitFramebuffer; let copies = 0; gl.blitFramebuffer = function (a, b, w) { if (w === sun.shadow.mapSize.x) copies++; return copy.apply(this, arguments); }; gfxRender(); delete gl.blitFramebuffer;
    if (copies || !SHADOW.bare || !sun.shadow.map.texture.isDepthTexture) return 'Kopien ' + copies + ', nur Tiefe ' + SHADOW.bare;
    const all = SHADOW.on && tried >= 12 && good === tried && SHADOW.full === full;
    return all || 'getroffen ' + good + ' von ' + tried + ', ganz neu ' + (SHADOW.full - full);
  }).then(r => r === true || (console.log('  ' + r), false)), 'Schatten: die Schatten der Figuren sitzen in jedem Bild an der richtigen Stelle, Stehendes wird nicht jedes Mal neu gezeichnet');
  check(await page.evaluate(() => {
    // everything was prepared behind the loading screen: explosion, vehicles, dusk and night need no new shader
    const n = new Set(renderer.info.programs.map(p => p.id)), fx = DN.fixed, all = [];
    boom(player.x + 4, player.z - 4, 3); for (const k of ['tank', 'turm']) all.push(spawnUnit(1, player.x + 3, player.z - 7, 'fahrzeug', k));
    for (const f of [0.42, 0.77, 0]) { DN.fixed = f; updateMood(0.05); gfxRender(); }
    DN.fixed = fx; updateMood(0.05);
    for (const u of all) { u.alive = false; scene.remove(u.bot.g); scene.remove(u.bot.blob); u.tag.el.remove(); units.splice(units.indexOf(u), 1); }
    const late = renderer.info.programs.filter(p => !n.has(p.id)); if (late.length) console.log('späte Programme: ' + late.map(p => p.name).join());
    return WARM.done && WARM.keep.length > 0 && late.length === 0;
  }), 'Vorbereitet: Explosion, Fahrzeuge, Abend und Nacht laden im Spiel nichts mehr nach');
  check(await page.evaluate(() => {
    // new models: vehicles and robots carry one paint material each, wear shows in the shader, far away a coarser build with the same parts takes over
    const r = [], tri = g => { let n = 0; g.traverse(o => { if (o.isMesh && o.geometry.userData.kkHull) n += o.geometry.index.count / 3; }); return n; };
    for (const k of ['kaempfer', 'tank', 'buggy', 'moerser', 'turm']) {
      const u = spawnUnit(1, 0, 30, k), near = tri(u.bot.g); MODEL.detail(u.bot.g, true); const far = tri(u.bot.g); MODEL.detail(u.bot.g, false);
      const kinds = new Set(); u.bot.g.traverse(o => { if (o.isMesh && o.geometry.attributes.aSurf) { const a = o.geometry.attributes.aSurf; for (let i = 0; i < a.count; i++) kinds.add(Math.round(a.getX(i))); } });
      let nan = false; u.bot.g.traverse(o => { if (o.isMesh && o.geometry.attributes.position && Array.from(o.geometry.attributes.position.array).some(v => !isFinite(v))) nan = true; });
      r.push(near > 3000 && far < near * 0.75 && tri(u.bot.g) === near && kinds.size >= 5 && !nan);
      u.hp = u.maxHp * 0.3; const d = u.bot.paint.userData.kkU.dmg, d0 = d.value; if (k === 'kaempfer') { for (let i = 0; i < 40; i++) updateDamageLook(u, 0.1, 0); r.push(d0 < 0.05 && d.value > 0.6); }
      u.alive = false; scene.remove(u.bot.g); scene.remove(u.bot.blob); u.tag.el.remove(); units.splice(units.indexOf(u), 1);
    }
    return r.every(Boolean) && ['blau', 'gelb', 'gold'].every(c => MODEL.crate(c).userData.kkHull) || JSON.stringify(r);
  }) === true, 'Neue Modelle: Blechlinge und Fahrzeuge aus vielen Werkstoffen, Schäden im Lack, gröbere Fassung in der Ferne');
  check(await page.evaluate(() => { const n = parts.length; boom(0, 20, 3); return parts.length >= n + 8; }), 'Explosion mit Druckwelle, Funken, Feuerball, Rauch und Glut');
  check(await page.evaluate(() => {
    const W = GFX.water, d = WATER.dist;
    const shore = d.at(-18, 7.2), river = d.at(-30, 0), sea = d.at(0, 75);
    const n = parts.length; gfxSplash(-30, 0, true);
    return W && W.uniforms.uDeep && W.mat.userData.kkTags.includes('water') && shore < 1.5 && river > 1 && sea > 10 && parts.length >= n + 8 && WATER.q.value === 1;
  }), 'Wasser: Küstenabstand berechnet, Tiefenfarbe und Schaum im Shader, Spritzer mit Tropfen und Schaumring');
  check(await page.evaluate(() => {
    // a real reflection: with the camera low at the river, the picture under the surface is drawn and changes the water
    const keep = updateMood, cam = updateCamera; updateMood = () => {}; updateCamera = () => { camera.position.set(-10, 1.5, 9.8); camera.lookAt(8, -1.6, -1); }; updateCamera();
    const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const shot = () => { const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    gfxRender(); gfxRender(); const f = MIRROR.frames, a = MIRROR.on.value === 1 && MIRROR.seen ? shot() : null;
    const grass = scene.children.find(o => o.name === 'kkGrass'), ground = scene.children.find(o => o.material && o.material.map === TX.ground);
    const of = o => (o.userData.kkTiles || [o])[0].layers, only = grass && !of(grass).test(new THREE.Layers()) && of(grass).test(camera.layers) && of(ground).test(new THREE.Layers());
    const r = window.mirrorRender; window.mirrorRender = null; MIRROR.on.value = 0; gfxRender(); const b = shot(); window.mirrorRender = r;
    let diff = 0; if (a) for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) diff++;
    // no water in the picture: nothing extra is drawn; on „Niedrig“ never
    updateCamera = () => { camera.position.set(0, 6, 45); camera.lookAt(0, 30, 60); }; updateCamera(); const f1 = MIRROR.frames; gfxRender(); gfxRender(); const idle = MIRROR.frames === f1;
    updateCamera = () => { camera.position.set(-10, 1.5, 9.8); camera.lookAt(8, -1.6, -1); }; updateCamera();
    const m = GFX.mode; GFX.mode = 'schnell'; const f2 = MIRROR.frames; gfxRender(); gfxRender(); const low = MIRROR.frames === f2 && MIRROR.on.value === 0; GFX.mode = m;
    // between two mirror images the last one stays, but water that comes into view is drawn at once
    camera.position.set(-10, 1.5, 9.8); camera.lookAt(8, -1.6, -1); camera.updateMatrixWorld(); mirrorRender(true); const f3 = MIRROR.frames; camera.position.x += 0.35; camera.updateMatrixWorld(); mirrorRender(false); const kept = MIRROR.frames === f3 && MIRROR.eye.value.distanceTo(camera.position) < 1e-6;
    camera.position.set(-10, 1.5, 14); camera.lookAt(-8, -1.6, 0); camera.updateMatrixWorld(); const f4 = MIRROR.frames; mirrorRender(false); const now = MIRROR.frames === f4 + 1;   // after a jump of the camera at once
    updateMood = keep; updateCamera = cam;
    return f > 0 && !!a && diff > w * h * 0.01 && only && idle && low && kept && now || JSON.stringify({ f, diff, only, idle, low, kept, now });
  }) === true, 'Echte Spiegelung im Wasser: Bäume und Himmel spiegeln sich, nur wenn Wasser im Bild ist, auf „Niedrig“ aus');
  check(await page.evaluate(() => {
    // nature: trees with leaf cards, rocks, tufts; the sky paints its own clouds
    const leaves = scene.children.filter(o => o.isMesh && o.material && o.material.userData.kkLeaf), u = sky.material.uniforms;
    return NAT.trees > 100 && NAT.rocks >= 28 && leaves.length > 3 && leaves.every(o => o.customDepthMaterial && o.geometry.attributes.color) && u.cover.value > 0.3 && u.cloudLit.value > 0.5
      && TREES.every(t => t.g.userData.kkLeaves && t.g.userData.kkLeaves.length) && clouds.every(c => !c.children.length);
  }), 'Natur: Laubkronen und Tannen aus Blattkarten mit eigenem Schatten, Felsen, gemalter Wolkenhimmel');
  check(await page.evaluate(() => renderer.toneMapping === THREE.CustomToneMapping && !document.querySelector('#vignette').hidden && GFX.ao > 1000 && MODEL.crate('blau').userData.kkRound
    && LOOK.wind.value >= 1 && LOOK.rim.value > 0 && LOOK.rimC.value.r > LOOK.rimC.value.b && !!M.blob.map && LOOK.crateBlobs.count > 0 && !!M.metal.envMap && GFX.fade.a.value > 30 && typeof gfxSplash === 'function'), 'Schön: Belichtungskurve, dunklere Ecken, Schattierung in Senken, runde Kanten, Wind, Lichtsaum, Metallglanz, Gras blendet aus');
  check(await page.evaluate(() => { const n = parts.length; const u = units.find(v => v.alive && v.team === 0 && v.kind === 'bot'); const pt = peaceT; peaceT = 0; u.cd = 0; u.carry = null;
    const ok = fire(u, u.h); peaceT = pt; return ok && parts.length > n; }), 'Mündungsfeuer beim Schießen');
  check(await page.evaluate(() => { gfxRender(); return GFX.merged.roots > 200 && GFX.merged.meshes < 160 && renderer.info.render.calls < 700 && obstacles.length > 80; }), 'Bäume, Felsen und Brücken sind zusammengefasst: unter 700 Zeichenvorgänge pro Bild');
  await groundChecks(page, 'Insel', [[12, 1.2, 16], [10, -0.4, 12]], [[0, 44, 1], [-18, 0, 2]], 4);
  await animalChecks(page, 'Insel', ['krebs', 'frosch', 'fisch']);
  check(await page.evaluate(() => {   // gestures: look round, wave, move in time, shake off the rain, cheer; the head turns in the shader
    const hold = [peaceT, DN.wx.s, DN.wx.kind], keep = units.map(u => [u.x, u.z, u.h]);
    const u = units.find(v => v !== player && v.alive && v.team === 0 && v.kind === 'bot'), c = u.carry; u.carry = null; peaceT = 60; u.gs = null;
    camera.position.set(u.x, 4, u.z + 6); const look = u.bot.paint.userData.kkU.look.value, o = {};
    const run = (t, fn) => { for (let i = 0; i < t / 0.03; i++) { gameT += 0.03; u.moving = !!o.walk; u.lastFire = -9; u.bot.g.position.y = 0; u.bot.g.rotation.set(0, u.h, 0); u.bot.arms[0].rotation.x = 0; if (fn) fn(); gesture(u, 0.03); } };
    try {
      for (const v of units) if (v !== u) { v.x = u.x + 40; v.z = u.z; }
      let yaw = 0; for (let i = 0; i < 6 && yaw <= 0.2; i++) run(12, () => { yaw = Math.max(yaw, Math.abs(look.x)); }); o.look = yaw > 0.2;   // the glances are random, about four in 12 s, and some are small
      player.x = u.x + Math.sin(u.h) * 3; player.z = u.z + Math.cos(u.h) * 3; u.gs.waveCd = 0; run(0.8); o.wave = u.bot.arms[0].rotation.x < -2;
      player.x = u.x + 40; run(3); o.back = u.bot.arms[0].rotation.x > -0.2;
      o.walk = true; u.gs.waveCd = 0; player.x = u.x + Math.sin(u.h) * 3; player.z = u.z + Math.cos(u.h) * 3; GEST.cheer(0); let any = 0;   // walking: no gesture at all
      run(1); run(5, () => { any = Math.max(any, Math.abs(look.x), Math.abs(look.y), u.gs.arm, u.gs.up); }); o.walk = false; player.x = u.x + 40; u.gs.cheerIn = -1; run(1);
      u.gs.waveCd = 0; player.x = u.x + 2; run(1); const early = u.gs.arm; player.x = u.x + 40; run(4); o.still = any < 0.05 && early < 0.05;   // and not right after stopping either
      DN.wx.s = 1; DN.wx.kind = 'regen'; u.gs.shakeCd = 0; const n = GEST.n.shake; run(0.2); o.shake = GEST.n.shake === n + 1; DN.wx.s = 0;
      GEST.cheer(0); let up = 0, hop = 0; run(1.6, () => { up = Math.max(up, u.gs.up); hop = Math.max(hop, u.bot.g.position.y, u.gs.hop); }); o.cheer = up > 0.9 && hop > 0.1 && u.bot.arms[1].rotation.x < -2;
      u.carry = {}; run(0.1); u.carry = null; u.lastFire = gameT; run(0); o.stop = !(u.gs.cheerT > 0);   // whoever carries stops cheering
      const p = renderer.properties.get(u.bot.paint); o.shader = !p.currentProgram || /uLook/.test(renderer.getContext().getShaderSource(p.currentProgram.vertexShader));
    } finally { u.carry = c; [peaceT, DN.wx.s, DN.wx.kind] = hold; units.forEach((v, i) => { [v.x, v.z, v.h] = keep[i]; }); }
    delete o.walk; window.__gest = o; return Object.values(o).every(Boolean);
  }), 'Gesten: Blechlinge schauen sich um, winken, schütteln sich im Regen und jubeln; beim Tragen und Laufen lassen sie es ' + JSON.stringify(await page.evaluate(() => window.__gest)));
  check(await page.waitForFunction(() => {   // the beat for bobbing, read from the music clock
    if (!music || !music.playing) return false;
    const b = music.beat; return b !== null && Number.isFinite(b) && b < 64;
  }, null, { timeout: 15000 }).then(() => true, () => false), 'Gesten: Takt der Musik ist ablesbar');
  check(await page.evaluate(() => {   // fireflies only on a clear night
    const f = DN.fixed, s = DN.wx.s; DN.wx.s = 0; DN.fixed = 0; for (let i = 0; i < 60; i++) updateMood(0.1); const night = ANIMALS.glow.m.visible;
    DN.fixed = 0.5; for (let i = 0; i < 60; i++) updateMood(0.1); const day = ANIMALS.glow.m.visible; DN.fixed = f; DN.wx.s = s; return night && !day;
  }), 'Glühwürmchen leuchten nur nachts');
  await page.evaluate(() => { pause(true); toMenu(); });
  await clickHidden(page, '#fpsToggle');
  await page.waitForTimeout(1300);
  check(await page.evaluate(() => !document.querySelector('#fps').hidden && /FPS/.test(document.querySelector('#fps').textContent) && localStorage.getItem('kk-fps') === '1'), 'FPS-Anzeige lässt sich einschalten');
  check(await page.evaluate(async () => {   // the display wraps on narrow screens and never covers the settings
    const e = document.querySelector('#fps'), s = document.querySelector('#panelSettings'), m = document.querySelector('#menu'), was = [s.hidden, m.hidden], r = [];
    const wait = async v => { for (let i = 0; i < 60; i++) { if ((e.style.visibility === 'hidden') === v) return true; await new Promise(q => setTimeout(q, 250)); } return false; };
    r.push(e.style.maxWidth !== '' && getComputedStyle(e).whiteSpace === 'normal');
    m.hidden = false; s.hidden = false; r.push(await wait(true)); s.hidden = true; r.push(await wait(false)); [s.hidden, m.hidden] = was;
    return r.every(Boolean) || JSON.stringify(r);
  }) === true, 'FPS-Anzeige passt aufs Hochformat und verdeckt die Einstellungen nicht');
  await page.evaluate(() => localStorage.removeItem('kk-fps'));
  await clickHidden(page, '#gfxSeg [data-g=schnell]');
  check(await page.evaluate(() => GFX.mode === 'schnell' && localStorage.getItem('kk-gfx') === 'schnell' && document.querySelector('#gfxSeg [data-g=schnell]').getAttribute('aria-pressed') === 'true' && !GFX.contact.visible && sun.shadow.mapSize.x === 1024) && await lit() > 200,
    'Grafik „Niedrig“: umschaltbar, gemerkt, zeichnet ohne Bildeffekte');
  check(await page.evaluate(() => { updateMood(0.05); return document.querySelector('#vignette').hidden && LOOK.rim.value > 0 && LOOK.rim.value < 0.3; }), 'Niedrig: ohne dunkle Ecken, Randlicht schwächer');
  await page.evaluate(() => localStorage.removeItem('kk-gfx'));
  }

  if (part(3)) {   // Messen und Bildschärfe (at night, when every lamp burns)
  console.log('Messen und Bildschärfe');
  await page.goto(base + '?normal&karte=insel');
  await page.waitForSelector('#playBtn', { state: 'visible' });
  await startRound(page);
  check(await page.evaluate(() => GFX.hz > 0), 'Bildschirm: schon gemessen, wenn der Ladebildschirm verschwindet');
  await page.waitForTimeout(1200);
  await page.evaluate(() => { gameT = 290; for (let i = 0; i < 260; i++) updateMood(0.05); });
  check(await page.evaluate(() => {   // the three savers, and the groups in the settings
    const r = [], sw = k => document.querySelector('[data-gopt=' + k + ']').click(), d = GFX.dyn, top0 = d.top;
    r.push([...document.querySelectorAll('.pane[data-s=grafik] .sgrp h3')].map(h => h.textContent).join() === 'Bild,Licht und Schatten,Landschaft,Wasser,Messen' && !!document.querySelector('.pane[data-s=spiel] #xmasRow'));
    r.push(gfxOn('plain') && GFX.far.value === 1 && TX.ground.anisotropy <= 4); sw('plain'); r.push(GFX.far.value === 0 && localStorage.getItem('kk-g-plain') === '0'); sw('plain');
    // resolution: full by default; „Automatisch“ draws fewer pixels while it is slow, more again step by step, and it stays down while the phone keeps throttling
    const res = k => document.querySelector('[data-res=' + k + ']').click(); r.push(!gfxOn('dyn') && d.s === 1 && SHARP.rt === null); res('auto'); r.push(gfxOn('dyn') && d.s === d.hi() && SHARP.rt !== null && SHARP.how === '4-fach'); const cap0 = GFX.cap; GFX.cap = 60;
    d.top = 2; d.reset(); r.push(d.s === 0.8 && !d.step(55) && d.step(55) && d.s < 0.8 && d.s > 0.72 && d.step(38) && d.s < 0.7 && d.s >= d.min() && Math.abs(d.ratio() - 2 * d.s) < 0.01);
    for (let i = 0; i < 90 && d.s < 0.8; i++) d.step(60); r.push(d.s === 0.8); for (let i = 0; i < 40; i++) d.step(30 - i / 8); r.push(d.s === d.min());
    d.top = top0; res('voll'); r.push(d.s === 1 && SHARP.rt === null); GFX.cap = cap0;
    // mirror image: small things are out while it is drawn and back afterwards
    const n = () => { let c = 0; scene.traverse(o => { if (o.visible) c++; }); return c; }, a = n(); MIRROR.water = MIRROR.water || true;
    camera.position.set(-6, 2.2, 15); camera.lookAt(3, -0.6, 0); camera.updateMatrixWorld(); MIRROR.small = 0; mirrorRender(true); r.push(MIRROR.small > 20 && n() === a);
    for (const k of ['plain', 'lean']) localStorage.removeItem('kk-g-' + k);
    return r.every(Boolean) || JSON.stringify(r);
  }) === true, 'Einstellungen › Grafik in Gruppen; Ferne und Spiegelbild vereinfachen, Zahl der Bildpunkte geht in Stufen herunter und wieder hoch');
  check(await page.evaluate(async () => {   // performance test: compares the picture with and without one thing, and leaves everything as it was
    const r = [], keep = [BENCH.ROUNDS, BENCH.FRAMES, BENCH.last, state, BENCH.PACE], cam = camera.position.clone(), masks = [], lights = [], gl = renderer.getContext(); state = 'pause'; BENCH.ROUNDS = BENCH.FRAMES = 1; BENCH.PACE = 300;
    scene.traverse(o => { masks.push(o.layers.mask); if (o.isLight) lights.push(o.visible); }); const opt = JSON.stringify(GFX.opt), W = canvas.width, seen = []; renderer.setPixelRatio(0.5);
    GFX.dyn.top = 0.5; const fly = updateCamera; updateCamera = () => {};   // the menu's camera flight goes on meanwhile
    const x = await BENCH.run(p => seen.push(p)); updateCamera = fly; GFX.dyn.top = Math.min(devicePixelRatio, 2); renderer.setPixelRatio(GFX.dyn.top); state = keep[3];
    r.push(!!x && x.rows.length >= 12 && x.rows.every(q => q[1] > 0 && isFinite(q[1])) && x.ms > 0 && seen.length === x.rows.length + 3 && seen[seen.length - 1] === 1);
    const at = n => x.rows.find(q => q[0] === n)[1]; r.push(at('leeres Bild') < 0.8 && at('fast keine Bildpunkte') < 1 || x.rows.join());
    let i = 0, same = true; scene.traverse(o => { if (o.layers.mask !== masks[i++]) same = false; }); r.push(same && JSON.stringify(GFX.opt) === opt && canvas.width === W && camera.position.distanceTo(cam) < 1e-6 && !BENCH.on && !window.kkWait && SHARP.rt === null && gl.getError() === 0 || 'Rest');
    const t = PERF.text(); r.push(/Leistungstest: insel/.test(t) && /ohne Spiegelbild: \d+ %/.test(t) && x.water && x.pace.length === 3 && x.pace.every(q => q.length === 6 && q.slice(1).every(v => v >= 0 && isFinite(v))) && /ohne Ruhe dazwischen: [\d,]+ → [\d,]+ ms/.test(t) && /Wasser im Bild: ja/.test(t) || 'Bericht ' + x.water + x.pace + t); BENCH.PACE = keep[4]; [BENCH.ROUNDS, BENCH.FRAMES, BENCH.last] = keep; localStorage.removeItem('kk-bench');
    return r.every(v => v === true) || JSON.stringify(r);
  }) === true, 'Leistungstest: vergleicht das Bild mit und ohne eine Sache, steht im Messbericht und lässt alles, wie es war');
  check(await page.evaluate(() => {   // nothing pops: shapes slide into the simple one before the swap, shadows fade out towards the edge of their area
    const r = [], gl = renderer.getContext(), W = canvas.width, H = canvas.height, was = [camera.position.clone(), camera.quaternion.clone()], eye = HULL.eye.value.clone(), hid = [];
    const read = () => { const p = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
    const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s; };
    r.push(!HULL.lost || 'ohne Gegenstück: ' + HULL.lost);
    const all = [...MODEL.cache.values()].filter(g => g.userData.build && g.userData.kkHull && g.attributes.aLowP); r.push(all.length > 8);
    r.push(all.every(g => { const a = g.attributes.aLowP.array; for (const v of a) if (!isFinite(v)) return false; return true; }));
    const list = []; for (const [k, x] of [['kaempfer', -3], ['tank', 0], ['buggy', 4]]) { const u = k === 'kaempfer' ? spawnUnit(1, 0, 0, k) : spawnUnit(1, 0, 0, 'fahrzeug', k); u.bot.g.position.set(x, 90, 0); list.push(u); }
    for (const o of scene.children) if (o.visible && !o.isLight && !list.some(u => u.bot.g === o)) { let l = false; o.traverse(q => { if (q.isLight) l = true; }); if (!l) { o.visible = false; hid.push(o); } }
    camera.position.set(0, 92, 15); camera.lookAt(0, 91, 0); camera.updateMatrixWorld(); scene.updateMatrixWorld(true);
    const shot = (far, slid) => { for (const u of list) MODEL.detail(u.bot.g, far); HULL.eye.value.set(0, slid ? 9999 : 0, slid ? 17 : 1e6); renderer.render(scene, camera); return read(); };
    shot(true, true); const fine = shot(false, false), low = shot(true, true), slid = shot(false, true); r.push(diff(fine, low) > 5 * diff(slid, low) || [diff(fine, low), diff(slid, low)]);
    for (const u of list) { u.alive = false; scene.remove(u.bot.g); scene.remove(u.bot.blob); u.tag.el.remove(); units.splice(units.indexOf(u), 1); }
    // a roof over everything: under it the ground is dark, towards the edge of the shadow area it gets lighter bit by bit
    const g = new THREE.PlaneGeometry(1, 1), floor = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x888888, fog: false })), roof = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, colorWrite: false, depthWrite: false }));
    floor.scale.set(140, 140, 1); roof.scale.set(400, 400, 1); floor.position.y = 90; roof.position.y = 95; floor.receiveShadow = roof.castShadow = true; for (const m of [floor, roof]) { m.rotation.x = -Math.PI / 2; m.userData.kkMove = true; scene.add(m); }
    const sp = sun.position.clone(), tp = sun.target.position.clone(); sun.target.position.set(0, 90, 0); sun.position.copy(SUN_OFF).add(sun.target.position); camera.position.set(0, 190, 0.01); camera.lookAt(0, 90, 0); camera.updateMatrixWorld(); scene.updateMatrixWorld(true);
    SHADOW.reset && SHADOW.reset(); for (let i = 0; i < 3; i++) { renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera); } const px = read(), row = [], v = new THREE.Vector3();
    for (let x = 0; x <= 60; x++) { v.set(x, 90, 0).project(camera); const X = Math.round((v.x + 1) / 2 * W), Y = Math.round((v.y + 1) / 2 * H); if (X < W - 1) row.push(px[(Y * W + X) * 4 + 1]); }
    let step = 0; for (let i = 1; i < row.length; i++) step = Math.max(step, Math.abs(row[i] - row[i - 1])); const total = Math.max(...row) - Math.min(...row); r.push(total > 25 && step < total * 0.45 || row.join());
    scene.remove(floor, roof); floor.material.dispose(); roof.material.dispose(); g.dispose(); sun.position.copy(sp); sun.target.position.copy(tp); for (const o of hid) o.visible = true; HULL.eye.value.copy(eye);
    camera.position.copy(was[0]); camera.quaternion.copy(was[1]); camera.updateMatrixWorld(); SHADOW.reset && SHADOW.reset(); gfxRender(); r.push(gl.getError() === 0);
    return r.every(v => v === true) || JSON.stringify(r);
  }) === true, 'Nichts ploppt auf: Formen gleiten vor dem Wechsel ineinander, Schatten blenden zum Rand hin aus');
  check(await page.evaluate(() => {   // calm edges: several small pictures make one large one (sharp.js)
    const r = [], d = GFX.dyn, gl = renderer.getContext(), W = canvas.width, H = canvas.height, was = [camera.position.clone(), camera.quaternion.clone()], dyn0 = GFX.opt.dyn, res = k => document.querySelector('[data-res=' + k + ']').click(); res('auto');
    const read = () => { const p = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
    const edge = p => { let s = 0; for (let i = 0; i < p.length - 4; i += 4) s += Math.abs(p[i + 1] - p[i + 5]); return s; };
    const diff = (a, b) => { let s = 0; for (let i = 1; i < a.length; i += 4) s += Math.abs(a[i] - b[i]); return s / (a.length / 4); };
    const at = (s, n) => { d.s = SHARP.s = s; for (let i = 0; i < (n || 2); i++) gfxRender(); return read(); };
    camera.position.set(-6, 2.2, 15); camera.lookAt(3, -0.6, 0); camera.updateMatrixWorld();
    GFX.opt.dyn = false; const f0 = SHARP.frames; gfxRender(); const full = read(); r.push(SHARP.frames === f0); GFX.opt.dyn = true;   // switched off: straight to the screen
    gfxRender(); const n0 = renderer.info.programs.length, e = camera.projectionMatrix.elements.join(), small = at(0.7, 10);
    r.push(SHARP.frames === f0 + 11 && renderer.info.programs.length === n0 && gl.getError() === 0 && camera.projectionMatrix.elements.join() === e);
    renderer.setRenderTarget(SHARP.rt); const bits = [gl.DEPTH_BITS, gl.SAMPLES].map(k => gl.getParameter(k)); renderer.setRenderTarget(null);
    r.push(bits.join() === [gl.DEPTH_BITS, gl.SAMPLES].map(k => gl.getParameter(k)).join() || bits);   // depth and edge smoothing like the screen
    r.push(SHARP.rt.width === Math.round(W * 0.7) && canvas.width === W && renderer.getRenderTarget() === null);
    r.push(diff(full, small) < 14 && edge(small) > 0.5 * edge(full) && edge(small) < 1.1 * edge(full) || [diff(full, small), edge(small) / edge(full)]);   // same picture, still crisp
    // calmer: from picture to picture, a slowly moving view changes less than with the plain small picture
    const walk = on => { SHARP.cut = true; let s = 0, last = null; for (let i = 0; i < 9; i++) { camera.position.x = -6 + i * 0.004; camera.updateMatrixWorld(); if (!on) SHARP.cut = true; const p = at(0.7, 1); if (last && i > 5) s += diff(p, last); last = p; } return s; };
    const calm = walk(true), plain = walk(false); r.push(calm < 0.6 * plain || ['ruhig', calm, plain]);
    const rt = SHARP.rt; at(0.8); r.push(SHARP.rt === rt);   // changing the size allocates nothing
    SHARP.s = 0.8; d.s = 0.77; const g = []; for (let i = 0; i < 10; i++) { const s = SHARP.s; gfxRender(); g.push(s - SHARP.s); } r.push(Math.max(...g) < 0.005 && SHARP.s === 0.77);   // glides, never jumps
    const pts = []; scene.traverse(o => { if (o.isPoints) pts.push(o.material.size); }); at(0.7); let k = 0; r.push(pts.length > 0); scene.traverse(o => { if (o.isPoints && o.material.size !== pts[k++]) r.push('Punkte'); });
    r.push(M.bullet.every(m => m.blendDstAlpha === THREE.OneMinusSrcAlphaFactor) && WX.streakMesh.material.blendDstAlpha === THREE.OneMinusSrcAlphaFactor);   // shots and rain come from the new picture
    // devices that do not hand out the distance of a smoothed picture draw without it
    const how = SHARP.how; SHARP.free(); SHARP.flat = true; r.push(diff(full, at(0.7, 10)) < 14 && gl.getError() === 0); SHARP.free(); SHARP.flat = false; SHARP.how = ''; SHARP.warm(); r.push(SHARP.how === how && how === '4-fach' && gl.getError() === 0);
    res('voll'); r.push(GFX.opt.dyn === dyn0 && SHARP.rt === null); camera.position.copy(was[0]); camera.quaternion.copy(was[1]); gfxRender();
    return r.every(v => v === true) || JSON.stringify(r);
  }) === true, 'Ruhige Kanten: mehrere kleine Bilder ergeben ein großes, flimmert deutlich weniger, ohne Sprung, ohne neue Shader und ohne neuen Speicher');
  }

  if (part(4)) {   // Tag, Nacht und Wetter
  console.log('Tag, Nacht und Wetter');
  await page.goto(base + '?normal&karte=insel');
  await page.waitForSelector('#playBtn', { state: 'visible' });
  check(await page.evaluate(() => DN.on && DN.tod === 'auto' && DN.wsel === 'zufall' && document.querySelector('#wxSeg [data-w=zufall]').getAttribute('aria-pressed') === 'true' && document.querySelector('#todSeg [data-t=auto]').getAttribute('aria-pressed') === 'true' && DN.kind === 'regen'), 'Tag und Nacht: Standard ist Tageszeit „Auto“, Wetter „Zufall“');
  await startRound(page);
  await page.waitForTimeout(1200);
  const mood = n => page.evaluate(n => { for (let i = 0; i < n; i++) updateMood(0.05); }, n);
  await mood(60);
  const dayI = await page.evaluate(() => sun.intensity);
  check(await page.evaluate(() => DN.night === 0 && !DN.lights.stars.visible && DN.lights.lantern.intensity === 0 && DN.lights.beams.every(b => !b.visible)), 'Rundenbeginn am Tag: keine Sterne, keine Lampen');
  check(await page.evaluate(() => { const on = RAYS.mesh.visible && RAYS.sky + RAYS.tree > 0 && RAYS.k > 0.5;
    const m = GFX.mode; GFX.mode = 'schnell'; updateMood(0.05); const low = !RAYS.mesh.visible && !RAYS.treeMesh.visible; GFX.mode = m; updateMood(0.05);
    return on && low; }), 'Lichtstrahlen am Tag durch Wolkenlücken und Bäume, auf „Niedrig“ aus');
  await page.evaluate(() => { gameT = 290; });   // the clock follows the game time: 290 s after the start it is night
  await mood(200);
  check(await page.evaluate(d => DN.night > 0.9 && DN.lights.stars.visible && DN.lights.lantern.intensity > 0.5 && DN.lights.beams.some(b => b.visible) && DN.lights.crateGlow.some(g => g.visible)
    && DN.lights.hqGlow.every(g => g.visible) && sun.intensity < d * 0.5 && sun.intensity > 0.2 && !RAYS.mesh.visible, dayI), 'Nacht folgt der Spielzeit: Sterne, Laterne, Lichtkegel, leuchtende Kisten und Hauptquartiere, Mondlicht, keine Lichtstrahlen');
  check(await page.evaluate(() => {
    // lights at night: real light on the ground, a fixed number of lamps, short flashes, and the switches in the settings
    const on = () => LAMPS.pool.filter(l => l.intensity > 0.02).length, r = [], sw = k => document.querySelector('[data-gopt=' + k + ']').click(), n = LAMPS.pool.length;
    camera.position.set(6, 2.6, -30); camera.lookAt(0, 1.6, -44); camera.updateMatrixWorld(); updateMood(0.02); r.push(on() >= 1 && LAMPS.halo.visible && LAMPS.list.length > 5);
    boom(0, -38, 3); updateMood(0.02); r.push(LAMPS.flashes.length === 1 && LAMPS.pool[0].intensity > 1 && LAMPS.pool[0].color.r > LAMPS.pool[0].color.b); for (let i = 0; i < 60; i++) updateMood(0.02); r.push(LAMPS.flashes.length === 0);
    sw('lamps'); updateMood(0.02); r.push(on() === 0 && !LAMPS.halo.visible && !LAMPS.cone.visible && localStorage.getItem('kk-g-lamps') === '0' && LAMPS.pool.length === n);
    sw('lamps'); updateMood(0.02); r.push(on() >= 1 && document.querySelector('[data-gopt=lamps]').getAttribute('aria-checked') === 'true');
    sw('mirror'); r.push(!gfxOn('mirror')); mirrorRender(true); r.push(MIRROR.on.value === 0); sw('mirror'); r.push(gfxOn('mirror'));
    sw('rays'); r.push(!gfxOn('rays')); sw('rays'); const res = k => document.querySelector('[data-res=' + k + ']').click(); r.push(GFX.res === 'voll' && gfxOn('sharp') && !gfxOn('dyn')); res('spar'); r.push(renderer.getPixelRatio() <= 1.5 && localStorage.getItem('kk-res') === 'spar' && !gfxOn('sharp')); res('voll'); r.push(document.querySelector('[data-res=voll]').getAttribute('aria-pressed') === 'true');
    const m = GFX.mode; gfxSet('schnell', false); updateMood(0.02); r.push(on() === 0 && [...document.querySelectorAll('[data-gopt]')].every(b => b.disabled)); gfxSet(m, false); updateMood(0.02); r.push([...document.querySelectorAll('[data-gopt]')].every(b => !b.disabled && b.getAttribute('aria-checked') === 'true'));
    let real = 0; scene.traverse(o => { if (o.isPointLight) real++; }); r.push(real === n + 2 && LAMPS.patched === 2 && !!LAMPS.mesh);
    return r.every(Boolean) || JSON.stringify(r);
  }) === true, 'Lichter bei Nacht: Lampen beleuchten die Umgebung, Explosion blitzt auf, Schalter für Lichter, Spiegelungen, Lichtstrahlen und scharfes Bild');
  await page.waitForFunction(() => GFX.hz > 0, null, { timeout: 30000 });
  check(await page.evaluate(async () => {   // frame rate limit: exact on 60 and 120 Hz, survives clock jumps, the choice is kept, the loop obeys
    const r = [], hz0 = GFX.hz, want0 = GFX.want, st0 = localStorage.getItem('kk-cap'), probe = (hz, o) => { const s0 = state; state = 'pause'; GFX.probe(); for (let k = 0; k < 22; k++) { fpsSkip(o); o += 1000 / hz * (k % 7 === 3 ? 2 : 1); } state = s0; return GFX.hz; }, btn = c => document.querySelector('#capSeg [data-cap="' + c + '"]');
    const run = (hz, o) => { let n = 0; for (let k = 0; k < hz * 5; k++) if (!fpsSkip(o + k * 1000 / hz)) n++; return n / 5; };
    const seg = () => [...document.querySelectorAll('#capSeg button')].map(b => b.textContent + (b.disabled ? '-' : '') + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')).join();
    r.push(GFX.want === 999 && GFX.hz > 0);   // measured by itself after loading
    const st1 = state, cap1 = GFX.cap; GFX.cap = 999; state = 'pause'; r.push(Math.abs(run(120, 1e5) - 15) < 1 && Math.abs(run(60, 2e5) - 15) < 1); state = 'menu'; r.push(Math.abs(run(120, 3e5) - 30) < 1); GFX.cap = cap1; state = 'play';   // pause and menu rest, so the phone can cool down
    // the choice follows the screen: everything fits 120 Hz; on 60 Hz 40 and open are greyed out, and the choice itself is kept
    r.push(probe(120, 1e6) === 120 && seg() === '30,40,60,Offen*' && document.querySelector('#capInfo').hidden || seg()); r.push(probe(60, 2e6) === 60 && seg() === '30,40-,60*,Offen-' && !document.querySelector('#capInfo').hidden && GFX.want === 999 || seg());
    probe(120, 3e6); r.push(GFX.cap === 999); btn(40).click(); probe(60, 4e6); r.push(GFX.cap === 30 && GFX.want === 40 && seg() === '30*,40-,60,Offen-' || seg()); probe(30, 5e6); r.push(seg() === '30*,40-,60,Offen-' || seg()); probe(119, 6e6); r.push(GFX.cap === 40 && seg() === '30,40*,60,Offen' || seg());
    btn(40).click(); r.push(GFX.cap === 40 && localStorage.getItem('kk-cap') === '40' && btn(40).getAttribute('aria-pressed') === 'true' && btn(60).getAttribute('aria-pressed') === 'false');
    r.push(Math.abs(run(60, 9e6) - 40) < 1 && Math.abs(run(120, 5e6) - 40) < 1 && Math.abs(run(25, 7e6) - 25) < 0.5);
    GFX.cap = 30; r.push(Math.abs(run(60, 3e6) - 30) < 1);
    // automatic sharpness measures against the limit: 40 of 40 is fine, 30 of 40 is not
    GFX.cap = 40; const d = GFX.dyn, keep = Object.assign({}, d); d.top = 2; d.reset(); d.s = d.hi(); r.push(!d.step(40) && d.s === 0.8 && d.step(30) && d.s < 0.8); Object.assign(d, keep);
    GFX.cap = 60; r.push(Math.abs(run(60, 2e6) - 60) < 0.5 && Math.abs(run(120, 4e6) - 60) < 1);
    btn(999).click(); r.push(run(120, 6e6) === 120 && localStorage.getItem('kk-cap') === '999' && btn(999).getAttribute('aria-pressed') === 'true' && btn(60).getAttribute('aria-pressed') === 'false');   // open: nothing is left out
    // the loop itself: with a limit far below what this machine manages, frames are left out
    GFX.cap = 2; await new Promise(q => setTimeout(q, 700)); const n0 = GFX.drawn; await new Promise(q => setTimeout(q, 3000)); const n = GFX.drawn - n0; r.push(n >= 3 && n <= 8 || n);
    state = st1; GFX.want = want0; GFX.hz = hz0; GFX.screen(); if (st0 === null) localStorage.removeItem('kk-cap'); else localStorage.setItem('kk-cap', st0);
    return r.every(v => v === true) || JSON.stringify(r);
  }) === true, 'Bildrate: zuerst offen, auf Wunsch höchstens 30, 40 oder 60; was nicht zum Bildschirm passt, ist grau, die Wahl wird gemerkt; Pause und Menü zeichnen seltener');
  check(await page.evaluate(() => {   // measuring report: known frame times have to come out again; three rounds at most, nothing personal
    const r = [], keep = [PERF.rounds, PERF.cur, PERF.last, localStorage.getItem('kk-perf')], feed = (n, ms) => { for (let i = 0; i < n; i++) PERF.frame(ms, 4, 200, 300000); };
    PERF.rounds = []; PERF.begin(); PERF.last = 0; PERF.cur.rows.length = 0;
    feed(1204, 1000 / 60); feed(910, 1000 / 30);   // 20 s smooth, then 30 s at half the rate
    const a = PERF.sum(PERF.cur), t = PERF.text();
    r.push(PERF.cur.rows.length === 10 && Math.abs(a.start - 60) < 1 && Math.abs(a.end - 30) < 1 && Math.abs(a.js - 4) < 0.1 || JSON.stringify(a));
    r.push(/erste 20 s 60, letzte 30 s 30/.test(t) && t.includes('Rechnen 4,0 ms') && t.includes('| 200 | 300k |') && !/\d+\.\d+\.\d+\.\d+(?! \()/.test(t.split('Neueste Runde')[1]) && !t.includes('NaN') && !t.includes('undefined') || t);
    const n = PERF.cur.rows.length; PERF.frame(5000, 4, 200, 300000); r.push(PERF.cur.rows.length === n);   // a pause is no slow frame
    const was = GFX.opt.dyn; GFX.opt.dyn = !was; feed(301, 1000 / 60); GFX.opt.dyn = was; r.push(PERF.cur.rows.some(q => q.note && /automatisch/.test(q.note) !== was && /höchstens \d+ FPS|FPS offen/.test(q.note)));
    for (let i = 0; i < 4; i++) PERF.begin(); r.push(PERF.rounds.length === 3 && PERF.cur.gap !== null);
    // the newest round comes first, with time and version; a round from an older version of the game has neither
    PERF.rounds = [40, 50, 60].map((f, i) => Object.assign({ map: 'k' + f, set: 'x', gap: i ? 5 : null, end: 1e12 + i * 6e5, rows: [{ t: 5, f, p: 1, w: 1, j: 1, c: 1, k: 1, r: 1, u: 1, x: 0, z: 0, wx: '', n: 0 }] }, i ? { at: 1e12 + i * 6e5 - 3e5, v: 'v' + i } : {}));
    const o = PERF.text(); r.push(/Neueste Runde: k60 · \d\d\.\d\d\. \d\d:\d\d Uhr bis \d\d:\d\d · Version v2/.test(o) && o.indexOf('k60') < o.indexOf('Ältere Runde: k50') && o.indexOf('k50') < o.indexOf('Ältere Runde: k40 · bis') && !/undefined|NaN/.test(o) || o); PERF.rounds = [PERF.cur];
    PERF.cur.rows = [...Array(400)].map((_, i) => ({ t: i * 5, f: 60 })); PERF.last = 0; feed(301, 1000 / 60); r.push(PERF.cur.rows.length === PERF.MAX && PERF.cur.rows[0].t === 0);
    r.push(!!document.querySelector('.pane[data-s=grafik] #perfCopy') && document.querySelector('#perfInfo').textContent.length > 10);
    // a hitch is listed with its second and with what came before it; the first seconds are listed one by one
    PERF.rounds = []; PERF.begin(); PERF.last = 0; feed(258, 1000 / 60); PERF.mark('Probe'); PERF.frame(187, 5, 200, 300000); feed(120, 1000 / 60);
    const h = PERF.text(); r.push(/Erste 7 Sekunden, FPS je Sekunde: 6\d · 6\d · 6\d · 6\d · \d\d · 6\d · 6\d\n/.test(h) && /Hänger: 4,3 s: 187 ms \(Rechnen 4 ms, kurz davor: [^)]*Probe\)\n/.test(h) || h);
    [PERF.rounds, PERF.cur, PERF.last] = keep; if (keep[3] === null) localStorage.removeItem('kk-perf'); else localStorage.setItem('kk-perf', keep[3]);
    return r.every(v => v === true) || JSON.stringify(r);
  }) === true, 'Messbericht: gibt bekannte Bildzeiten richtig wieder, zählt Pausen nicht mit, merkt sich drei Runden und geänderte Einstellungen; die neueste steht oben, mit Uhrzeit und Version');
  check(await page.evaluate(() => {   // point lights: the shader stops behind the last one that burns, and no burning light may get lost
    const r = [], P = [], gl = renderer.getContext(), SZ = 24, px = new Uint8Array(SZ * SZ * 4), keep = LAMPS.mark; scene.traverse(o => { if (o.isPointLight) P.push(o); });
    const old = P.map(l => [l.intensity, l.distance, l.position.clone()]), only = on => { P.forEach((l, i) => { l.distance = Math.abs(l.distance); l.intensity = on.includes(i) ? 2 : 0; }); LAMPS.mark(); return P.findIndex(l => l.distance < 0); };
    r.push(P[0] === flashLight && P.length === LAMPS.N + 2);
    r.push(only([]) === 0 && only([2]) === 3 && only([0]) === 1 && only([1, 4]) === 5 && only([P.length - 1]) === -1);
    r.push(only([3]) === 4 && P.every((l, i) => i === 4 || l.distance > 0));
    // a lamp behind lights that are off really lights the ground
    const x = -6, z = 12, y = hgt(x, z), lum = () => { gfxRender(); gl.readPixels((canvas.width - SZ) >> 1, (canvas.height - SZ) >> 1, SZ, SZ, gl.RGBA, gl.UNSIGNED_BYTE, px); let q = 0; for (let i = 0; i < px.length; i += 4) q += px[i] + px[i + 1] + px[i + 2]; return q / SZ / SZ; };   // a small area: one single pixel hits a blade of grass or the ground by chance
    DN.fixed = 0; for (let i = 0; i < 40; i++) updateMood(0.1);
    camera.position.set(x, y + 6, z + 0.1); camera.lookAt(x, y, z); camera.updateMatrixWorld();
    const lamp = () => { P.forEach(l => { l.intensity = 0; }); for (let i = 0; i < 6; i++) gfxRender(); const dark = lum(); P[4].position.set(x, y + 2, z); P[4].distance = 12; P[4].color.set(0xffffff); P[4].intensity = 2; const lit = lum(); P[4].position.x += 60; return [dark, lit, lum()]; };
    document.querySelector('[data-res=voll]').click(); const a = lamp(); r.push(a[1] > a[0] + 25 && Math.abs(a[2] - a[0]) < 12 || a);
    document.querySelector('[data-res=auto]').click(); const b = lamp(), gain = b[1] - b[0]; r.push(gain > 0.8 * (a[1] - a[0]) && Math.abs(b[2] - b[0]) < 0.15 * gain || ['ruhige Kanten', a, b]); document.querySelector('[data-res=voll]').click();   // with calm edges, light comes and goes within one picture, too (muzzle flash)
    P.forEach((l, i) => { l.intensity = old[i][0]; l.distance = Math.abs(old[i][1]); l.position.copy(old[i][2]); }); DN.fixed = null;
    // cheaper shadows on leaves and in the distance, no blur behind the team cards
    r.push(renderer.kkSoft4 === true && 'KK_SOFT4' in NAT.leafMat.defines && THREE.ShaderChunk.shadowmap_pars_fragment.includes('gl_FragCoord.w'));
    r.push([...document.querySelectorAll('#hud *')].every(e => { const c = getComputedStyle(e); return (c.backdropFilter || 'none') === 'none'; }));
    return r.every(v => v === true) || JSON.stringify(r);
  }) === true, 'Sparsamer zeichnen: brennende Lampen gehen nie verloren, eine Lampe erhellt nachts den Boden, einfache Schatten auf Blättern, kein Weichzeichner im Spiel');
  await page.evaluate(() => { DN.fixed = 0.5; DN.setWeather('regen', true); });
  await mood(400);
  check(await page.evaluate(() => DN.night === 0 && DN.wx.s > 0.8 && WX.streakMesh.visible && WX.streaks > 300 && WX.wet > 0.5 && WX.puddleMesh.visible && WX.puddles > 10 && scene.fog.far < 150 && DN.wx.storm && !RAYS.mesh.visible), 'Regen und Gewitter (ohne Lichtstrahlen): Regenstreifen, nasser Glanz, Pfützen, dichterer Dunst');
  await page.evaluate(() => DN.setWeather('klar', false));
  await mood(700);
  check(await page.evaluate(() => DN.wx.s === 0 && !WX.streakMesh.visible && Math.abs(scene.fog.far - 170) < 1), 'Wetter klart wieder auf (Pfützen trocknen langsam)');
  await page.evaluate(() => { DN.fixed = null; pause(true); toMenu(); });
  await clickHidden(page, '#todSeg [data-t=tag]');
  check(await page.evaluate(() => { state = 'play'; gameT = 290; for (let i = 0; i < 200; i++) updateMood(0.05); const ok = DN.tod === 'tag' && localStorage.getItem('kk-tod') === 'tag' && DN.night === 0 && !DN.lights.stars.visible; state = 'menu'; return ok; }),
    'Tageszeit „Tag“: es bleibt Tag, wird gemerkt');
  await clickHidden(page, '#todSeg [data-t=nacht]');
  check(await page.evaluate(() => { state = 'play'; gameT = 10; for (let i = 0; i < 200; i++) updateMood(0.05); const ok = DN.tod === 'nacht' && DN.night > 0.9 && DN.lights.stars.visible; state = 'menu'; return ok; }),
    'Tageszeit „Nacht“: sofort Nacht');
  // Auftrag Wetter: every weather can be chosen in the settings and shows at once
  check(await page.evaluate(() => {
    const r = [], sel = w => { document.querySelector('#wxSeg [data-w=' + w + ']').click(); state = 'play'; for (let i = 0; i < 300; i++) updateMood(0.05); state = 'menu'; };
    DN.tod = 'tag';
    sel('regen'); r.push(DN.wx.want === 'regen' && !DN.wx.storm && DN.wx.s > 0.7 && WX.streaks > 300 && WX.wet > 0.5 && localStorage.getItem('kk-wx') === 'regen');
    sel('gewitter'); r.push(DN.wx.want === 'regen' && DN.wx.storm && DN.wx.s > 0.9 && scene.fog.far < 120);
    let big = 0; const js = JSON.stringify; JSON.stringify = function () { const q = js.apply(this, arguments); if (q) big = Math.max(big, q.length); return q; };
    const t = TREES.find(t => !t.burnt); WX.strike(t); state = 'play'; for (let i = 0; i < 60; i++) updateMood(0.05); state = 'menu'; JSON.stringify = js;
    r.push(t.burnt && !!t.charred && WX.charred >= 1 && WX.strikes >= 1);
    r.push(t.charred.isMesh && !t.charred.children.length && big < 1e5 && (!t.g.userData.kkLeaves || t.g.userData.kkLeaves.length > 0));   // one mesh for each burnt tree, and nothing heavy copied along (it was 18 MB of leaves)
    sel('schnee'); r.push(DN.wx.want === 'schnee' && DN.wx.storm && DN.wx.s > 0.9 && WX.streaks > 300 && scene.fog.far < 100 && window.wxWind > 3);
    sel('klar'); r.push(DN.wx.want === 'klar' && DN.wx.s < 0.05 && !WX.streakMesh.visible);
    return r.join();
  }) === 'true,true,true,true,true,true', 'Wetterwahl: Regen, Gewitter mit Blitzeinschlag (Baum angekohlt), Schneesturm, Klar – wirkt sofort, wird gemerkt');
  check(await page.evaluate(() => {
    // Zufall: weather comes and goes at random, the same in the building phase and during a wave.
    // A fixed random sequence: with true chance about 3 % of runs saw no storm in the 30 minutes and failed.
    const rnd = Math.random; let sd = 7; Math.random = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
    document.querySelector('#wxSeg [data-w=zufall]').click(); state = 'play'; const R = WX.plan, r = [];
    for (const [pt, wt] of [[300, 0], [0, 60]]) {
      peaceT = pt; waveT = wt; R.next = rand(40, 80); R.on = false; DN.setWeather('klar', false);
      let changes = 0, last = DN.wx.want, kinds = new Set();
      for (let i = 0; i < 1800; i++) { DN.roll(1, true); if (DN.wx.want !== last) { changes++; last = DN.wx.want; kinds.add(DN.wx.want + (DN.wx.storm ? '!' : '')); } }
      r.push(changes >= 8 && kinds.has('klar') && kinds.size >= 3);   // in 30 minutes: several changes, showers and storms
    }
    R.next = 60; R.on = false; DN.setWeather('klar', false); let first = 0; while (DN.wx.want === 'klar' && first < 200) { DN.roll(1, true); first++; }
    r.push(first <= 61);
    peaceT = 300; waveT = 0; state = 'menu'; Math.random = rnd; return r.join();
  }) === 'true,true,true', 'Zufall: Wetter kommt und geht zufällig, in der Bauruhe wie in der Welle');
  check(await page.evaluate(() => {
    // wind: a parachute crate sways and lands a little off, never towards the water
    DN.setWeather('regen', true, 1); DN.wx.s = 1; updateMood(0.05);
    const pad = pads.find(q => q.team === 0), c = spawnCrate(pad.x + 4, pad.z + (pad.z > 0 ? 3 : -3), true, false, 'blau'), x0 = c.x, z0 = c.z;
    for (let i = 0; i < 80; i++) wxCrate(c, 0.1);
    const moved = Math.hypot(c.x - x0, c.z - z0), ok = WX.wind > 0.9 && moved > 0.3 && moved < 1.4 && Math.abs(c.z) > BANK + 1 && Math.abs(c.m.rotation.z) > 0;
    removeCrate(c); DN.setWeather('klar', false); DN.wx.s = 0; return ok;
  }), 'Wind: Fallschirmkisten schwanken und landen etwas versetzt, nie im Wasser');
  await page.evaluate(() => { localStorage.removeItem('kk-wx'); localStorage.removeItem('kk-tod'); DN.wsel = 'zufall'; DN.tod = 'auto'; });
  }

  if (part(8)) {   // Mond
  console.log('Mond');
  await urbanMapChecks(page, 'mond', 'Mond');
  await groundChecks(page, 'Mond', [[12, 1.8, 24], [9, 0, 20]], [], 0);
  await animalChecks(page, 'Mond', []);
  check(await page.evaluate(() => {
    // no crate in the tube or on a dome: 800 drop spots
    for (let i = 0; i < 800; i++) { const sp = dropSpot(DROPS[i % 2], i % 3 ? 1 : -1, i % 5 === 0);
      if (inTube(sp.x, sp.z, 1) || URB.domes.some(d => Math.hypot(d.x - sp.x, d.z - sp.z) < d.r + 1) || !urbanFree(sp.x, sp.z, 1)) return false; }
    return true;
  }), 'Mond: Kisten landen nie im Schlauchgang und nie auf einer Kuppel');
  check(await page.evaluate(() => {
    // the tube: walkable from one base to the other, walls keep direct fire out
    const g0 = navGrid(0), p = navPath(g0, 14, 36.2, 14, -36.2);
    const len = p ? p.reduce((a, q, i) => i ? a + Math.hypot(q.x - p[i - 1].x, q.z - p[i - 1].z) : 0, 0) : 0;
    const inside = navFree(g0, 44.2, 0) && navFree(g0, 30, 36.2) && navFree(g0, 30, -36.2);
    const tubeWay = navPath(g0, 30, 36.2, 30, -36.2), viaTube = !!tubeWay && tubeWay.every(q => inTube(q.x, q.z) || q.x > 15);
    return !!p && len > 60 && inside && viaTube && urbanBlocked(30, 0, 44.2, 0) && URB.domes.length === 4 && URB.craters.length === 3 && hgtRaw(0, 0) < hgtRaw(0, 10) - 1.5;
  }), 'Mond: Schlauchgang von Basis zu Basis begehbar und vor Beschuss geschützt, Krater und Kuppeln');
  check(await page.evaluate(() => {
    // low gravity: crates float down slowly, the mortar reaches further in flatter arcs, dust hangs in the air
    const c = spawnCrate(0, 20, true, false, 'blau'); let t = 0; const was = state; state = 'play';
    for (; t < 40 && c.state === 'fall'; t += 0.1) update(0.1);
    state = was; const slow = c.state !== 'fall' && t > 10; removeCrate(c);
    return GRAV < 0.5 && slow && WEAPONS.moerser.range > 40 && WEAPONS.knipser.range > 20;
  }), 'Mond: geringe Schwerkraft, Kisten schweben langsam herab, Mörser schießt weiter');
  check(await page.evaluate(() => {
    // no weather; „Zufall“ brings meteor showers that leave small craters
    DN.wsel = 'regen'; DN.applySel(); updateMood(0.05);
    const noWx = DN.wx.want === 'klar' && [...document.querySelectorAll('#wxSeg button')].filter(b => b.disabled).length === 3;
    DN.wsel = 'zufall'; const was = state; state = 'play'; MOONFX.shower(); for (let i = 0; i < 300; i++) updateMood(0.05); state = was;
    return noWx && MOONFX.showers > 0 && MOONFX.impacts > 0 && !!MOONFX.earth && DN.lights.stars.visible && clouds.every(c => !c.visible);
  }), 'Mond: kein Wetter, Meteoritenschauer schlägt kleine Krater, Erde und Sterne am Himmel');
  await page.evaluate(() => pause(true));
  await page.goto(base + '?normal&karte=insel');
  await openPlay(page);
  await page.waitForSelector('#continueBtn', { state: 'visible' });
  check((await page.textContent('#continueInfo')).startsWith('Mond · '), 'Spielstand merkt den Mond');
  await Promise.all([page.waitForNavigation(), page.click('#continueBtn', { force: true })]);
  await page.waitForFunction(() => typeof state !== 'undefined' && state === 'pause', null, { timeout: 60000 }).catch(() => {});
  { const r = await page.evaluate(() => [MAP, state, units.length]); check(r[0] === 'mond' && r[1] === 'pause' && r[2] >= 3, 'Weiterspielen lädt den Mond und setzt fort (' + r.join(', ') + ')'); }
  await page.evaluate(() => { endGame(false, 'Test.'); });
  await page.goto(base + '?weihnachten&karte=mond');
  await page.waitForSelector('#playBtn', { state: 'visible' });
  await startRound(page);
  await page.waitForTimeout(1200);
  check(await page.evaluate(() => XMAS && !XSNOW && !SNOW.on && MAP === 'mond' && state === 'play' && !!URB.lights && URB.lights.count > 150 && crates.every(c => c.bow) && !!MOONFX.sleigh),
    'Weihnachtsedition: Mond ohne Schnee, Lebkuchenkuppeln, Lichterketten am Schlauchgang, Geschenkkisten, Schlitten vor der Erde');
  check(await page.evaluate(() => {
    // meteor shower: glowing rocks and grey dust only; no pollen motes in a vacuum
    const was = state; state = 'play'; MOONFX.shower(); for (let i = 0; i < 120; i++) updateMood(0.05); state = was;
    return !motes.visible && MOONFX.impacts > 0 && RAYS.mesh === null && LOOK.envScene.children.length >= 3;   // the Earth is mirrored in the metal too
  }), 'Meteoritenschauer: keine Pollenpunkte und keine Lichtstrahlen auf dem Mond');
  await page.evaluate(() => { endGame(false, 'Test.'); localStorage.setItem('kk-map', 'insel'); });
  }
  if (part(5)) {   // Flughafen und Stadt
  console.log('Flughafen und Stadt');
  for (const [m, name] of [['stadt', 'Stadt'], ['flughafen', 'Flughafen']]) {
    await urbanMapChecks(page, m, name);
    await streetChecks(page, name);
    await animalChecks(page, name, ['taube']);
    check(await page.evaluate(m => {   // the buildings (facade.js): one mesh each, windows that are panes of their own, still see-through when in the way
      const own = FAC.mats.filter(x => x.userData.kkFade !== undefined), kinds = new Set(); let tris = 0;
      scene.traverse(o => { if (o.isMesh && o.geometry.attributes.aFac) { const f = o.geometry.attributes.aFac; tris += o.geometry.index.count / 3; for (let i = 0; i < f.count; i += 4) kinds.add(f.getX(i)); } });
      return (m === 'stadt' ? FAC.houses === URB.boxes.length && [0, 1, 2, 4, 5, 6].every(k => kinds.has(k)) && !!URB.skyline : kinds.has(3) && kinds.has(1)) && own.length >= 10 && tris < 60000 && FAC.q.value === 1;
    }, m), name + ': Gebäude mit echten Fenstern, Glas spiegelt Himmel und Wolken');
  }
  check(await page.evaluate(() => URB.flyer && URB.boxes.filter(b => b.k === 'plane').length === 2 && URB.boxes.some(b => b.k === 'tower')), 'Flughafen: Flugzeuge, Tower, Flugzeug am Himmel');
  await page.evaluate(() => pause(true));
  await page.goto(base + '?normal&karte=insel');
  await openPlay(page);
  await page.waitForSelector('#continueBtn', { state: 'visible' });
  check((await page.textContent('#continueInfo')).startsWith('Flughafen · '), 'Spielstand merkt den Flughafen');
  await Promise.all([page.waitForNavigation(), page.click('#continueBtn', { force: true })]);
  await page.waitForFunction(() => typeof state !== 'undefined' && state === 'pause', null, { timeout: 60000 }).catch(() => {});
  { const r = await page.evaluate(() => [MAP, state, units.length]); check(r[0] === 'flughafen' && r[1] === 'pause' && r[2] >= 3, 'Weiterspielen lädt den Flughafen und setzt fort (' + r.join(', ') + ')'); }
  await page.evaluate(() => { endGame(false, 'Test.'); });
  for (const m of ['stadt', 'flughafen']) {
    await page.goto(base + '?weihnachten&karte=' + m);
    await page.waitForSelector('#playBtn', { state: 'visible' });
    await startRound(page);
    await page.waitForTimeout(1200);
    check(await page.evaluate(m => XMAS && MAP === m && state === 'play' && !!URB.lights && URB.lights.count > 60 && crates.every(c => c.bow) && (m !== 'stadt' || obstacles.some(o => o.x === 0 && o.z === 0)), m), 'Weihnachtsedition: ' + (m === 'stadt' ? 'Stadt mit Baum auf dem Marktplatz' : 'Flughafen') + ', Lichterketten, Geschenkkisten');
    await page.evaluate(() => { endGame(false, 'Test.'); localStorage.setItem('kk-map', 'insel'); });
  }
  }
  if (part(6)) {   // Dschungel
  console.log('Dschungel');
  await urbanMapChecks(page, 'dschungel', 'Dschungel');
  await groundChecks(page, 'Dschungel', [[4, 1.8, 14], [0, 0, 9]], [[4, 11, 3], [30, 14, 2]], 4);
  await animalChecks(page, 'Dschungel', ['frosch', 'eidechse', 'fisch']);
  check(await page.evaluate(() => {   // lighter stand-ins (slim.js): only the mirror and the shadow map see them, and both switches bring back the full models
    const r = [], sw = k => document.querySelector('[data-gopt=' + k + ']').click(), cam = [camera.position.clone(), camera.quaternion.clone()], I = renderer.info, auto = I.autoReset; I.autoReset = false;
    const twins = scene.children.filter(o => o.name === 'kkSlim'), M = twins.filter(o => TILES.mask(o) === 8), Sh = twins.filter(o => TILES.mask(o) === 16);
    r.push(M.length >= 4 && Sh.length >= 3 && twins.length === M.length + Sh.length && !twins.some(o => [o, ...(o.userData.kkTiles || [])].some(q => q.layers.test(camera.layers))) || 'Ebenen ' + M.length + '/' + Sh.length);
    r.push(Sh.every(o => o.castShadow) && SLIM.shadow.every(([o]) => !o.castShadow) && SLIM.saved.shadow > 30000 && SLIM.saved.mirror > 60000 || 'gespart ' + JSON.stringify(SLIM.saved));
    let at = null; for (let i = 0; i < 200 && !at; i++) { const x = (i * 37 % 61) - 30, z = (i * 23 % 47) - 23, a = i * 2.4, y = Math.max(hgt(x, z), MIRROR.y) + 3.6; camera.position.set(x, y, z); camera.lookAt(x + Math.sin(a) * 12, y - 4.1, z + Math.cos(a) * 12); camera.updateMatrixWorld(); if (MIRROR.look()) at = [x, z]; }
    const mir = () => { I.reset(); mirrorRender(true); return [I.render.triangles, MIRROR.rt.width, MIRROR.rt.height]; }, a = mir(); sw('lean'); const b = mir(); sw('lean'); const c = mir();
    r.push(a[0] < b[0] * 0.8 && a[1] * a[2] <= MIRROR.AREA * 1.02 && b[1] === canvas.width && b[2] === canvas.height && c[0] === a[0] || JSON.stringify([a, b, c]));
    sw('shade'); r.push(Sh.every(o => !o.castShadow) && SLIM.shadow.every(([o]) => o.castShadow) && localStorage.getItem('kk-g-shade') === '0'); sw('shade'); r.push(Sh.every(o => o.castShadow));
    // sun: goes on by itself, in steps of a second
    r.push(DN.STEPS === 480 || 'Sonne'); r.push(renderer.getContext().getError() === 0);
    I.autoReset = auto; camera.position.copy(cam[0]); camera.quaternion.copy(cam[1]); camera.updateMatrixWorld(); return r.every(v => v === true) || JSON.stringify(r);
  }) === true, 'Dschungel: Spiegelbild mit deutlich weniger Dreiecken und Schatten aus einfacherem Laub, beides abschaltbar');
  check(await page.evaluate(() => {   // tiles (tiles.js): the same picture with and without them, but far fewer triangles; what stands behind the camera still throws its shadow
    const r = [], cam = [camera.position.clone(), camera.quaternion.clone()], sp = sun.position.clone(), st = sun.target.position.clone(), I = renderer.info, auto = I.autoReset, gl = renderer.getContext(), W = canvas.width, H = canvas.height; I.autoReset = false;
    const flip = on => { for (const o of TILES.list) { o.layers.mask = on ? 0 : o.userData.kkMask; for (const k of o.userData.kkTiles) k.visible = on; } };
    const shot = () => { mirrorRender(true); SHADOW.reset(); renderer.shadowMap.needsUpdate = true; const sh = renderer.shadowMap.render; let n = 0; I.reset(); renderer.shadowMap.render = function () { sh.apply(this, arguments); n = I.render.triangles; }; try { renderer.render(scene, camera); } finally { renderer.shadowMap.render = sh; } const d = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, d); return [d, I.render.triangles - n]; };
    const fr = new THREE.Frustum(), sf = new THREE.Frustum(), pm = new THREE.Matrix4(); let a = 0, b = 0, bad = 0, behind = 0;
    for (let i = 0; i < 3; i++) { const x = (i * 37 % 61) - 30, z = (i * 23 % 47) - 23, w = i * 2.4, y = Math.max(hgt(x, z), MIRROR.y) + 3.6;
      camera.position.set(x, y, z); camera.lookAt(x + Math.sin(w) * 12, y - 3, z + Math.cos(w) * 12); camera.updateMatrixWorld(); sun.target.position.set(x, 0, z); sun.position.copy(sun.target.position).add(SUN_OFF); sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
      shot(); const p = shot(); flip(false); const q = shot(); flip(true); a += p[1]; b += q[1];
      let k = 0; for (let j = 0; j < p[0].length; j += 4) if (Math.max(Math.abs(p[0][j] - q[0][j]), Math.abs(p[0][j + 1] - q[0][j + 1]), Math.abs(p[0][j + 2] - q[0][j + 2])) > 6) k++; bad = Math.max(bad, k / W / H);
      fr.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const sc = sun.shadow.camera; sf.setFromProjectionMatrix(pm.multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse));
      for (const o of TILES.list) if (o.castShadow) for (const k of o.userData.kkTiles) if (k.castShadow && !fr.intersectsObject(k) && sf.intersectsObject(k)) behind++; }
    r.push(bad < 0.0005 || 'Bild anders ' + bad); r.push(a < b * 0.75 || 'Dreiecke ' + a + '/' + b); r.push(behind > 0 || 'kein Schatten von hinten');
    // the tiles follow their holder, nothing gets lost on the way
    r.push(TILES.list.length > 8 && TILES.list.every(o => o.layers.mask === 0 && o.userData.kkTiles.every(k => k.frustumCulled && k.castShadow === o.castShadow && k.material === o.material && k.layers.mask === o.userData.kkMask)) || 'Halter');
    const n = g => (g.index ? g.index.count : g.attributes.position.count); r.push(TILES.list.every(o => o.isInstancedMesh ? o.userData.kkTiles.reduce((s, k) => s + k.count, 0) === o.count : o.userData.kkTiles.reduce((s, k) => s + n(k.geometry), 0) === n(o.geometry)) || 'Zahl');
    const reed = GROUND.plants.find(o => o.userData.kkTiles), seen = () => { let c = 0; scene.traverseVisible(o => { if (o.parent === reed) c++; }); return c; }, sw = () => document.querySelector('[data-gopt=ground]').click();
    const s1 = seen(); sw(); const s0 = seen(); sw(); r.push(s1 > 0 && s0 === 0 && seen() === s1 || 'Schalter ' + [s1, s0]);
    I.autoReset = auto; sun.position.copy(sp); sun.target.position.copy(st); sun.target.updateMatrixWorld(); SHADOW.reset(); camera.position.copy(cam[0]); camera.quaternion.copy(cam[1]); camera.updateMatrixWorld(); return r.every(v => v === true) || JSON.stringify(r);
  }) === true, 'Dschungel: nur gezeichnet, was im Blickfeld liegt: gleiches Bild, mindestens ein Viertel weniger Dreiecke, Schatten von hinten bleiben');
  { const r = await page.evaluate(() => {   // the mirror image is redrawn every second frame; in between it follows the camera instead of jumping
    const gl = renderer.getContext(), W = canvas.width, H = canvas.height, was = [camera.position.clone(), camera.quaternion.clone()], eye = MIRROR.eye.value, spots = [], out = [0, 0];
    const grab = () => { renderer.render(scene, camera); const p = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
    const cmp = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++; return n / W / H * 100; };
    const at = (x, z, yaw) => { const y = Math.max(hgt(x, z), MIRROR.y) + 3.6; camera.position.set(x, y, z); camera.lookAt(x + Math.sin(yaw) * 12, y - 4.1, z + Math.cos(yaw) * 12); camera.updateMatrixWorld(); };
    for (let i = 0; i < 200 && spots.length < 4; i++) { const p = [(i * 37 % 61) - 30, (i * 23 % 47) - 23, i * 2.4]; at(...p); if (!MIRROR.look()) continue; mirrorRender(true); const a = grab(); MIRROR.on.value = 0; const b = grab(); MIRROR.on.value = 1; if (cmp(a, b) > 8) spots.push(p); }
    for (const [x, z, yaw] of spots) { const x1 = x + Math.sin(yaw) * 0.35, z1 = z + Math.cos(yaw) * 0.35;   // one step at 20 pictures a second
      at(x, z, yaw); mirrorRender(true); const first = camera.position.clone(); at(x1, z1, yaw + 0.05); mirrorRender(false); const now = grab();
      eye.copy(first); const old = grab(); mirrorRender(true); const fresh = grab(); out[0] += cmp(now, fresh) / spots.length; out[1] += cmp(old, fresh) / spots.length; }   // old: as if the camera had not moved
    camera.position.copy(was[0]); camera.quaternion.copy(was[1]); camera.updateMatrixWorld(); return [spots.length, out[0], out[1], gl.getError()]; });
    check(r[0] >= 2 && r[1] < r[2] * 0.7 && r[3] === 0, 'Dschungel: Spiegelbild springt zwischen zwei Bildern nicht (falsche Bildpunkte ' + r[2].toFixed(2) + ' → ' + r[1].toFixed(2) + ' % an ' + r[0] + ' Stellen)'); }
  check(await page.evaluate(() => {
    // the river: nobody walks into it, but it stops neither sight nor shots; the bridges and the temple passage are open for tanks too
    const J = URB.jungle, g0 = navGrid(0), g1 = navGrid(1), rz = J.rz(-22);
    const water = !urbanFree(-22, rz) && !urbanFree(5, 20) && !urbanFree(20, 0) && urbanFree(0, 20) && urbanFree(-22, rz, 0, 0.5) && !urbanBlocked(-22, 12, -22, -12) && !urbanBlocked(0, 30, 0, 12);
    const bridges = URB.bridges.length === 4 && navLine(g1, 0, 27, 0, -27) && navLine(g1, 30, 9, 30, -11) && navLine(g1, -30, 11, -30, -9) && navLine(g0, 0, 27, 0, -27);
    const temple = URB.boxes.filter(b => b.k === 'temple').length === 4 && !urbanFree(6, 6) && urbanFree(0, 0) && urbanFree(6, 0) && navLine(g1, 0, 0, 14, 0) && URB.fadeable.some(f => f.mats === URB.temple);
    return water && bridges && temple && hgt(0, 20) > 0.3 && hgt(30, -2) > 0.3;
  }), 'Dschungel: Fluss sperrt nur das Laufen, Stege, Hängebrücken und Tempelgänge auch für Panzer');
  { const r = await page.evaluate(() => {   // the hand ropes run along the bridge: every bit of rope stays in the line of the posts
      const ropes = []; scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o.material === URB.ropeMat) ropes.push(o); }); scene.updateMatrixWorld();
      const v = new THREE.Vector3(); let n = 0, off = 0;
      for (const b of URB.bridges.filter(b => b.k === 'rope')) { const cx = (b.x0 + b.x1) / 2, line = (b.x1 - b.x0) / 2 - 0.15;
        for (const o of ropes) { const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld);
          if (Math.abs(v.x - cx) > 4 || v.z < b.z0 || v.z > b.z1 || v.y < 0.4 || v.y > 2.3) continue; n++; off = Math.max(off, Math.abs(Math.abs(v.x - cx) - line)); } } }
      return { n, off: +off.toFixed(2) }; });
    check(r.n > 100 && r.off < 0.1, 'Dschungel: Seilgeländer läuft an den Hängebrücken entlang (' + JSON.stringify(r) + ')'); }
  check(await page.evaluate(() => {
    // a shot across the river flies on; crates never land in the water, in the temple or in the dense forest
    peaceT = 0; const a = spawnUnit(0, -22, 11, 'kaempfer'); const e = spawnUnit(1, -22, -9, 'kaempfer');
    const pin = () => { a.x = -22; a.z = 11; e.x = -22; e.z = -9; };
    pin(); a.cd = 0; e.hp = e.maxHp; const before = new Set(shots); fire(a, Math.PI); const mine = shots.filter(s => !before.has(s)); let minZ = 99;
    for (let i = 0; i < 80; i++) { update(0.02); pin(); for (const s of mine) if (shots.includes(s)) minZ = Math.min(minZ, s.z); }
    const across = mine.length > 0 && minZ < -3;
    for (const u of [a, e]) { u.alive = false; scene.remove(u.bot.g); scene.remove(u.bot.blob); u.tag.el.remove(); units.splice(units.indexOf(u), 1); }
    for (let i = 0; i < 800; i++) { const sp = dropSpot(DROPS[i % 2], i % 3 ? 1 : -1, i % 5 === 0); if (riverDepth(sp.x, sp.z) > -1 || !urbanFree(sp.x, sp.z, 1) || obstacles.some(o => Math.hypot(o.x - sp.x, o.z - sp.z) < o.r + 1)) return false; }
    return across;
  }), 'Dschungel: Schüsse fliegen über den Fluss, Kisten landen nie im Wasser, im Tempel oder zwischen den Bäumen');
  check(await page.evaluate(() => URB.trees >= 120 && TREES.length >= 120 && obstacles.length > 150 && !!URB.flies && URB.flies.count > 20 && URB.undergrowth.every(m => m.count > 100)
    && URB.boxes.filter(b => b.k === 'head').length === 4 && !XSNOW && DN.kind === 'regen' && GFX.water && renderer.info.render.triangles < 700000),
    'Dschungel: Regenwald mit Bäumen, Farnen und Schmetterlingen, Steinköpfe, Wasser, Regen statt Schnee');
  await page.evaluate(() => pause(true));
  await page.goto(base + '?normal&karte=insel');
  await openPlay(page);
  await page.waitForSelector('#continueBtn', { state: 'visible' });
  check((await page.textContent('#continueInfo')).startsWith('Dschungel · '), 'Spielstand merkt den Dschungel');
  await Promise.all([page.waitForNavigation(), page.click('#continueBtn', { force: true })]);
  await page.waitForFunction(() => typeof state !== 'undefined' && state === 'pause', null, { timeout: 60000 }).catch(() => {});
  { const r = await page.evaluate(() => [MAP, state, units.length]); check(r[0] === 'dschungel' && r[1] === 'pause' && r[2] >= 3, 'Weiterspielen lädt den Dschungel und setzt fort (' + r.join(', ') + ')'); }
  await page.evaluate(() => { endGame(false, 'Test.'); });
  await page.goto(base + '?weihnachten&karte=dschungel');
  await page.waitForSelector('#playBtn', { state: 'visible' });
  await startRound(page);
  await page.waitForTimeout(1200);
  check(await page.evaluate(() => XMAS && !XSNOW && !SNOW.on && MAP === 'dschungel' && state === 'play' && !!URB.lights && URB.lights.count > 300 && crates.every(c => c.bow)
    && renderer.info.render.calls < 500), 'Weihnachtsedition: Dschungel ohne Schnee, Lichterketten an Tempel, Stegen und Bäumen, Geschenkkisten');
  await page.evaluate(() => { endGame(false, 'Test.'); localStorage.setItem('kk-map', 'insel'); });
  }
  if (part(7)) {   // Wüste
  console.log('Wüste');
  await urbanMapChecks(page, 'wueste', 'Wüste');
  await groundChecks(page, 'Wüste', [[12, 1.8, 17], [8, 0, 12]], [[19, 45, 3], [0, 40, 1]], 4);
  await animalChecks(page, 'Wüste', ['frosch', 'eidechse']);
  check(await page.evaluate(() => {
    // the pyramid: four blocks, a cross-shaped passage straight through it, for Blechlinge and tanks alike
    const P = URB.pyr, g0 = navGrid(0), g1 = navGrid(1);
    const through = navLine(g0, 0, 18, 0, -18) && navLine(g0, 18, 0, -18, 0) && navLine(g1, 0, 18, 0, -18) && navLine(g1, 18, 0, -18, 0);
    const blocks = URB.boxes.filter(b => b.k === 'pyr').length === 4 && !urbanFree(8, 8) && urbanFree(0, 8) && urbanFree(8, 0) && urbanFree(0, 0);
    return through && blocks && P.r === 14 && URB.boxes.filter(b => b.k === 'obelisk').length === 4 && !!URB.sphinx && URB.camels.length === 4 && birds.every(b => !b.g.visible);
  }), 'Wüste: Pyramide mit Kreuzgang (auch für Panzer), Ruinen, Obelisken, Sphinx, Kamele statt Möwen');
  check(await page.evaluate(() => {
    // crates never land in the pyramid, not on a chute in the wind and not blown over the sand in a sandstorm
    for (let i = 0; i < 800; i++) { const sp = dropSpot(DROPS[i % 2], i % 3 ? 1 : -1, i % 5 === 0); if (inPyramid(sp.x, sp.z) || !urbanFree(sp.x, sp.z, 1)) return false; }
    DN.wsel = 'schnee'; DN.applySel(); DN.wx.s = 1; updateMood(0.05);   // „Schneesturm“ is a steady sandstorm in the desert
    const out = [];
    for (const [x, z, dir] of [[0, 17, -Math.PI / 2], [17, 0, Math.PI], [-17, 5, 0], [-10, -17, Math.PI / 2]]) {
      WX.dir = dir;   // the wind blows straight at the pyramid
      const c = spawnCrate(x, z, true, false, 'blau'); for (let i = 0; i < 200; i++) wxCrate(c, 0.1);
      const g = spawnCrate(x, z, true, false, 'gelb'); g.state = 'ground'; g.y = hgt(x, z) + 0.5; const g0 = { x: g.x, z: g.z };
      const was = state; state = 'play'; for (let i = 0; i < 300; i++) updateMood(0.05); state = was;
      out.push(!inPyramid(c.x, c.z) && !inPyramid(g.x, g.z) && urbanFree(g.x, g.z, 1) && Math.hypot(g.x - g0.x, g.z - g0.z) < 3.4);
      removeCrate(c); removeCrate(g);
    }
    // and in the open the storm really moves a crate
    WX.dir = 0; const f = spawnCrate(-30, -36, true, false, 'blau'); f.state = 'ground'; const fx = f.x;
    const was = state; state = 'play'; for (let i = 0; i < 300; i++) updateMood(0.05); state = was;
    const moved = f.x - fx > 1; removeCrate(f);
    DN.wsel = 'zufall'; DN.setWeather('klar', false); DN.wx.s = 0;
    return out.every(Boolean) && moved;
  }), 'Wüste: Kisten landen und verwehen nie in die Pyramide, der Sandsturm verweht sie ein Stück');
  check(await page.evaluate(() => {
    // the sandstorm comes with a warning: a light haze and wind first, the full storm about 8 s later
    DN.wsel = 'zufall'; const far0 = scene.fog.far; WX.sandStorm();
    const warn = DN.wx.want === 'sand' && DN.wx.storm && DN.wx.lvl < 0.5 && /Sandsturm/.test(document.querySelector('#toast') ? document.querySelector('#toast').textContent : 'Sandsturm');
    for (let i = 0; i < 100; i++) DN.roll(0.1, true);
    const full = DN.wx.lvl === 1;
    DN.wx.s = 1; updateMood(0.05);
    const look = scene.fog.far < far0 * 0.5 && WX.streakMesh.visible && WX.veils.some(v => v.m.visible) && WX.wind > 1;
    // the bots: shorter sight, patrols wait in cover
    const u = spawnUnit(0, 10, 30, 'kaempfer'); u.weapon = 'krachrohr'; u.role = 'kaempfer'; peaceT = 0; decide(u, aiParams(0));
    const cover = sandK() > 0.9 && (u.plan === 'cover' || u.plan === 'fight' || u.plan === 'defend');
    u.alive = false; scene.remove(u.bot.g); scene.remove(u.bot.blob); u.tag.el.remove(); units.splice(units.indexOf(u), 1);
    DN.setWeather('klar', false); DN.wx.s = 0; updateMood(0.05);
    return warn && full && look && cover && document.querySelector('#wxSeg [data-w="schnee"]').textContent === 'Sandsturm';
  }), 'Wüste: Sandsturm mit Vorwarnung, Sandschleier, kaum Sicht, KI sucht Deckung');
  await page.evaluate(() => pause(true));
  await page.goto(base + '?normal&karte=insel');
  await openPlay(page);
  await page.waitForSelector('#continueBtn', { state: 'visible' });
  check((await page.textContent('#continueInfo')).startsWith('Wüste · '), 'Spielstand merkt die Wüste');
  await Promise.all([page.waitForNavigation(), page.click('#continueBtn', { force: true })]);
  await page.waitForFunction(() => typeof state !== 'undefined' && state === 'pause', null, { timeout: 60000 }).catch(() => {});
  { const r = await page.evaluate(() => [MAP, state, units.length]); check(r[0] === 'wueste' && r[1] === 'pause' && r[2] >= 3, 'Weiterspielen lädt die Wüste und setzt fort (' + r.join(', ') + ')'); }
  await page.evaluate(() => { endGame(false, 'Test.'); });
  await page.goto(base + '?weihnachten&karte=wueste');
  await page.waitForSelector('#playBtn', { state: 'visible' });
  await startRound(page);
  await page.waitForTimeout(1200);
  check(await page.evaluate(() => XMAS && !XSNOW && !SNOW.on && MAP === 'wueste' && state === 'play' && !!URB.lights && URB.lights.count > 150 && crates.every(c => c.bow)
    && URB.camels.every(c => c.g.children.length > 9) && DN.kind === 'sand'), 'Weihnachtsedition: Wüste ohne Schnee, Lichterketten an Pyramide, Palmen und Obelisken, Geschenkkisten, Kamele mit Mützen');
  check(await page.evaluate(() => {
    // no loose coloured dots in the sandstorm: the Christmas lights fade into the haze with the pyramid, the pollen motes go
    const clear = URB.lights.material.color.getHex() === 0xffffff && motes.visible;
    DN.wsel = 'schnee'; DN.applySel(); DN.wx.s = 1; updateMood(0.05);
    const c = URB.lights.material.color, f = scene.fog.color, near = Math.abs(c.r - f.r) + Math.abs(c.g - f.g) + Math.abs(c.b - f.b) < 0.5;
    const storm = near && c.r < 0.95 && URB.lights.material.opacity < 0.3 && !motes.visible;
    DN.wsel = 'zufall'; DN.setWeather('klar', false); DN.wx.s = 0; updateMood(0.05);
    return clear && storm && URB.lights.material.color.getHex() === 0xffffff && URB.lights.material.opacity === 1 && motes.visible;
  }), 'Sandsturm: keine bunten Punkte, Lichterketten verschwinden im Dunst, keine Pollen');
  await page.evaluate(() => { endGame(false, 'Test.'); localStorage.setItem('kk-map', 'insel'); });
  }
  if (part(8)) {   // Weihnachtsmarkt
  console.log('Weihnachtsmarkt');
  await urbanMapChecks(page, 'weihnachtsmarkt', 'Weihnachtsmarkt', '?weihnachten');
  await animalChecks(page, 'Weihnachtsmarkt', ['taube']);
  await streetChecks(page, 'Weihnachtsmarkt');
  check(await page.evaluate(() => {
    // stalls are cover; crates land round the tree, never on it or on a stall roof; the Ferris wheel and carousel turn
    // outside the fence, visitors walk round it and are nobody's target
    for (let i = 0; i < 800; i++) { const sp = dropSpot(DROPS[i % 2], i % 3 ? 1 : -1, i % 5 === 0); if (!urbanFree(sp.x, sp.z, 1) || Math.hypot(sp.x, sp.z) < 3.5) return false; }
    const r0 = URB.wheel.rim.rotation.x, c0 = URB.carousel.rot.rotation.y, v0 = new THREE.Matrix4(); URB.visitors.body.getMatrixAt(0, v0);
    const p0 = new THREE.Vector3().setFromMatrixPosition(v0);
    for (let i = 0; i < 20; i++) updateMood(0.1);
    const v1 = new THREE.Matrix4(); URB.visitors.body.getMatrixAt(0, v1); const p1 = new THREE.Vector3().setFromMatrixPosition(v1);
    const cm = new THREE.Matrix4(); URB.wheel.cabins.getMatrixAt(3, cm); const e = cm.elements;   // a cabin hangs level: its up axis stays straight up
    const level = Math.abs(e[4]) < 0.01 && Math.abs(e[5] - 1) < 0.01 && Math.abs(e[6]) < 0.01;
    const outside = Math.abs(URB.wheel.g.position.x) > LIM + 5 && Math.abs(URB.carousel.g.position.x) > LIM + 5 && Math.max(Math.abs(p1.x), Math.abs(p1.z)) > LIM + 2;
    return URB.boxes.filter(b => b.k === 'stall').length === 16 && URB.boxes.filter(b => b.k === 'ginger').length === 2 && !urbanFree(0, 0)
      && URB.wheel.rim.rotation.x > r0 && URB.carousel.rot.rotation.y > c0 && p1.distanceTo(p0) > 0.1 && level && outside && URB.steam.length >= 4
      && XMAS && XSNOW && DN.kind === 'schnee' && !!URB.lights && URB.lights.count > 300 && units.every(u => Math.max(Math.abs(u.x), Math.abs(u.z)) < LIM + 1);
  }), 'Weihnachtsmarkt: Buden, Baum, Lebkuchenhäuser, Kisten um den Baum, Riesenrad mit waagerechten Gondeln, Karussell und Besucher hinter dem Zaun, Schnee');
  check(await page.evaluate(() => {
    // no light string hangs in the air: every bulb sits on the tree (inside its tiers), on a stall or gingerbread house, or on the carousel
    const tierR = y => { let r = 0; for (let i = 0; i < 5; i++) { const c = 2.4 + i * 1.75, t = (c + 1.3 - y) / 2.6; if (t >= 0 && t <= 1) r = Math.max(r, (3.3 - i * 0.58) * t); } return r; };
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), L = URB.lights, bad = [];
    for (let i = 0; i < L.count; i++) {
      L.getMatrixAt(i, m); p.setFromMatrixPosition(m); const r = Math.hypot(p.x, p.z);
      const onTree = r < 3.6 && r <= tierR(p.y - 0.32) + 0.05;
      const onBox = URB.boxes.some(b => b.k !== 'tree' && p.x > b.x0 - 1.1 && p.x < b.x1 + 1.1 && p.z > b.z0 - 1.1 && p.z < b.z1 + 1.1 && p.y < b.h + 2.2);
      const onRide = Math.abs(p.x) > LIM + 2;   // carousel and Ferris wheel behind the fence
      if (!onTree && !onBox && !onRide) bad.push(p.toArray().map(v => +v.toFixed(1)));
    }
    if (bad.length) console.log('frei hängende Lichter: ' + bad.length + ' z. B. ' + JSON.stringify(bad.slice(0, 3)));
    // the light strings over the square and the alleys: both ends on the tree top, a lantern post or a stall's eave
    const anchored = v => (Math.hypot(v.x, v.z) < 0.5 && v.y > 10) || URB.posts.some(q => Math.hypot(q.x - v.x, q.z - v.z) < 0.3 && Math.abs(q.top - v.y) < 0.3)
      || URB.stalls.some(t => Math.abs(t.x - v.x) < t.w / 2 + 0.6 && Math.abs(t.z - v.z) < t.d / 2 + 0.6 && Math.abs(t.eave - v.y) < 0.4);
    const loose = URB.strings.filter(q => !anchored(q.a) || !anchored(q.b));
    if (loose.length) console.log('lose Ketten: ' + JSON.stringify(loose.slice(0, 2)));
    return L.count > 300 && !bad.length && URB.strings.length >= 20 && !loose.length && URB.stringLights.count > 200 && URB.posts.length === 8 && !!URB.halo && !!URB.garland;
  }), 'Weihnachtsmarkt: keine Lichterkette hängt frei in der Luft (Spirale auf den Zweigen, Ketten an Buden, Baumspitze und Laternen)');
  check(await page.evaluate(() => {
    // the look after dusk: lanterns, stall interiors and windows glow, the halos appear; the round starts at dusk; snow heaps to look at, they slow nobody down
    // updateMood runs the market before the day/night step, so step first, then let the market read the new light
    DN.fixed = 0.42; DN.phase = 0.42; for (let i = 0; i < 4; i++) { DN.step(0.05); updateMood(0.05); } const dayOp = URB.halo.material.opacity;
    DN.fixed = 0.9; DN.phase = 0.9; for (let i = 0; i < 4; i++) { DN.step(0.05); updateMood(0.05); } const nightOp = URB.halo.material.opacity;
    // without a fixed test phase the market stays in the evening, whatever the game clock or the time-of-day setting says
    DN.fixed = null; const tod = DN.tod, gt = gameT; DN.tod = 'tag'; gameT = 200; for (let i = 0; i < 80; i++) DN.step(0.1);
    const evening = Math.abs(DN.phase - DN.EVENING) < 0.01 && DN.night > 0.3 && document.querySelector('#todSeg [data-t="tag"]').disabled;
    DN.tod = tod; gameT = gt;
    // snow over most of the square, but stones show in places
    const g = scene.children.find(o => o.material && o.material.map === TX.ground && o.geometry.attributes.color && o.geometry.attributes.position.count > 9000), P = g.geometry.attributes.position, C = g.geometry.attributes.color;
    let all = 0, white = 0, bare = 0; for (let i = 0; i < P.count; i++) if (Math.max(Math.abs(P.getX(i)), Math.abs(P.getZ(i))) < 42) { all++; const b = C.getZ(i); if (b > 0.7) white++; if (b < 0.72) bare++; }
    if (!(white / all > 0.5 && bare / all > 0.03)) console.log('Schneedecke: ' + (white / all).toFixed(2) + ' / ' + (bare / all).toFixed(2));
    return white / all > 0.5 && bare / all > 0.03 && dayOp < 0.05 && nightOp > 0.6 && evening && SNOW.domes.visible && SNOW.domes.count > 60 && !SNOW.drifts.length;
  }), 'Weihnachtsmarkt: immer Abend (Tageszeit nicht wählbar), Laternen und Fenster leuchten, Schneedecke mit durchscheinendem Pflaster, Schneehaufen bremsen nicht');
  await page.evaluate(() => pause(true));
  // outside the season: no map card, a saved round on the market is still played to the end (with a hint), a new game goes to the island
  await page.goto(base + '?normal&karte=insel');
  await openPlay(page);
  check(await page.evaluate(() => document.querySelector('#mapSeg [data-m="weihnachtsmarkt"]').hidden && !XMAS), 'Außerhalb der Weihnachtszeit: keine Kartenkarte für den Weihnachtsmarkt');
  await page.waitForSelector('#continueBtn', { state: 'visible' });
  check((await page.textContent('#continueInfo')).startsWith('Weihnachtsmarkt · '), 'Spielstand merkt den Weihnachtsmarkt');
  await Promise.all([page.waitForNavigation(), page.click('#continueBtn', { force: true })]);
  await page.waitForFunction(() => typeof state !== 'undefined' && state === 'pause', null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(1500);
  { const r = await page.evaluate(() => [MAP, state, units.length, MARKET_OFF, XMAS, document.querySelector('#toast') ? document.querySelector('#toast').textContent : '']);
    check(r[0] === 'weihnachtsmarkt' && r[1] === 'pause' && r[2] >= 3 && r[3] && r[4] && /nur in der Weihnachtszeit/.test(r[5]), 'Außerhalb der Saison: gespeicherte Runde auf dem Weihnachtsmarkt geht mit Hinweis weiter (' + r.slice(0, 4).join(', ') + ')'); }
  await page.evaluate(() => { endGame(false, 'Test.'); });
  await page.goto(base + '?normal');
  await page.waitForSelector('#playBtn', { state: 'visible' });
  check(await page.evaluate(() => MAP === 'insel'), 'Außerhalb der Saison ohne Spielstand: zurück auf der Insel');
  await page.evaluate(() => localStorage.setItem('kk-map', 'insel'));
  }
  if (part(7)) {   // Tippe zum Starten
  console.log('Tippe zum Starten');
  // the device resets the graphics chip: three rebuilds its shadow part, ours has to hook in again
  check(await page.evaluate(async () => {
    const gl = renderer.getContext(), x = gl.getExtension('WEBGL_lose_context'), until = async f => { for (let i = 0; i < 300 && !f(); i++) await new Promise(r => setTimeout(r, 100)); return f(); };
    x.loseContext(); const r = [await until(() => glLost)]; x.restoreContext(); r.push(await until(() => !glLost));
    const hold = window.kkWait; window.kkWait = true;
    try { SHADOW.reset(); const full = SHADOW.full; renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera); r.push(SHADOW.full === full + 1, !!sun.shadow.map.texture.isDepthTexture, SHADOW.bare, gl.getError() === 0); } finally { window.kkWait = hold; }
    return r.every(v => v === true) || JSON.stringify(r);
  }).then(r => r === true || (console.log('  ' + r), false)), 'Grafik-Neustart durch das Gerät: danach sind die Schatten wieder da');
  // the main page must be empty meanwhile: without a graphics card both share the processor, and on GitHub the start
  // screen then took more than 90 s. Not drawing is not enough: the snow in the Christmas menu alone keeps one core busy.
  await page.goto('about:blank');
  const strict = await browser.newContext({ viewport: { width: 640, height: 360 } });
  try {
    const p = await strict.newPage(); p.setDefaultTimeout(process.env.CI ? 90000 : 60000);
    p.on('pageerror', e => errors.push('Startbild: ' + e.message));
    // like the iPhone (Chrome keeps the permission when the page reloads, iOS does not): in every new page sound is
    // refused until a real click; a muted sound file may always play
    await p.addInitScript(() => {
      try { localStorage.setItem('kk-bgm', '1'); } catch (e) {}
      let real = false; window.addEventListener('click', e => { if (e.isTrusted) real = true; }, true);
      const C = window.AudioContext, play = HTMLMediaElement.prototype.play;
      window.AudioContext = class extends C {
        constructor(...a) { super(...a); this.free = real; if (!real) super.suspend(); }
        get state() { return this.free ? super.state : 'suspended'; }
        resume() { if (!real) return Promise.reject(new DOMException('no tap', 'NotAllowedError')); this.free = true; return super.resume(); }
      };
      window.__tries = [];
      HTMLMediaElement.prototype.play = function () { window.__tries.push(this.muted ? 'stumm' : 'hörbar'); return real || this.muted ? play.call(this) : Promise.reject(new DOMException('no tap', 'NotAllowedError')); };
    });
    await p.goto(base + '?normal&karte=insel');
    await p.waitForSelector('#tapStart', { state: 'visible' });
    // a touch that does not count as a tap must not be taken for one: neither the start screen nor the sound file react
    const early = await p.evaluate(async () => { window.dispatchEvent(new Event('touchend')); await new Promise(f => setTimeout(f, 300)); return [BGM.unlocked, state, document.documentElement.classList.contains('tap'), !AC || AC.state !== 'running', window.__tries.join('+'), window.kkWait === true]; });
    // asked with a muted file, iOS would say yes to anything (that was the bug)
    check(!early[0] && early[1] === 'menu' && early[2] && early[3] && early[4] === 'hörbar' && early[5] && !await p.isVisible('#playBtn'), 'Ladebild endet mit „Tippe zum Starten“, dahinter wird nichts gezeichnet, eine Berührung ohne echten Tipp gibt den Ton nicht frei (' + early.join() + ')');
    await p.mouse.click(320, 60);
    await p.waitForSelector('#playBtn', { state: 'visible' });
    check(await p.waitForFunction(() => AC && AC.state === 'running' && BGM.unlocked && music && /^menu/.test(music.playing || ''), null, { timeout: 15000 }).then(() => true, () => false), 'ein Tipp irgendwohin: Menü da, Titelmusik läuft, Musik im Hintergrund freigegeben');
    await p.goto(base + '?normal'); await p.waitForSelector('#tapStart', { state: 'visible' }); await p.click('#tapStart', { force: true });
    await p.waitForSelector('#playBtn', { state: 'visible' }); await p.click('#playBtn', { force: true }); await p.click('#mapSeg [data-m="gebirge"]', { force: true });
    await Promise.all([p.waitForNavigation(), p.click('#startBtn', { force: true })]);
    await p.waitForSelector('#tapStart', { state: 'visible' });
    const held = await p.evaluate(() => state === 'menu' && MAP === 'gebirge');
    await p.click('#tapStart', { force: true });
    check(held && await p.waitForFunction(() => state === 'play' && AC && AC.state === 'running' && music && /^ruhe/.test(music.playing || ''), null, { timeout: 15000 }).then(() => true, () => false), 'andere Karte: die Runde wartet auf den Tipp und beginnt dann gleich mit Musik');
    const said = await p.evaluate(async () => {   // the sentence in the settings after the app was in the background
      const w = BGM.wanted()[0]; BGM.allowInTests = false; await BGM.prepare(w, 12); BGM.sync();   // long enough not to be back at the start when the app returns
      const t0 = performance.now(); while (!(BGM.el.duration > 5 && BGM.el.currentTime > 0.2) && performance.now() - t0 < 20000) await new Promise(f => setTimeout(f, 50));   // a busy machine takes a while to load it
      const began = Math.round(performance.now() - t0) + ' ms bis zum Spielbeginn';
      const go = h => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); };
      go(true); await new Promise(f => setTimeout(f, 1900)); go(false); const good = localStorage.getItem('kk-bgm-last');
      BGM.el.play().catch(() => {}); go(true); await new Promise(f => setTimeout(f, 1600)); BGM.el.pause(); await new Promise(f => setTimeout(f, 100)); go(false); return [good, localStorage.getItem('kk-bgm-last'), began]; });
    const round = await p.evaluate(async () => {   // back at the same place after a whole round of the loop / really standing still
      const go = h => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); };
      const el = BGM.el, W = t => new Promise(f => setTimeout(f, t)), out = []; let pos = 1;
      if (el.paused) await el.play(); await W(200);
      Object.defineProperty(el, 'currentTime', { get: () => pos, configurable: true });
      for (const steps of [[2, 1], [1, 1]]) { localStorage.setItem('kk-bgm-last', 'x'); pos = 1; go(true); for (const x of steps) { await W(800); pos = x; el.dispatchEvent(new Event('timeupdate')); } go(false); out.push(localStorage.getItem('kk-bgm-last')); await W(100); }
      delete el.currentTime; return out; });
    check(/lief weiter/.test(round[0]) && /still, /.test(round[1]), 'eine volle Runde des Stücks gilt als weitergelaufen, Stillstand nicht (' + round.join(' / ') + ')');
    check(/lief weiter/.test(said[0]) && /still, /.test(said[1]), 'Einstellungen sagen, ob die Musik im Hintergrund weiterlief (' + said.join(' / ') + ')');
  } finally { await strict.close(); }
  }
  if (part(1)) {   // Petrols Anführer
  console.log('Petrols Anführer');
  await page.goto(base + '?normal&karte=insel');
  await openPlay(page); await startRound(page);
  check(await page.evaluate(() => {
    // easy: says beforehand what comes and from which side, and comes from there
    const said = [], t0 = toast, keep = [D, peaceT, waveNo]; toast = t => said.push(t); let good = 0;
    D = DIFFS.leicht; teams[1].chief = null;
    for (let i = 0; i < 6; i++) {
      peaceT = 20; const C = chief(); C.told = false; said.length = 0; chiefTick(); const side = /von links/.test(said[0]) ? 0 : /von rechts/.test(said[0]) ? 1 : -1;
      peaceT = 0; planWave(teams[1].wave); if (side === chiefSide(C.bx) && teams[1].wave.groups.length === 1 && teams[1].wave.groups[0].bx === C.bx && CHIEF_PLANS.leicht.includes(C.plan)) good++;
      for (const u of units) u.attacker = u.go = false; chiefPick();
    }
    [D, peaceT, waveNo] = keep; toast = t0; teams[1].wave = { phase: 'idle', t: 0, groups: [] }; teams[1].chief = null;
    return good === 6;
  }), 'Leicht: Rostkappe verrät Plan und Seite und kommt auch von dort');
  check(await page.evaluate(() => {
    // normal: never the same plan twice in a row, several different ones; without its tank the tank plan falls back to a shape that fits
    const keep = D; D = DIFFS.normal; teams[1].chief = null; const seen = []; for (let i = 0; i < 40; i++) { seen.push(chief().plan); chiefPick(); }
    const C = chief(); C.plan = 'panzer'; const without = chiefOrder().shape; const t = spawnUnit(1, 0, -40, 'fahrzeug', 'tank'); const withT = chiefOrder().shape;
    t.alive = false; scene.remove(t.bot.g); scene.remove(t.bot.blob); t.tag.el.remove(); units.splice(units.indexOf(t), 1);
    D = keep; teams[1].chief = null;
    return seen.every((p, i) => !i || p !== seen[i - 1]) && new Set(seen).size >= 5 && without === 'eine' && withT === 'zange';
  }), 'Normal: wechselnde Pläne, nie zweimal derselbe; ohne Panzer greift er passend an');
  check(await page.evaluate(() => {
    // hard: turrets are answered with the mortar, vehicles with the hunt, and what has failed is tried less often
    const keep = D; D = DIFFS.schwer; const made = [], n = {};
    const add = k => made.push(spawnUnit(0, 20 + made.length, 40, 'fahrzeug', k)), clear = () => { for (const u of made.splice(0)) { u.alive = false; scene.remove(u.bot.g); scene.remove(u.bot.blob); u.tag.el.remove(); units.splice(units.indexOf(u), 1); } };
    const count = (name, prep) => { n[name] = 0; for (let i = 0; i < 20; i++) { teams[1].chief = chiefNew(); prep && prep(teams[1].chief); chiefPick(); if (teams[1].chief.plan === name) n[name]++; } };
    add('turm'); add('turm'); add('turm'); count('moerser'); clear();
    add('tank'); add('buggy'); count('jagd'); clear();
    count('zange', C => { C.mem.zange = { n: 1, s: -2 }; }); const bad = n.zange; count('zange', C => { C.mem.zange = { n: 1, s: 2 }; });
    // the first waves are weaker than the fourth
    const w = waveNo; waveNo = 1; const a = chiefParams().jitter, l1 = chiefLimit(); waveNo = 4; const b = chiefParams().jitter, l4 = chiefLimit(); waveNo = w;
    D = keep; teams[1].chief = null; const all = n.moerser >= 18 && n.jagd >= 18 && n.zange > bad + 8 && a > b + 0.05 && b === DIFFS.schwer.jitter && l1 < 0.5 && l4 > 1;
    return all || JSON.stringify([n, bad, a, b, l1, l4]);
  }).then(r => r === true || (console.log('  ' + r), false)), 'Schwer: Mörser gegen Türme, Jagd auf Fahrzeuge, lernt aus den letzten Wellen, steigert sich bis Welle 4');
  check(await page.evaluate(() => {
    // the whistle: enough damage in one wave and the attackers go home; and everything survives saving
    const keep = [D, peaceT, waveT, waveNo, hqs[0].hp]; D = DIFFS.schwer; teams[1].chief = null; peaceT = 0; waveT = 100; waveNo = 1; chiefWaveStart();
    const W = teams[1].wave; planWave(W); for (const g of W.groups) launchGroup(W, g); const att = units.filter(u => u.attacker).length;
    hqs[0].hp = hqs[0].max * 0.8; chiefBack(W); const still = W.phase === 'attack'; hqs[0].hp = hqs[0].max * 0.5; chiefBack(W);
    const home = W.phase === 'done' && !units.some(u => u.attacker) && units.some(u => u.team === 1 && u.retreating);
    [D, peaceT, waveT, waveNo, hqs[0].hp] = keep; for (const u of units) u.retreating = false; teams[1].wave = { phase: 'idle', t: 0, groups: [] };
    const plan = chief().plan, pm = peaceMin; teams[1].chief.mem.zange = { n: 2, s: 3 }; peaceMin = 7; pause(true); const s = JSON.parse(localStorage.getItem('kk-save')); peaceMin = 5; restore(s);
    const back = teams[1].chief.plan === plan && teams[1].chief.mem.zange.s === 3 && peaceMin === 7; peaceMin = pm;
    return att >= 1 && still && home && back || JSON.stringify([att, still, home, back, peaceMin]);
  }).then(r => r === true || (console.log('  ' + r), false)), 'Rückzug nach genug Schaden; Anführer, Gedächtnis und Länge der Bauruhe überstehen das Speichern');
  }
  if (part(7)) {   // Vulkan
  console.log('Vulkan');
  await page.goto(base + '?normal');
  await page.waitForSelector('#playBtn', { state: 'visible' });
  await openPlay(page);
  await pickMap(page, 'vulkan');
  await page.waitForSelector('#startBtn', { state: 'visible' });
  check(await page.evaluate(() => MAP === 'vulkan' && localStorage.getItem('kk-map') === 'vulkan' && document.querySelector('#mapSeg [data-m="vulkan"]').getAttribute('aria-pressed') === 'true'), 'Kartenwahl: Vulkan gewählt und gemerkt');
  check(await page.evaluate(() => hgtRaw(30, 5) < -1.5 && hgtRaw(0, 9.5) < -1.5 && Math.abs(hgt(8, 9) - 0.38) < 0.05 && Math.abs(hgt(-8, -9) - 0.38) < 0.05 && hgt(9, 0) > 0.3 && hgtRaw(1.8, 0) > 4 && hgtRaw(0, 0) < hgtRaw(1.8, 0) - 1.5 && hgt(0, 44) < 1.5
    && onPlatform(-12, 0) && !onPlatform(0, 9) && obstacles.some(o => o.x === 0 && o.z === 0 && o.r > 3)),
    'Vulkan: Lavastrom, vier Brücken auf Laufhöhe, Insel mit Kegel und Krater');
  check(await page.evaluate(() => {
    const out = [];
    const run = (kind, team, x0, z0, x1, z1) => {
      const u = spawnUnit(team, x0, z0, 'kaempfer', kind); let i = 0, lava = 0, isl = false, minC = 99;
      for (; i < 6000; i++) {
        if (moveToward(u, x1, z1, 0.05, ALLY, 1.5)) break; resolve(u);
        const e = islandE(u.x, u.z); if (e < 0.9) isl = true; minC = Math.min(minC, Math.hypot(u.x, u.z));
        if (Math.abs(u.z) < BANK - 0.3 && e > 1.0 && !BRIDGES.some(b => Math.abs(u.x - b) < crossW(b) + 0.1)) lava++;
      }
      out.push(i < 6000 && isl && lava === 0 && minC > CRATER.r);
      u.alive = false; scene.remove(u.bot.g); scene.remove(u.bot.blob); u.tag.el.remove(); units.splice(units.indexOf(u), 1);
    };
    for (const kind of [undefined, 'tank']) {
      run(kind, 0, -5, 36, -5, -36); run(kind, 1, 5, -36, 5, 36);   // straight across, one lane each
      run(kind, 0, -25, 30, 25, -30);                               // diagonally, changing lanes on the island
      run(kind, 0, -11, 0.3, 11, 0.2);                              // across the island, around the crater
      run(kind, 0, -9, 2, 3, 40);                                   // from the island back to the bank
    }
    return out.every(Boolean);
  }), 'Wegfindung: Blechling und Panzer kommen über die Insel, um den Krater herum und nie durch die Lava');
  await startRound(page);
  await page.waitForTimeout(1500);
  check(await page.evaluate(() => state === 'play' && renderer.info.render.calls > 50 && !!window.volcano && crates.length >= 6
    && crates.every(c => onPlatform(c.x, c.z) && Math.hypot(c.x, c.z) > CRATER.r + 0.5)), 'Runde auf dem Vulkan läuft, Kisten liegen auf der Insel neben dem Krater');
  await groundChecks(page, 'Vulkan', [[9, 1.9, 27], [5, 0, 22]], [[8, 20, 2]], 1);
  await animalChecks(page, 'Vulkan', ['krebs', 'eidechse']);
  check(await page.evaluate(() => {
    const u = spawnUnit(0, 8, 9, 'kaempfer'), v = spawnUnit(0, 8, 30, 'kaempfer');
    volcano.erupt(8, 1);
    const closed = bridgeClosed(8, 1) && !bridgeClosed(-8, 1) && !bridgeClosed(8, -1), wp = volcanoWaypoint(v, 8, -30);
    let launched = 0; for (let i = 0; i < 240; i++) { volcano.step(0.05); launched = Math.max(launched, volcano.bombs.length); }
    const ok = closed && wp && wp.x === -8 && launched > 0 && (u.hp < u.maxHp || !u.alive) && v.hp === v.maxHp && volcano.E.phase === 0 && !bridgeClosed(8, 1);
    for (const w of [u, v]) if (w.alive) { w.alive = false; scene.remove(w.bot.g); scene.remove(w.bot.blob); w.tag.el.remove(); units.splice(units.indexOf(w), 1); }
    return ok;
  }), 'Ausbruch: Brücke wird gesperrt und umgangen, Lavabrocken treffen nur dort, danach ist sie wieder frei');
  await page.evaluate(() => pause(true));
  await page.goto(base + '?weihnachten&karte=vulkan');
  await page.waitForSelector('#playBtn', { state: 'visible' });
  await startRound(page);
  await page.waitForTimeout(1200);
  check(await page.evaluate(() => XMAS && VOLCANO && state === 'play' && units.filter(u => u.kind === 'bot').every(u => u.bot.costume) && crates.every(c => c.bow)), 'Weihnachtsedition auf dem Vulkan');
  await page.evaluate(() => { endGame(true, 'Test.'); localStorage.setItem('kk-map', 'insel'); });
  }

  // The multiplayer test starts its own PeerServer and three browser pages. It is slow and flaky on
  // CI machines without a GPU, so it only runs locally (CI sets CI=true); KK_MP_TEST=1 forces it.
  const runMp = ONLY_MP || process.env.KK_MP_TEST === '1' || (!process.env.CI && process.env.KK_MP_TEST !== '0');
  console.log(runMp ? 'Mehrspieler' : 'Mehrspieler: hier übersprungen (läuft nur lokal)');
  if (runMp) {
  await page.goto('about:blank');   // free the CPU: software rendering of several pages at once is slow
    // local signalling server instead of the public PeerJS cloud
    const { PeerServer } = require('peer');
    const pport = 9124 + PART, ps = PeerServer({ port: pport, host: '127.0.0.1', path: '/' });
    await new Promise(r => setTimeout(r, 500));
    // three game pages render at once without a GPU: plain graphics keep that fast enough to load in time
    const q = '?normal&grafik=schnell&peerserver=127.0.0.1:' + pport;
    // A browser of its own: the pages opened so far leave WebGL contexts behind, and Chromium drops the oldest
    // ones once there are too many. In a shared browser that can hit a multiplayer page in the middle of a round.
    // three pages share one browser and only one is in front: Chrome slows the others' timers down to about once a
    // minute after a few minutes in the background, and PeerJS sends through timers. A real player's page is in front.
    const mpBrowser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
      '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-features=IntensiveWakeUpThrottling'] });
    // Loading is slow here: the pages already open keep rendering in software and share one graphics process with
    // the page being loaded. Measured: 6 s for the first page, 31 s for the second, 126 s for the third.
    const mkPage = async (name, extra) => { const c = await mpBrowser.newContext({ viewport: { width: 640, height: 360 } }); const p = await c.newPage(); p.setDefaultTimeout(60000);
      p.on('pageerror', e => errors.push(name + ': ' + e.message)); await p.goto(base + q + (extra || ''), { waitUntil: 'domcontentloaded', timeout: 300000 }); await p.waitForSelector(extra && /raum=/.test(extra) ? '#netJoinBox' : '#playBtn', { state: 'visible', timeout: 300000 }); return p; };   // a join link opens the multiplayer screen straight away
    const host = await mkPage('Host');
    await host.evaluate(() => localStorage.setItem('kk-save', '{"format":1,"marker":"einzelspieler"}'));
    await host.click('#netBtn', { force: true }); await host.click('#netHostBtn', { force: true });
    await host.waitForFunction(() => /Warte/.test(document.querySelector('#netStatus').textContent));
    const code = await host.textContent('#netCode');
    check(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/.test(code), 'Raumcode gut lesbar, ohne 0/O/1/I/L: ' + code);
    check(await host.evaluate(c => { const t = netShareText(); return t.includes(c) && t.includes('?raum=' + c) && !!document.querySelector('#netShare') && !!document.querySelector('#netCopy'); }, code),
      'Teilen und Kopieren: Einladung mit Raumcode und Beitrittslink');
    // the host's app goes to the background (e.g. to share the code) and iOS drops the connection to the signalling
    // server: back in front, the host logs in again under the same id, the room stays and its clock stood still
    await host.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'));
      window.__ttl = NET.ttlLeft; try { NET.peer.socket._socket.close(); } catch (e) {} });
    await host.waitForTimeout(2500);
    await host.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    await host.waitForFunction(() => /wieder bereit/.test(document.querySelector('#netStatus').textContent) && NET.peer && NET.peer.open, null, { timeout: 20000 }).catch(() => {});
    { const r = await host.evaluate(c => ({ st: document.querySelector('#netStatus').textContent, open: !!(NET.peer && NET.peer.open), id: NET.peer && NET.peer.id, ttl: window.__ttl, left: NET.ttlEnd - Date.now(), resumes: NET.resumes }), code);
      check(/wieder bereit/.test(r.st) && r.open && r.id === 'kistenkrawall-' + code.replace('-', '') && r.ttl > 5 * 60000 && r.left > 5 * 60000 && r.resumes === 1,
        'App kurz im Hintergrund: Raum und Code bleiben, Host meldet sich neu an, „Raum ist wieder bereit“, Ablaufzeit steht still (' + JSON.stringify(r) + ')'); }
    const join = async (p, c) => { await p.click('#netBtn', { force: true }); await p.click('#netJoinBtn', { force: true }); await p.fill('#netCodeIn', c); await p.click('#netJoinGo', { force: true }); };
    const third = await mkPage('Dritter');
    await third.evaluate(() => document.querySelector('meta[name="kk-version"]').content = 'andere-version');
    await join(third, code);
    await third.waitForFunction(() => /Version/.test(document.querySelector('#netStatus').textContent)).catch(() => {});
    { const st = await third.textContent('#netStatus');
      const why = /aktualisier/.test(st) ? '' : ' (angezeigt: ' + st + '; ' + await third.evaluate(() => JSON.stringify({ peerOpen: !!(NET.peer && NET.peer.open), id: NET.peer && NET.peer.id, disc: !!(NET.peer && NET.peer.disconnected), conn: !!NET.conn, connOpen: !!(NET.conn && NET.conn.open), role: NET.role, stats: NET.stats })) + '; Host: ' + await host.evaluate(() => JSON.stringify({ peerOpen: !!(NET.peer && NET.peer.open), disc: !!(NET.peer && NET.peer.disconnected), id: NET.peer && NET.peer.id, stats: NET.stats })) + ')';
      check(/aktualisier/.test(st), 'andere Spielversion: Hinweis „bitte aktualisieren“' + why); }
    await third.evaluate(() => document.querySelector('meta[name="kk-version"]').content = 'aaa111');
    // the guest opens the shared link (…?raum=CODE) and joins without typing anything
    const guest = await mkPage('Gast', '&raum=' + code);
    // the guest page builds its world in software rendering next to two others: in a busy container its first
    // connection can take well over a minute, so wait longer here than elsewhere
    await host.waitForFunction(() => !document.querySelector('#netStartBtn').disabled, null, { timeout: 150000 }).catch(async e => {
      const d = p => p.evaluate(() => netDiagText().split('\n').slice(-16).join(' / ') + ' · ' + document.querySelector('#netStatus').textContent).catch(x => String(x));
      throw new Error('Gast kommt nicht in den Raum (Host: ' + await d(host) + ' | Gast: ' + await d(guest) + ')'); });
    check(await guest.evaluate(() => NET.role === 'guest' && NET.joined && !/raum=/.test(location.search)), 'Gast ist über den Beitrittslink dem Raum beigetreten');
    await host.waitForFunction(() => !!DIAG.kind, null, { timeout: 15000 }).catch(() => {});
    { const r = await host.evaluate(c => { netDiagRender(); const li = [...document.querySelectorAll('#netSteps li')].map(l => l.className === 'ok'); const t = netDiagText();
        return { li, kind: DIAG.kind, step4: document.querySelectorAll('#netSteps li')[3].textContent, clean: !t.includes(c) && !t.includes(c.replace('-', '')) && !/\b\d{1,3}(\.\d{1,3}){3}\b/.test(t), ice: DIAG.ice }; }, code);
      check(r.li[0] && r.li[1] && r.li[2] && r.li[3] && !r.li[4] && /direkt im WLAN|direkt übers Internet|über TURN/.test(r.step4) && r.clean,
        'Verbindungsdetails beim Host: Vermittlungsserver, Gegenüber, Verbindung und Art der Verbindung abgehakt, Protokoll ohne Raumcode und Adressen (' + JSON.stringify(r) + ')'); }
    // the guest's app goes to the background while waiting for the start and loses both connections: back in
    // front it knocks again at once with its token and is let in again
    await guest.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'));
      try { NET.peer.socket._socket.close(); } catch (e) {} netDebug.drop(); });
    await guest.waitForTimeout(2000);
    await guest.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    await guest.waitForFunction(() => NET.conn && NET.conn.open && /Verbunden/.test(document.querySelector('#netStatus').textContent), null, { timeout: 30000 }).catch(() => {});
    await host.waitForFunction(() => !document.querySelector('#netStartBtn').disabled, null, { timeout: 30000 }).catch(() => {});
    { const r = await guest.evaluate(() => ({ st: document.querySelector('#netStatus').textContent, open: !!(NET.conn && NET.conn.open), resumes: NET.resumes }));
      check(r.open && /Verbunden/.test(r.st) && r.resumes === 1 && await host.evaluate(() => NET.joined && !document.querySelector('#netStartBtn').disabled),
        'Gast kurz im Hintergrund vor dem Start: verbindet sich sofort neu und ist wieder im Raum (' + JSON.stringify(r) + ')'); }
    await third.fill('#netCodeIn', code); await third.click('#netJoinGo', { force: true });
    await third.waitForFunction(() => /voll/.test(document.querySelector('#netStatus').textContent)).catch(() => {});
    { const t = await third.textContent('#netStatus'); check(/voll/.test(t), 'ein weiterer Beitritt wird abgelehnt (' + t + ')'); }
    await third.context().close();
    await host.click('#netStartBtn', { force: true });
    await guest.waitForFunction(() => MP === 'guest' && player && player.team === 1 && units.length >= 6);
    check(await host.evaluate(() => MP === 'host' && player.team === 0 && player2 && player2.team === 1), 'Spiel läuft: Host spielt Orange, Gast Petrol');
    check(await host.evaluate(() => diagState().every(x => x.d)) && await guest.evaluate(() => diagState()[4].d && diagState()[2].d), 'Verbindungsdetails: alle fünf Schritte abgehakt, sobald das Spiel läuft');
    check(await host.evaluate(() => teams[1].wave.phase === 'idle' && aiParams(1) === ALLY), 'faire KI: beide Teams wie Mitstreiter, keine Petrol-Wellen');
    const z0 = await host.evaluate(() => player2.z);
    await guest.keyboard.down('w'); await guest.waitForTimeout(2500); await guest.keyboard.up('w');
    { const moved = await host.evaluate(z => Math.abs(player2.z - z) > 0.5, z0);
      const why = moved ? '' : ' (Host: ' + await host.evaluate(() => netDiagText().split('\n').slice(-12).join(' / ') + ' · state ' + state) + ' | Gast: ' + await guest.evaluate(() => netDiagText().split('\n').slice(-12).join(' / ') + ' · state ' + state + ' · focus ' + document.hasFocus()) + ')';
      check(moved, 'Eingaben des Gasts bewegen seinen Blechling beim Host' + why); }
    check(await guest.evaluate(() => crates.length > 0 && units.every(u => !u.alive || u.tx !== undefined)), 'Gast zeigt Blechlinge und Kisten des Hosts');
    await guest.evaluate(() => { netDebug.send({ t: 'in', mx: 9, mz: 0, a: null, f: true }); netDebug.send({ t: 'act', a: 'eval(1)' }); netDebug.send({ t: 'x', html: '<img src=x onerror=alert(1)>' }); netDebug.send('<b>hi</b>'); });
    await host.waitForTimeout(800);
    check(await host.evaluate(() => NET.stats.invalid >= 4 && MP === 'host'), 'ungültige Nachrichten werden verworfen');
    const t0 = await host.evaluate(() => gameT);
    await host.click('#pauseBtn', { force: true }); await guest.waitForTimeout(1000);
    check(await host.evaluate(t => MENU.overlay && state === 'play' && !document.querySelector('#panelPause').hidden && document.querySelector('#restartBtn').hidden && gameT > t, t0)
      && await guest.evaluate(() => state === 'play'), 'Pause im Mehrspieler ist nur eine Ebene: das Spiel läuft bei beiden weiter');
    await host.click('#pauseSetBtn', { force: true });
    check(await host.evaluate(() => !document.querySelector('#panelSettings').hidden && document.querySelector('#setBack').textContent === 'Zurück zur Pause'), 'Einstellungen aus der Mehrspieler-Pause');
    await host.click('#setBack', { force: true });
    await host.click('#resumeBtn', { force: true }); await guest.waitForTimeout(500);
    check(await host.evaluate(() => !MENU.overlay && document.querySelector('#menu').hidden && state === 'play'), 'Weiter schließt die Ebene');
    await guest.evaluate(() => netDebug.drop());
    await host.waitForFunction(() => !document.querySelector('#netOverlay').hidden, null, { timeout: 15000 }).catch(() => {});
    check(await host.evaluate(() => !document.querySelector('#netOverlay').hidden && state === 'pause'), 'Abbruch: pausiert und zeigt „Verbindung verloren“');
    await host.waitForFunction(() => document.querySelector('#netOverlay').hidden, null, { timeout: 30000 }).catch(() => {});
    { const back = await host.evaluate(() => document.querySelector('#netOverlay').hidden && NET.conn && NET.conn.open);
      const d = p => p.evaluate(() => netDiagText().split('\n').slice(-14).join(' / ')).catch(x => String(x));
      check(back, 'Gast verbindet sich von selbst wieder' + (back ? '' : ' (Host: ' + await d(host) + ' | Gast: ' + await d(guest) + ')')); }
    check(await host.evaluate(() => JSON.parse(localStorage.getItem('kk-save')).marker === 'einzelspieler'), 'Einzelspieler-Spielstand bleibt unberührt');
    await host.click('#pauseBtn', { force: true }).catch(() => {});
    await host.evaluate(() => toMenu());
    await guest.waitForFunction(() => MP === null, null, { timeout: 30000 }).catch(() => {});
    check(await guest.evaluate(() => MP === null && state === 'menu'), 'Host verlässt das Spiel: endet auch für den Gast');
    await host.evaluate(() => localStorage.removeItem('kk-save'));
    await mpBrowser.close();
  }

  if (part(4)) {   // Update-Hinweis
  console.log('Update-Hinweis');
  await page.goto(base);
  await page.waitForSelector('#playBtn', { state: 'visible' });
  check((await page.textContent('#verLine')) === 'Version vom 02.01.2026 · aaa111', 'Versionsanzeige im Startmenü');
  await page.mouse.click(8, 300);
  await page.waitForTimeout(1200);
  check(await page.evaluate(() => music && /^menu(_x)?$/.test(music.playing || '')), 'Musik: Titelthema im Menü');
  setVersion('bbb222');                       // "deploy" a new version
  await page.evaluate(() => window.kkCheckUpdate());
  await page.waitForSelector('#updBar', { state: 'visible', timeout: 60000 }).catch(() => {});
  check(await page.isVisible('#updBar'), 'Hinweis „Neue Version verfügbar“ erscheint im Menü');
  await startRound(page);
  await page.waitForTimeout(1000);
  check(!(await page.isVisible('#updBar')) && await page.isVisible('#updPill'), 'während der Runde nur das Abzeichen');
  await page.click('#pauseBtn', { force: true });
  await page.waitForTimeout(600);
  check(await page.isVisible('#updPauseBtn'), 'Aktualisieren-Knopf im Pausenmenü');
  await Promise.all([page.waitForNavigation(), page.click('#updPauseBtn', { force: true })]);
  await page.waitForSelector('#playBtn', { state: 'visible' });
  check((await page.textContent('#verLine')).endsWith('bbb222'), 'nach dem Aktualisieren läuft die neue Version');
  await page.waitForTimeout(3500);
  check(!(await page.isVisible('#updBar')), 'danach kein Hinweis mehr');
  }

  const errs = errors.filter(e => !/net::ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(e));
  check(errs.length === 0, 'keine JavaScript-Fehler' + (errs.length ? ': ' + errs.join(' | ') : ''));
  check(foreign.length === 0, 'keine Anfragen an fremde Server' + (foreign.length ? ': ' + foreign.join(', ') : ''));

  await browser.close();
  server.close();
  fs.rmSync(SERVE, { recursive: true, force: true });
  console.log(failed ? '\n' + failed + ' Prüfung(en) fehlgeschlagen' : '\nAlles in Ordnung');
  process.exit(failed ? 1 : 0);
}

main().catch(e => { console.log('  FAIL Test abgebrochen: ' + String(e.message || e).split('\n').slice(0, 6).join(' / ')); console.log('\nTest fehlgeschlagen'); process.exit(1); });
