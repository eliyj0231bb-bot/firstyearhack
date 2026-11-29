// Exercises the real scene and driving code in an isolated Chromium profile.
// Test hooks are injected into the served copy; production HTML stays unchanged.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const app = join(root, 'city-viewer'), vendor = join(root, 'desktop/node_modules');
assert.ok(existsSync(join(vendor, 'three/build/three.module.js')), 'Run npm --prefix desktop ci first');
const candidates = process.env.CITY_BROWSER ? [process.env.CITY_BROWSER] : [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];
const executable = candidates.find(existsSync);
assert.ok(executable, 'Install Chromium/Edge/Chrome or set CITY_BROWSER to its executable path');
const marker = 'setupMenus();\nbootstrap()';
const source = readFileSync(join(app, 'index.html'), 'utf8').replaceAll('\r\n', '\n');
assert.equal(source.split(marker).length, 2, 'Unique bootstrap marker for test hooks');
const html = source
  .replaceAll('https://cdn.jsdelivr.net/npm/three@0.160.0/', '/vendor/three/')
  .replaceAll('https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/', '/vendor/qrcode-generator/')
  .replace('value="low" data-i18n="qLow"', 'value="low" selected data-i18n="qLow"')
  .replace('value="mid" selected data-i18n="qMid"', 'value="mid" data-i18n="qMid"')
  .replace(marker, readFileSync(join(app, 'tools/browser-scenario.js'), 'utf8') + '\n' + marker);
const types = { '.js':'text/javascript', '.png':'image/png', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.css':'text/css' };
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/') return res.writeHead(200, {'content-type':'text/html; charset=utf-8'}).end(html);
  // Phone pairing is intentionally absent from this isolated rendering test.
  if (url.pathname.startsWith('/api/')) return res.writeHead(404).end('{}');
  const isVendor = url.pathname.startsWith('/vendor/'), base = isVendor ? vendor : app;
  let path;
  try { path = resolve(base, decodeURIComponent(url.pathname).slice(isVendor ? 8 : 1)); }
  catch { return res.writeHead(400).end(); }
  const rel = relative(base, path);
  if (rel.startsWith('..') || isAbsolute(rel)) return res.writeHead(403).end();
  const stream = createReadStream(path);
  stream.on('error', () => { if (!res.headersSent) res.writeHead(404); res.end(); });
  stream.on('open', () => { res.writeHead(200, {'content-type':types[extname(path)] ?? 'application/octet-stream'}); stream.pipe(res); });
});

let proc, ws, cdp, launchError;
const pending = new Map(), errors = [];
const profile = mkdtempSync(join(tmpdir(), 'strand-browser-qa-'));
try {
  await new Promise((done, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', done); });
  const origin = `http://127.0.0.1:${server.address().port}`;
  proc = spawn(executable, ['--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--no-first-run', '--remote-debugging-port=0', '--window-size=1000,650',
    '--user-data-dir=' + profile, 'about:blank'], { windowsHide:true, stdio:'ignore' });
  proc.on('error', error => { launchError = error; });
  let port;
  for (let i = 0; i < 100 && !port; i++) {
    if (launchError) throw launchError;
    if (proc.exitCode !== null) throw Error(`Browser exited (${proc.exitCode}) before opening a debug endpoint`);
    try { port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split(/\r?\n/)[0]; } catch {}
    if (!port) await delay(200);
  }
  assert.ok(port, 'Browser debug endpoint opened');
  const pages = await fetch(`http://127.0.0.1:${port}/json/list`, {signal:AbortSignal.timeout(10000)}).then(r => r.json());
  ws = new WebSocket(pages.find(p => p.type === 'page').webSocketDebuggerUrl);
  await new Promise((done, reject) => { ws.onopen = done; ws.onerror = reject; });
  let nextId = 0;
  ws.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    if (pending.has(message.id)) {
      const {done, reject, timer} = pending.get(message.id);
      pending.delete(message.id); clearTimeout(timer);
      message.error ? reject(Error(message.error.message)) : done(message.result);
    }
  };
  cdp = (method, params = {}) => new Promise((done, reject) => {
    const id = ++nextId;
    const timer = setTimeout(() => { pending.delete(id); reject(Error(`Timed out: ${method}`)); }, 180000);
    pending.set(id, {done, reject, timer}); ws.send(JSON.stringify({id, method, params}));
  });
  const evaluate = async expression => {
    const result = await cdp('Runtime.evaluate', {expression, returnByValue:true, awaitPromise:true});
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  await cdp('Runtime.enable');
  await cdp('Page.navigate', {url:origin + '/?play=sightseeing&at=51.50962,-0.11759'});
  console.log('Loading the city in Chromium…');
  let ready = false;
  for (let i = 0; i < 240 && !ready; i++) {
    ready = await evaluate("Boolean(window.CityWorld && window.checkTourFlow && document.getElementById('loading').hidden)");
    assert.deepEqual(errors, [], 'No startup exceptions');
    if (!ready) await delay(500);
  }
  assert.ok(ready, 'City finished loading');
  const presets = await evaluate('window.checkPresetRoutes()');
  assert.ok(presets.oldButtonGone && presets.routes.length===3, JSON.stringify(presets));
  for(const route of presets.routes)
    assert.ok(route.span>=route.requiredSpan && route.points===route.expectedPoints && route.saved && route.groundStart && route.groundFinish
      && route.cruiseFinished && route.cruiseFrames<50000
      && !route.startBlocked && !route.finishBlocked, JSON.stringify(route));
  console.log('Long sightseeing routes:', presets);
  const longRoute = await evaluate('window.captureLongRouteQA()');
  const longRouteShot = await cdp('Page.captureScreenshot', {format:'png'});
  writeFileSync(join(profile, 'tour-thames.png'), Buffer.from(longRouteShot.data, 'base64'));
  console.log('Long route render:', longRoute, join(profile, 'tour-thames.png'));
  console.log('Checking auto cruise and keyboard driving beyond the finish…');
  const cruise = await evaluate('window.prepareCruiseCheck()');
  assert.ok(cruise.finished && cruise.speed === 0, JSON.stringify(cruise));
  await cdp('Input.dispatchKeyEvent', {type:'keyDown', key:'w', code:'KeyW', windowsVirtualKeyCode:87});
  const drive = await evaluate('window.checkDriveBeyondFinish()');
  await cdp('Input.dispatchKeyEvent', {type:'keyUp', key:'w', code:'KeyW', windowsVirtualKeyCode:87});
  assert.ok(drive.keyReceived && drive.exited && drive.distance > 80 && drive.speed > 3 && drive.ground > 7 && !drive.building, JSON.stringify(drive));
  assert.ok(drive.rasterFringe.mask > 127 && drive.rasterFringe.footprints === 0 && !drive.rasterFringe.blocked,
    'The raster fringe outside the bridge-underpass building is not a wall');
  console.log('Auto cruise / W / BFI crossing:', {cruise, drive});
  const result = await evaluate('window.checkTourFlow()');
  assert.ok(result.highTransparency && result.dialogGone && result.guideCount > 20 && result.runs.length === 6);
  for (const run of result.runs) {
    assert.ok(run.joined && run.exited && run.maxHop < .3, JSON.stringify(run));
    assert.ok(run.near > result.ghost && run.near < .23);
  }
  assert.ok(result.afterFade < result.beforeFade - .08);
  console.log('Bridge / vehicle handoff / blocked exit:', result);
  await evaluate('window.captureBridgeQA()');
  const shot = await cdp('Page.captureScreenshot', {format:'png'});
  writeFileSync(join(profile, 'bridge.png'), Buffer.from(shot.data, 'base64'));
  const court = await evaluate('window.captureCourtQA()');
  assert.ok(court.parts > 0 && court.triangles > 1000, JSON.stringify(court));
  const courtShot = await cdp('Page.captureScreenshot', {format:'png'});
  writeFileSync(join(profile, 'court.png'), Buffer.from(courtShot.data, 'base64'));
  console.log('Court render:', court, join(profile, 'court.png'));
  const bush = await evaluate('window.captureBushQA()');
  assert.ok(bush.parts > 0 && bush.triangles > 1000, JSON.stringify(bush));
  const bushShot = await cdp('Page.captureScreenshot', {format:'png'});
  writeFileSync(join(profile, 'bush.png'), Buffer.from(bushShot.data, 'base64'));
  console.log('Bush House render:', bush, join(profile, 'bush.png'));
  const stMary = await evaluate('window.captureStMaryQA()');
  assert.ok(stMary.present && stMary.legacyHidden && stMary.footprintBlocked && stMary.parts > 0, JSON.stringify(stMary));
  const stMaryShot = await cdp('Page.captureScreenshot', {format:'png'});
  writeFileSync(join(profile, 'st-mary.png'), Buffer.from(stMaryShot.data, 'base64'));
  console.log('St Mary le Strand render:', stMary, join(profile, 'st-mary.png'));
  for(const view of [1,2]){
    const side = await evaluate(`window.captureStMaryQA(${view})`);
    assert.ok(side.present && side.legacyHidden && side.footprintBlocked && side.triangles>stMary.triangles*.9,
      JSON.stringify(side));
    const sideShot = await cdp('Page.captureScreenshot', {format:'png'});
    writeFileSync(join(profile, `st-mary-side-${view}.png`), Buffer.from(sideShot.data, 'base64'));
    console.log('St Mary side render:', side, join(profile, `st-mary-side-${view}.png`));
  }
  for (let view=0;view<6;view++) {
    const somerset = await evaluate(`window.captureSomersetQA(${view})`);
    assert.ok(somerset.present && somerset.wingStyled && somerset.westStyled && somerset.wingBays===6
      && somerset.parts > 0, JSON.stringify(somerset));
    const somersetShot = await cdp('Page.captureScreenshot', {format:'png'});
    writeFileSync(join(profile, `somerset-${view}.png`), Buffer.from(somersetShot.data, 'base64'));
    console.log('Somerset House render:', somerset, join(profile, `somerset-${view}.png`));
  }
  const passage = await evaluate('window.checkSomersetPassage()');
  assert.ok(passage.present && passage.center.every(p=>!p.building&&!p.pedHit&&!p.carBlocked)
    && passage.flanks.every(p=>p.building) && passage.piers.every(p=>p.pedHit)
    && passage.arches.every(p=>!p.building&&!p.pedHit&&!p.carBlocked)
    && passage.blindArches.every(p=>p.building&&p.carBlocked)
    && passage.aisles.every(p=>!p.building&&!p.carBlocked)
    && passage.innerColumns.every(p=>p.blocked)
    && passage.drive.end.depth<-24 && passage.drive.maxLateral<1.5, JSON.stringify(passage));
  console.log('Somerset passage:', passage);
  const interior = await evaluate('window.captureSomersetInteriorQA()');
  assert.ok(!interior.building&&!interior.carBlocked, JSON.stringify(interior));
  const interiorShot = await cdp('Page.captureScreenshot', {format:'png'});
  writeFileSync(join(profile, 'somerset-interior.png'), Buffer.from(interiorShot.data, 'base64'));
  console.log('Somerset interior:', interior, join(profile, 'somerset-interior.png'));
  const vault = await evaluate('window.captureSomersetInteriorQA(1)');
  const vaultShot = await cdp('Page.captureScreenshot', {format:'png'});
  writeFileSync(join(profile, 'somerset-vault.png'), Buffer.from(vaultShot.data, 'base64'));
  console.log('Somerset vault:', vault, join(profile, 'somerset-vault.png'));
  const wall = await evaluate('window.captureSomersetInteriorQA(2)');
  const wallShot = await cdp('Page.captureScreenshot', {format:'png'});
  writeFileSync(join(profile, 'somerset-wall.png'), Buffer.from(wallShot.data, 'base64'));
  console.log('Somerset wall:', wall, join(profile, 'somerset-wall.png'));
  assert.deepEqual(errors, [], 'No renderer exceptions');
  console.log('Browser regression passed. Screenshot:', join(profile, 'bridge.png'));
} finally {
  if (ws?.readyState === WebSocket.OPEN) { try { await cdp('Browser.close'); } catch {} }
  ws?.close();
  for (const request of pending.values()) clearTimeout(request.timer);
  proc?.kill();
  server.closeAllConnections(); server.close();
}
