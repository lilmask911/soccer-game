// Screenshot + play-test driver for Neon Cup Soccer. Serves game/ on
// localhost, loads each ?shot= scene in headless Chromium at 1280x720, and
// saves real renders. Also play-tests the live game: start, move, pass,
// charged shot, switch, pause, restart — and reports console errors and
// any external request the page tried to make.
const { chromium } = require('playwright-core');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const GAME_DIR = '/home/hatch/workspace/makefun/soccer/game';
const SHOT_DIR = '/home/hatch/workspace/makefun/soccer/screenshots';
const PORT = 8124;
const URL = `http://127.0.0.1:${PORT}`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(page, fn, timeoutMs, label) {
  const start = Date.now();
  for (;;) {
    const ok = await page.evaluate(fn).catch(() => false);
    if (ok) return true;
    if (Date.now() - start > timeoutMs) {
      console.log(`TIMEOUT waiting for: ${label}`);
      return false;
    }
    await sleep(250);
  }
}

async function main() {
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', GAME_DIR, '--bind', '127.0.0.1'], {
    stdio: 'ignore',
  });
  try {
    await sleep(1200);
    const browser = await chromium.launch();
    const errors = [];
    const external = [];
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('request', (req) => {
      if (!req.url().startsWith(URL)) external.push(req.url());
    });

    const snap = (label) =>
      page.evaluate(() => {
        const m = window.__match;
        if (!m) return { ready: false };
        const st = m.state;
        return {
          phase: st.phase,
          score: st.score,
          clock: Math.round(st.clock * 10) / 10,
          ball: { x: Math.round(st.ball.x), y: Math.round(st.ball.y), owner: st.ball.owner ? `${st.ball.owner.team}:${st.ball.owner.role}${st.ball.owner.num}` : null },
          controlled: st.controlled ? `${st.controlled.role}${st.controlled.num}` : null,
        };
      }).then((s) => console.log(label, JSON.stringify(s)));

    // --- staged screenshots ---
    // Title: the attract mode plays behind the panel.
    await page.goto(URL + '/index.html?shot=title&seed=1', { waitUntil: 'networkidle' });
    await sleep(1800);
    await snap('title');
    await page.screenshot({ path: path.join(SHOT_DIR, '1-title.jpg'), type: 'jpeg', quality: 82 });

    // Play: the autopilot dribbles upfield; catch it in the attacking third with the ball.
    await page.goto(URL + '/index.html?shot=play&seed=1', { waitUntil: 'networkidle' });
    await waitFor(
      page,
      () => {
        const m = window.__match;
        return m && m.state.phase === 'play' && m.state.clock <= 112 && m.state.ball.x > 780 && m.state.ball.owner && m.state.ball.owner.team === 0;
      },
      30000,
      'play: blue carrier in the attacking third',
    );
    await snap('play');
    await page.screenshot({ path: path.join(SHOT_DIR, '2-play.jpg'), type: 'jpeg', quality: 82 });

    // Goal: the staged corner shot; catch the GOAL! banner mid-celebration.
    await page.goto(URL + '/index.html?shot=goal&seed=1', { waitUntil: 'networkidle' });
    await waitFor(
      page,
      () => {
        const m = window.__match;
        return m && m.state.phase === 'goal' && m.state.goalTimer < 2.2 && m.state.goalTimer > 0.8;
      },
      45000,
      'goal: banner up',
    );
    await snap('goal');
    await page.screenshot({ path: path.join(SHOT_DIR, '3-goal.jpg'), type: 'jpeg', quality: 82 });

    // Full time: the clock runs out on a 2-1 lead; catch the result panel.
    await page.goto(URL + '/index.html?shot=fulltime&seed=1', { waitUntil: 'networkidle' });
    await waitFor(
      page,
      () => {
        const m = window.__match;
        return m && m.state.phase === 'fulltime';
      },
      15000,
      'fulltime: result panel',
    );
    await sleep(700);
    await snap('fulltime');
    await page.screenshot({ path: path.join(SHOT_DIR, '4-fulltime.jpg'), type: 'jpeg', quality: 82 });

    // --- live play-test ---
    await page.goto(URL + '/index.html', { waitUntil: 'networkidle' });
    await sleep(800);
    await snap('loaded (title)');
    await page.keyboard.press('Enter');
    await sleep(500);
    await snap('after Enter (expect play)');
    const before = await page.evaluate(() => {
      const m = window.__match;
      const c = m.state.controlled;
      return c ? { x: Math.round(c.x), y: Math.round(c.y) } : null;
    });
    await page.keyboard.down('ArrowRight');
    await sleep(1200);
    await page.keyboard.up('ArrowRight');
    const after = await page.evaluate(() => {
      const m = window.__match;
      const c = m.state.controlled;
      return c ? { x: Math.round(c.x), y: Math.round(c.y) } : null;
    });
    console.log('moved right:', before && after ? after.x - before.x : 'n/a', 'px (expect > 150)');
    // Pass with X: the ball should leave the controlled player.
    await page.keyboard.press('KeyX');
    await sleep(400);
    await snap('after pass X');
    // Charged shot: hold Space, release.
    await page.keyboard.down('Space');
    await sleep(600);
    await page.keyboard.up('Space');
    await sleep(400);
    await snap('after charged shot');
    // Switch player with Tab.
    const c0 = await page.evaluate(() => window.__match.state.controlled.num);
    await page.keyboard.press('Tab');
    await sleep(300);
    const c1 = await page.evaluate(() => window.__match.state.controlled.num);
    console.log('switch player:', c0, '->', c1, '(expect different)');
    // Pause and resume.
    await page.keyboard.press('KeyP');
    await sleep(300);
    await snap('after P (expect paused)');
    await page.keyboard.press('KeyP');
    await sleep(300);
    await snap('after P again (expect play)');
    // Restart with R.
    await page.keyboard.press('KeyR');
    await sleep(500);
    await snap('after R (expect play, 0-0, clock ~120)');
    // Mouse click starts from the title.
    await page.goto(URL + '/index.html', { waitUntil: 'networkidle' });
    await sleep(800);
    await page.mouse.click(640, 400);
    await sleep(500);
    await snap('after mouse click (expect play)');

    console.log('console errors:', JSON.stringify(errors));
    console.log('external requests:', JSON.stringify(external));
    await browser.close();
  } finally {
    server.kill();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
