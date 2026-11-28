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

  const paths = ['/', '/posts/', '/learning/', '/incidents/', '/projects/', '/events/', '/members/', '/communities/', '/about/', '/contribute/'];
  for (const path of paths) {
    const loaded = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error(`Timed out loading ${path}`)), 30000);
      events.set('Page.loadEventFired', () => { clearTimeout(timeout); resolve(); });
    });
    const navigation = await command('Page.navigate', { url: new URL(path, base).href });
    if (navigation.errorText) throw new Error(`Could not load ${path}: ${navigation.errorText}`);
    await loaded;
    if (path === '/posts/' || path === '/incidents/') {
      const link = await command('Runtime.evaluate', {
        returnByValue: true,
        expression: `document.querySelector('main a[href^="${path}"]')?.getAttribute('href')`,
      });
      if (!link.result.value) throw new Error(`No detail page found on ${path}`);
      paths.push(link.result.value);
    }
    for (const width of [320, 390, 768, 1280]) {
      await command('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false });
      for (const scale of [100, 200]) {
        for (const theme of ['light', 'dark']) {
          const result = await command('Runtime.evaluate', {
            awaitPromise: true,
            returnByValue: true,
            expression: `(async () => {
              document.documentElement.style.fontSize = '${scale}%';
              document.documentElement.dataset.theme = '${theme}';
              await document.fonts.ready;
              const root = document.documentElement;
              const check = () => {
                if (root.scrollWidth > root.clientWidth + 1) {
                  const overflow = [...document.querySelectorAll('body *')].filter(el => {
                    const rect = el.getBoundingClientRect();
                    const style = getComputedStyle(el);
                    return style.position !== 'fixed' && (rect.right > root.clientWidth + 1 || (el.scrollWidth > el.clientWidth + 1 && style.overflowX === 'visible'));
                  }).slice(-10).map(el => el.tagName + '.' + el.className + ' (' + Math.round(el.getBoundingClientRect().right) + ', ' + el.scrollWidth + '/' + el.clientWidth + ')');
                  throw new Error('Horizontal overflow: ' + root.scrollWidth + ' > ' + root.clientWidth + ': ' + overflow.join(', '));
                }
                const hero = document.querySelector('main h1');
                if (hero.scrollWidth > hero.clientWidth + 1) throw new Error('Main heading is clipped');
              };
              check();
              for (const copy of document.querySelectorAll('main .body-copy, main .reading-copy')) {
                const style = getComputedStyle(copy);
                const fontSize = parseFloat(style.fontSize);
                if (fontSize < 16 * ${scale} / 100 || parseFloat(style.lineHeight) / fontSize < 1.5) {
                  throw new Error('Body copy is too small or tightly spaced: ' + copy.className);
                }
              }
              const past = document.querySelector('[data-past-events] .card');
              if (past) {
                await new Promise(resolve => setTimeout(resolve, 350));
                for (let el = past; el; el = el.parentElement) {
                  if (Number(getComputedStyle(el).opacity) < 1) throw new Error('Past events are faded');
                }
                const luminance = color => {
                  const channels = color.match(/[\\d.]+/g).slice(0, 3).map(Number).map(value => {
                    value /= 255;
                    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
                  });
                  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
                };
                const foreground = luminance(getComputedStyle(past.querySelector('p')).color);
                const background = luminance(getComputedStyle(past).backgroundColor);
                const contrast = (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
                if (contrast < 4.5) throw new Error('Past event title contrast is ' + contrast.toFixed(2) + ': ' + getComputedStyle(past.querySelector('p')).color + ' on ' + getComputedStyle(past).backgroundColor);
              }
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
            throw new Error(`${path} at ${width}px, ${scale}% and ${theme}: ${result.exceptionDetails.exception?.description ?? result.exceptionDetails.text}`);
          }
          console.log(`PASS ${path} ${width}px ${scale}% ${theme}`);
        }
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
