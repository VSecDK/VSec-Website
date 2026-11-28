import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = new URL(process.env.REFLOW_BASE_URL ?? 'http://127.0.0.1:4321');
if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname) || !['http:', 'https:'].includes(base.protocol)) {
  throw new Error('REFLOW_BASE_URL must point to a local HTTP server');
}

const browser = [
  process.env.BROWSER_PATH,
  process.platform === 'win32' && join(process.env.PROGRAMFILES ?? '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  process.platform === 'win32' && join(process.env['PROGRAMFILES(X86)'] ?? '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  process.platform === 'darwin' && '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
].find(path => path && existsSync(path));
if (!browser) throw new Error('Chrome, Chromium or Edge not found; set BROWSER_PATH to its executable');
if (!globalThis.WebSocket) throw new Error('This check requires Node.js 22 or newer');

const profile = await mkdtemp(join(tmpdir(), 'vsec-reflow-'));
const child = spawn(browser, [
  '--headless=new', '--disable-gpu', '--disable-extensions',
  '--disable-background-networking', '--no-first-run', '--no-default-browser-check',
  '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0',
  `--user-data-dir=${profile}`, 'about:blank',
], { stdio: 'ignore' });
let spawnError;
child.on('error', error => { spawnError = error; });
let socket;

try {
  let port;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (spawnError) throw spawnError;
    if (child.exitCode !== null) throw new Error(`Browser exited with code ${child.exitCode}`);
    try {
      port = Number((await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]);
      break;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
  if (!port) throw new Error('Browser debugging endpoint did not start');
  const response = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' });
  if (!response.ok) throw new Error(`Could not create browser page: ${response.status}`);
  const target = await response.json();
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });

  let nextId = 0;
  const pending = new Map();
  const events = new Map();
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      message.error ? reject(new Error(message.error.message)) : resolve(message.result);
    } else if (events.has(message.method)) {
      events.get(message.method)();
      events.delete(message.method);
    }
  });
  function command(method, params = {}) {
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }
  await command('Page.enable');
  await command('Runtime.enable');

  for (const path of ['/', '/about/']) {
    const loaded = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error(`Timed out loading ${path}`)), 30000);
      events.set('Page.loadEventFired', () => { clearTimeout(timeout); resolve(); });
    });
    const navigation = await command('Page.navigate', { url: new URL(path, base).href });
    if (navigation.errorText) throw new Error(`Could not load ${path}: ${navigation.errorText}`);
    await loaded;
    for (const width of [320, 390, 768, 1280]) {
      await command('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false });
      for (const scale of [100, 200]) {
        const result = await command('Runtime.evaluate', {
          awaitPromise: true,
          returnByValue: true,
          expression: `(async () => {
            document.documentElement.style.fontSize = '${scale}%';
            await document.fonts.ready;
            const root = document.documentElement;
            const check = () => {
              if (root.scrollWidth > root.clientWidth + 1) {
                throw new Error('Horizontal overflow: ' + root.scrollWidth + ' > ' + root.clientWidth);
              }
              const hero = document.querySelector('main h1');
              if (hero.scrollWidth > hero.clientWidth + 1) throw new Error('Main heading is clipped');
            };
            check();
            document.querySelectorAll('[data-member-dot]').forEach(dot => { dot.click(); check(); });
            const toggle = document.querySelector('#nav-toggle');
            if (getComputedStyle(toggle).display !== 'none') {
              toggle.click();
              check();
              if (toggle.getAttribute('aria-expanded') !== 'true') throw new Error('Menu did not open');
              document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
              if (toggle.getAttribute('aria-expanded') !== 'false' || document.activeElement !== toggle) {
                throw new Error('Menu did not close or restore focus');
              }
            }
            return true;
          })()`,
        });
        if (result.exceptionDetails) {
          throw new Error(`${path} at ${width}px and ${scale}%: ${result.exceptionDetails.exception?.description ?? result.exceptionDetails.text}`);
        }
        console.log(`PASS ${path} ${width}px ${scale}%`);
      }
    }
  }
} finally {
  socket?.close();
  if (child.pid && child.exitCode === null && child.signalCode === null) {
    child.kill();
    await new Promise(resolve => child.once('exit', resolve));
  }
  await rm(profile, { recursive: true, force: true });
}
