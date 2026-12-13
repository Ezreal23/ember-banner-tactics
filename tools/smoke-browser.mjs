// Ember Banner — browser smoke test.
// Loads the real game (no ?shot=) in headless Chrome, plays a few
// inputs through the actual DOM handlers — click a blue tile to move,
// Space to wait, Q for ability targeting, Esc to cancel — and asserts
// the turn engine advanced with no page exceptions.
// Run: node tools/smoke-browser.mjs
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const debugPort = 9339;

const chrome = spawn(process.env.CHROME || '/opt/meta-chromium/chrome', [
  '--headless=new', '--disable-gpu', '--no-sandbox',
  '--hatch-webgl-allowed-domains-file=/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt',
  '--hatch-webgl-allowed-domains-sha256=8097045f0459c96c4cdc76e3a1af4e0f43f640b4b59c43d6db35e3641c0264c6',
  '--remote-debugging-port=' + debugPort,
  '--window-size=1200,750', '--hide-scrollbars',
  '--force-device-scale-factor=1',
  '--user-data-dir=/tmp/ember-banner-smoke',
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function pageSocketUrl() {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const response = await fetch('http://127.0.0.1:' + debugPort + '/json/list');
      const page = (await response.json()).find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* still starting */ }
    await sleep(250);
  }
  throw new Error('Chrome DevTools endpoint never came up');
}

async function main() {
  const socket = new WebSocket(await pageSocketUrl());
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let nextId = 1;
  const pending = new Map();
  const exceptions = [];
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') {
      exceptions.push(message.params.exceptionDetails.text);
    }
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(JSON.stringify(message.error)));
      else resolve(message.result);
    }
  });
  const send = (method, params) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params: params || {} }));
  });
  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate',
      { expression, returnByValue: true });
    if (result.exceptionDetails) {
      throw new Error('evaluate failed: ' + expression);
    }
    return result.result.value;
  };
  const waitFor = async (expression, label) => {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (await evaluate(expression)) return;
      await sleep(150);
    }
    throw new Error('timed out waiting for: ' + label);
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1200, height: 750, deviceScaleFactor: 1, mobile: false,
  });
  const url = pathToFileURL(join(root, 'game/index.html'));
  url.search = '?seed=20261213';
  await send('Page.navigate', { url: url.href });

  await waitFor('!!window.__ember', 'game boot');
  await waitFor("window.__ember.state.phase === 'player'", 'first hero turn');
  const firstHero = await evaluate(
    'window.EB.activeUnit(window.__ember.state).name');
  console.log('first hero to act:', firstHero);

  // Click a reachable blue tile two steps away: the hero should move
  // and the mode should flip to attack.
  const target = await evaluate(`(() => {
    const view = window.__ember;
    const active = window.EB.activeUnit(view.state);
    const options = [...view.reach.values()]
      .filter((n) => n.cost >= 2)
      .sort((a, b) => b.cost - a.cost);
    return options.length ? { x: options[0].x, y: options[0].y,
      fromX: active.x, fromY: active.y } : null;
  })()`);
  if (!target) throw new Error('no reachable tile to click');
  await evaluate(`(() => {
    const canvas = document.getElementById('game');
    const rect = canvas.getBoundingClientRect();
    const clientX = rect.left + (24 + ${target.x} * 70 + 35) / 1200 * rect.width;
    const clientY = rect.top + (118 + ${target.y} * 70 + 35) / 750 * rect.height;
    canvas.dispatchEvent(new MouseEvent('mousemove',
      { clientX, clientY, bubbles: true }));
    canvas.dispatchEvent(new MouseEvent('click',
      { clientX, clientY, bubbles: true }));
  })()`);
  await waitFor("window.__ember.mode === 'attack'", 'move then attack mode');
  const movedTo = await evaluate(`(() => {
    const active = window.EB.activeUnit(window.__ember.state);
    return active.x + ',' + active.y;
  })()`);
  console.log('moved to', movedTo, '(clicked ' + target.x + ',' + target.y + ')');
  if (movedTo !== target.x + ',' + target.y) {
    throw new Error('hero did not end on the clicked tile');
  }

  // Space waits; enemy turns should run and hand back to a hero.
  const turnPosBefore = await evaluate('window.__ember.state.turnPos');
  await evaluate(
    "document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }))");
  await waitFor(
    "window.__ember.state.phase === 'player' && " +
    'window.__ember.state.turnPos !== ' + turnPosBefore + ' && ' +
    'window.__ember.reach !== null',
    'turn handed to next hero');
  console.log('next hero:', await evaluate(
    'window.EB.activeUnit(window.__ember.state).name'),
    '· round', await evaluate('window.__ember.state.round'));

  // Q enters ability targeting, Esc cancels it.
  await evaluate(
    "document.dispatchEvent(new KeyboardEvent('keydown', { key: 'q' }))");
  await waitFor("window.__ember.mode === 'ability'", 'ability mode');
  await evaluate(
    "document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))");
  await waitFor("window.__ember.mode !== 'ability'", 'ability cancelled');
  console.log('ability targeting toggles cleanly');

  if (exceptions.length) {
    throw new Error('page exceptions: ' + exceptions.join('; '));
  }
  console.log('smoke test passed, no page exceptions');
  socket.close();
}

main()
  .then(() => chrome.kill())
  .catch((error) => {
    console.error(error);
    chrome.kill();
    process.exit(1);
  });
