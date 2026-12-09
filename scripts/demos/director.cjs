/**
 * "Director" — records narrated screen-capture demos of the real app with
 * Playwright: a visible cursor that glides to each target, a click ripple,
 * human-speed typing and a caption bar explaining each step.
 *
 * Used by scripts/demos/record.cjs. Requires a running app (see README in
 * this folder).
 */
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");

const BASE = process.env.DEMO_URL || "http://localhost:3000";

/** Injected into every page: cursor, ripple and caption overlays. */
const OVERLAY = `
(() => {
  if (window.__director) return;
  window.__director = true;
  const css = \`
    #dir-cursor{position:fixed;left:0;top:0;width:22px;height:22px;z-index:2147483647;pointer-events:none;
      transform:translate(var(--x,-40px),var(--y,-40px));transition:none;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))}
    #dir-ripple{position:fixed;width:36px;height:36px;margin:-18px 0 0 -18px;border-radius:50%;pointer-events:none;
      z-index:2147483646;background:rgba(9,105,218,.35);transform:scale(0);opacity:0}
    #dir-ripple.go{animation:dirr .45s ease-out}
    @keyframes dirr{0%{transform:scale(.2);opacity:.9}100%{transform:scale(1.6);opacity:0}}
    #dir-caption{position:fixed;left:50%;bottom:28px;transform:translateX(-50%) translateY(8px);max-width:min(760px,calc(100vw - 32px));
      z-index:2147483645;pointer-events:none;opacity:0;transition:opacity .35s,transform .35s;
      background:rgba(13,17,23,.92);color:#fff;border-radius:14px;padding:12px 18px;box-shadow:0 8px 28px rgba(0,0,0,.25);
      font:500 17px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans",Helvetica,Arial,sans-serif;text-align:center}
    #dir-caption.on{opacity:1;transform:translateX(-50%) translateY(0)}
    #dir-caption b{display:block;font-size:12px;letter-spacing:.06em;text-transform:uppercase;opacity:.7;margin-bottom:2px}
    @media (max-width:500px){#dir-caption{font-size:15px;bottom:20px;padding:10px 14px}}
  \`;
  const mount = () => {
    if (document.getElementById('dir-cursor')) return;
    const s = document.createElement('style'); s.textContent = css; document.documentElement.appendChild(s);
    const c = document.createElement('div'); c.id = 'dir-cursor';
    c.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 2l16 9.5-7 1.6L9.6 20z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    const r = document.createElement('div'); r.id = 'dir-ripple';
    const cap = document.createElement('div'); cap.id = 'dir-caption';
    document.documentElement.append(c, r, cap);
    const saved = sessionStorage.getItem('dir-pos');
    if (saved) { const [x, y] = saved.split(','); c.style.setProperty('--x', x + 'px'); c.style.setProperty('--y', y + 'px'); }
  };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', mount) : mount();
  window.addEventListener('mousemove', (e) => {
    const c = document.getElementById('dir-cursor'); if (!c) return;
    c.style.setProperty('--x', e.clientX + 'px'); c.style.setProperty('--y', e.clientY + 'px');
    sessionStorage.setItem('dir-pos', e.clientX + ',' + e.clientY);
  }, true);
  window.__dirRipple = (x, y) => { const r = document.getElementById('dir-ripple'); if (!r) return;
    r.style.left = x + 'px'; r.style.top = y + 'px'; r.classList.remove('go'); void r.offsetWidth; r.classList.add('go'); };
  window.__dirCaption = (html) => { const cap = document.getElementById('dir-caption'); if (!cap) return;
    if (!html) { cap.classList.remove('on'); return; }
    cap.innerHTML = html; cap.classList.add('on'); };
})();
`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Scene {
  constructor(page) {
    this.page = page;
    this.pos = { x: 640, y: 400 };
  }

  async caption(text, kicker) {
    const html = (kicker ? `<b>${kicker}</b>` : "") + text;
    await this.page.evaluate((h) => window.__dirCaption && window.__dirCaption(h), html).catch(() => {});
    await sleep(350);
  }
  async clearCaption() {
    await this.page.evaluate(() => window.__dirCaption && window.__dirCaption("")).catch(() => {});
  }

  async goto(p) {
    await this.page.goto(BASE + p);
    await this.settle();
  }
  async settle(ms = 500) {
    await this.page.waitForLoadState("networkidle").catch(() => {});
    await sleep(ms);
  }
  async wait(ms) {
    await sleep(ms);
  }

  /** Glide the cursor to a locator (scrolling it into view first). */
  async point(target, { steps = 28 } = {}) {
    const loc = typeof target === "string" ? this.page.locator(target).first() : target;
    await loc.scrollIntoViewIfNeeded();
    await sleep(150);
    const box = await loc.boundingBox();
    if (!box) throw new Error(`No box for ${target}`);
    const x = box.x + Math.min(box.width / 2, 40 + box.width / 4);
    const y = box.y + box.height / 2;
    await this.page.mouse.move(x, y, { steps });
    this.pos = { x, y };
    await sleep(180);
    return loc;
  }

  async click(target, { after = 700, ...opts } = {}) {
    const loc = await this.point(target, opts);
    await this.page.evaluate(([x, y]) => window.__dirRipple && window.__dirRipple(x, y), [this.pos.x, this.pos.y]);
    await loc.click();
    await this.settle(after);
  }

  async type(target, text, { delay = 55, clear = true } = {}) {
    const loc = await this.point(target);
    await loc.click();
    if (clear) await loc.fill("");
    await loc.pressSequentially(text, { delay });
    await sleep(300);
  }

  /** Drag one element onto another with a visible, human-speed cursor (HTML5 drag and drop). */
  async drag(source, target, { targetOffset = { x: 80, y: 60 } } = {}) {
    await this.point(source);
    await this.page.mouse.down();
    await sleep(200);
    const tLoc = typeof target === "string" ? this.page.locator(target).first() : target;
    const box = await tLoc.boundingBox();
    if (!box) throw new Error(`No box for drop target`);
    const x = box.x + targetOffset.x;
    const y = box.y + targetOffset.y;
    await this.page.mouse.move(x, y, { steps: 36 });
    await sleep(250);
    await this.page.mouse.up();
    this.pos = { x, y };
    await this.settle(700);
  }

  /** Smoothly scroll the page by `dy` pixels. */
  async scroll(dy, { duration = 900 } = {}) {
    await this.page.evaluate(
      ([dy, duration]) =>
        new Promise((res) => {
          const start = window.scrollY;
          const t0 = performance.now();
          const step = (t) => {
            const k = Math.min(1, (t - t0) / duration);
            const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
            window.scrollTo(0, start + dy * e);
            k < 1 ? requestAnimationFrame(step) : res();
          };
          requestAnimationFrame(step);
        }),
      [dy, duration],
    );
    await sleep(250);
  }
  async scrollTo(target) {
    const loc = typeof target === "string" ? this.page.locator(target).first() : target;
    const box = await loc.boundingBox();
    const vh = this.page.viewportSize().height;
    if (box) await this.scroll(box.y - vh * 0.3);
  }
}

async function launch() {
  return chromium.launch();
}

/** Signs in through the demo buttons and returns storage state (no recording). */
async function signIn(browser, who) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(BASE + "/login");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: new RegExp(who) }).click();
  await page.waitForURL(BASE + "/");
  const state = await ctx.storageState();
  await ctx.close();
  return state;
}

/**
 * Creates a recording context. `device` is { width, height, mobile? }.
 * Returns { ctx, page, scene, finish(name) } — finish() saves the video as
 * <outDir>/<name>.webm.
 */
async function record(browser, { outDir, device, state, record = true }) {
  const opts = {
    viewport: { width: device.width, height: device.height },
    deviceScaleFactor: 1,
    isMobile: !!device.mobile,
    hasTouch: false,
    storageState: state,
    reducedMotion: "no-preference",
    colorScheme: "light",
    locale: "en-AU",
    timezoneId: "Australia/Melbourne",
  };
  if (record) opts.recordVideo = { dir: path.join(outDir, ".raw"), size: { width: device.width, height: device.height } };
  const ctx = await browser.newContext(opts);
  // (The app itself shifts the browser clock when the server runs with DEMO_DATE.)
  await ctx.addInitScript({ content: OVERLAY });
  const page = await ctx.newPage();
  const scene = new Scene(page);
  return {
    ctx,
    page,
    scene,
    async finish(name) {
      const video = page.video();
      await ctx.close();
      if (!video) return null;
      const raw = await video.path();
      const dest = path.join(outDir, `${name}.webm`);
      fs.renameSync(raw, dest);
      return dest;
    },
  };
}

module.exports = { BASE, launch, signIn, record, sleep };
