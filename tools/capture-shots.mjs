// Ember Banner — screenshot capture via headless Chrome DevTools.
// Renders each ?shot= scene at exactly 1200x750 and writes JPEGs into
// screenshots/, stepping quality down if a frame would exceed the
// competition's 256 KiB per-image cap.
// Run: node tools/capture-shots.mjs
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));
const chromePath = process.env.CHROME || '/opt/meta-chromium/chrome';
const debugPort = 9337;
const maxBytes = 256 * 1024;

const chrome = spawn(chromePath, [
  '--headless=new',
  '--disable-gpu',
  '--no-sandbox',
  // This VM's Chromium refuses to start without its WebGL domain policy.
  '--hatch-webgl-allowed-domains-file=/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt',
  '--hatch-webgl-allowed-domains-sha256=8097045f0459c96c4cdc76e3a1af4e0f43f640b4b59c43d6db35e3641c0264c6',
  '--hide-scrollbars',
  '--force-device-scale-factor=1',
  '--window-size=1200,750',
  '--remote-debugging-port=' + debugPort,
  '--user-data-dir=/tmp/ember-banner-chrome',
  'about:blank',
], { stdio: 'ignore' });

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pageSocketUrl() {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const response = await fetch(
        'http://127.0.0.1:' + debugPort + '/json/list');
      const targets = await response.json();
      const page = targets.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      // Chrome is still starting.
    }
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
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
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

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1200, height: 750, deviceScaleFactor: 1, mobile: false,
  });

  mkdirSync(join(root, 'screenshots'), { recursive: true });
  const indexUrl = pathToFileURL(join(root, 'game/index.html')).href;

  for (const shot of shots) {
    await send('Page.navigate', { url: indexUrl + shot.query });
    let ready = false;
    for (let attempt = 0; attempt < 80 && !ready; attempt++) {
      await sleep(150);
      const result = await send('Runtime.evaluate', {
        expression: 'window.__shotReady === true', returnByValue: true,
      });
      ready = result.result.value === true;
    }
    if (!ready) throw new Error('shot never became ready: ' + shot.name);
    await sleep(350); // let a few frames paint at the frozen time

    let image = null;
    for (const quality of [90, 82, 74, 64]) {
      const capture = await send('Page.captureScreenshot', {
        format: 'jpeg', quality, captureBeyondViewport: false,
      });
      image = Buffer.from(capture.data, 'base64');
      if (image.length <= maxBytes) break;
    }
    if (image.length > maxBytes) {
      throw new Error(shot.name + ' exceeds 256 KiB: ' + image.length);
    }
    writeFileSync(join(root, 'screenshots', shot.name), image);
    console.log(shot.name + '  ' + image.length + ' bytes');
  }

  socket.close();
}

main()
  .then(() => chrome.kill())
  .catch((error) => {
    console.error(error);
    chrome.kill();
    process.exit(1);
  });
