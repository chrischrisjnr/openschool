/**
 * Builds the static showcase site in site/ (published with GitHub Pages).
 *
 *   node scripts/demos/site.mjs
 *
 * Videos and screenshots come from scripts/demos/record.cjs (site/media).
 * Everything else lives in this file, so the pages stay consistent.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../../site");
const REPO = "https://github.com/chrischrisjnr/openschool";
const CODESPACES = "https://codespaces.new/chrischrisjnr/openschool?quickstart=1";

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const PRODUCTS = {
  assemble: {
    name: "Assemble",
    emoji: "📣",
    tagline: "School ↔ family",
    replaces: "Compass, Xuno, Sentral and Operoo",
    headline: "Everything the school needs to tell families, in one calm place.",
    intro:
      "Notices with read receipts, the school calendar, permission slips with payments, and attendance with absence notes — for families on their phones and staff at their desks.",
    videos: [
      {
        file: "assemble-family",
        title: "A parent's morning",
        text: "Sarah gives permission for an excursion, pays for two things in one checkout, acknowledges a notice and checks the calendar.",
      },
      {
        file: "assemble-staff",
        title: "A teacher's morning",
        text: "Mr Reyes marks the roll in seconds, then posts a notice to 6A families and watches the read receipts come in.",
      },
    ],
    features: [
      ["Today view", "Each child's day at a glance: timetable notes, what's due and what's coming up."],
      ["Notices with read receipts", "Target the whole school, a year level, class or house. Ask families to acknowledge and see who hasn't."],
      ["Permission slips + payments", "One tap to give consent. Pay for several items in one checkout with Stripe; receipts include the school's ABN."],
      ["Calendar", "Terms, excursions and events, with a subscribe link for phone calendars."],
      ["Attendance", "Mark the roll, flag lates and absences, approve absence notes and chase unexplained absences."],
      ["Admin", "Import students and families from a CSV, manage classes, houses and staff."],
    ],
    stills: [
      ["assemble-today", "Today, for families"],
      ["assemble-payments", "Forms & payments"],
      ["assemble-calendar", "School calendar"],
      ["assemble-roll", "Marking the roll"],
      ["assemble-phone", "On a phone", true],
    ],
  },
  quad: {
    name: "Quad",
    emoji: "💬",
    tagline: "Community chat",
    replaces: "Facebook groups, WhatsApp chats and Slack",
    headline: "Friendly chat spaces for the whole school community.",
    intro:
      "A space for every class, year level, the P&C and interest groups, plus private messages with teachers. Teachers are clearly labelled, messages arrive live, and staff can moderate.",
    videos: [
      {
        file: "quad-live",
        title: "Chatting live",
        text: "A teacher's reminder arrives in the 6A families space without refreshing. Sarah reacts, replies, and messages the teacher privately.",
      },
      {
        file: "quad-phone",
        title: "Made for phones",
        text: "The P&C plans the Christmas BBQ from a phone.",
        phone: true,
      },
    ],
    features: [
      ["Spaces for everyone", "Automatic spaces for each class and year level, plus groups anyone can browse and join."],
      ["Live messages", "New messages, replies and reactions appear instantly."],
      ["Private messages", "One-to-one or small group chats with teachers and other parents."],
      ["Clear roles", "Teachers and staff are labelled, so families always know who's who."],
      ["Safe by design", "Community guidelines, report-to-staff on every message and a moderation queue."],
      ["Announcements", "Read-only spaces where only staff can post."],
    ],
    stills: [
      ["quad-home", "Quad home"],
      ["quad-moderation", "Moderation for staff"],
      ["quad-phone", "On a phone", true],
    ],
  },
  fete: {
    name: "Fete",
    emoji: "❤️",
    tagline: "Fundraising",
    replaces: "commercial fun-run fundraising platforms",
    headline: "Colour runs, fun runs and readathons — with every dollar going to the school.",
    intro:
      "Every student gets their own page and QR code to share. Family and friends donate online in under a minute, and students, classes, year levels and houses climb live leaderboards and earn points and prizes.",
    videos: [
      {
        file: "fete-donate",
        title: "Grandma donates by QR code",
        text: "Scan the QR code on the note that came home, pick an amount, add a message and pay — Mia's total goes up instantly.",
        phone: true,
      },
      {
        file: "fete-school",
        title: "Students and staff",
        text: "Mia sees her progress, prizes and her class's ranking. The principal runs the whole campaign from one dashboard.",
      },
    ],
    features: [
      ["A page and QR code for every student", "Printable QR notes to send home and links to share by text, WhatsApp or email."],
      ["Donate in under a minute", "Preset or custom amounts, a message for the student, and an emailed receipt."],
      ["Live leaderboards", "Totals for students, classes, year levels and houses — points as well as dollars."],
      ["Prizes", "Set prize tiers; students see what they've unlocked and what's next."],
      ["Campaign dashboard", "Goals, dates, offline cash entries, CSV exports and a public campaign page."],
      ["No platform fees", "Money goes straight to the school's own Stripe account."],
    ],
    stills: [
      ["fete-student", "A student's progress"],
      ["fete-family", "For families"],
      ["fete-staff", "Campaign dashboard"],
      ["fete-give-phone", "Public donation page", true],
    ],
  },
};

const ICON = {
  play: `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M4 2.8v10.4c0 .6.6.9 1.1.6l8.2-5.2c.5-.3.5-.9 0-1.2L5.1 2.2C4.6 1.9 4 2.2 4 2.8Z"/></svg>`,
  github: `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M8 0c4.42 0 8 3.58 8 8a8.01 8.01 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"/></svg>`,
  arrow: `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M8.22 2.97a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06l2.97-2.97H3.75a.75.75 0 0 1 0-1.5h7.44L8.22 4.03a.75.75 0 0 1 0-1.06Z"/></svg>`,
  pause: `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M4.5 2.5h2v11h-2zM9.5 2.5h2v11h-2z"/></svg>`,
  check: `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.75.75 0 0 1 1.06-1.06L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0Z"/></svg>`,
};

const LOGO = `<svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true"><circle cx="11" cy="12" r="8" fill="#0969da"/><circle cx="21" cy="12" r="8" fill="#8250df" opacity=".9"/><circle cx="16" cy="21" r="8" fill="#e16f24" opacity=".9"/></svg>`;

function page({ title, description, base, active, body }) {
  const nav = Object.entries(PRODUCTS)
    .map(
      ([k, p]) =>
        `<a href="${base}${k}/" class="nav-${k}"${active === k ? ' aria-current="page"' : ""}>${p.name}</a>`,
    )
    .join("");
  return `<!doctype html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${base}media/reel.jpg">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(LOGO.replace(' aria-hidden="true"', ' xmlns="http://www.w3.org/2000/svg"'))}">
<link rel="stylesheet" href="${base}styles.css">
</head>
<body${active ? ` class="theme-${active}"` : ""}>
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <div class="wrap top-inner">
    <a class="brand" href="${base}">${LOGO}<span>Open Schools</span></a>
    <nav aria-label="Apps">${nav}<a href="${base}#help" class="nav-help">Help build</a><a href="${REPO}" class="gh">${ICON.github}<span>GitHub</span></a></nav>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="foot">
  <div class="wrap foot-inner">
    <p><strong>Open Schools</strong> is free, open-source software for Australian schools, licensed under AGPL-3.0.</p>
    <p>The demos show a made-up school, Wattle Creek Primary. Every name is fictional and no real money changes hands.</p>
    <p><a href="${REPO}">Source code</a> · <a href="${CODESPACES}">Try it live</a> · <a href="${REPO}#readme">Set it up for your school</a> · <a href="${CONTRIBUTING}">Help build it</a></p>
  </div>
</footer>
</body>
</html>
`;
}

const video = (base, v) => `
<figure class="demo${v.phone ? " demo-phone" : ""}">
  <div class="frame${v.phone ? " frame-phone" : ""}">
    <video controls muted playsinline preload="none" poster="${base}media/${v.file}.jpg" aria-label="${esc(v.title)} (demo video)">
      <source src="${base}media/${v.file}.mp4" type="video/mp4">
    </video>
  </div>
  <figcaption><strong>${esc(v.title)}</strong><span>${esc(v.text)}</span></figcaption>
</figure>`;

const ISSUE_IDEA = `${REPO}/issues/new?template=idea.yml`;
const ISSUE_BUG = `${REPO}/issues/new?template=bug.yml`;
const CONTRIBUTING = `${REPO}/blob/HEAD/CONTRIBUTING.md`;

const ROADMAP = [
  "Email and push notifications",
  "Editable term dates for every state",
  "Parent–teacher interview booking",
  "Translations for families",
  "Multi-server live chat",
  "Editing payment items",
];

const helpBuild = (base) => `
<section id="help" class="help" aria-labelledby="help-title">
  <div class="wrap">
    <div class="help-head">
      <p class="kicker"><span class="dot"></span>Open source · Built together</p>
      <h2 id="help-title">Help build Open Schools</h2>
      <p class="lede">Open Schools is made in the open, and every improvement goes to every school for free. You don't need to code to help — the people who know schools best are the ones who use them.</p>
    </div>
    <div class="help-grid">
      <a class="help-card" href="${ISSUE_IDEA}">
        <span class="help-emoji" aria-hidden="true">🏫</span>
        <strong>Teachers, staff &amp; parents</strong>
        <span>Tell us what your school needs, what's confusing, or what you pay for today. Thinking about a pilot? We'd love to hear from you.</span>
        <em>Suggest an idea ${ICON.arrow}</em>
      </a>
      <a class="help-card" href="${CONTRIBUTING}#-code">
        <span class="help-emoji" aria-hidden="true">🧑‍💻</span>
        <strong>Developers</strong>
        <span>Next.js, React, TypeScript and SQLite. One command starts a demo school, and the architecture guide explains the rest.</span>
        <em>Start contributing ${ICON.arrow}</em>
      </a>
      <a class="help-card" href="${CONTRIBUTING}#-design-writing-and-accessibility">
        <span class="help-emoji" aria-hidden="true">🎨</span>
        <strong>Designers &amp; writers</strong>
        <span>Make screens simpler, wording kinder and everything more accessible. Built on GitHub's Primer design system.</span>
        <em>Improve the experience ${ICON.arrow}</em>
      </a>
      <a class="help-card" href="${CONTRIBUTING}#-translations">
        <span class="help-emoji" aria-hidden="true">🌏</span>
        <strong>Translators</strong>
        <span>Many families speak another language at home. Help every parent read notices and permission slips in their own language.</span>
        <em>Help translate ${ICON.arrow}</em>
      </a>
    </div>
    <div class="roadmap">
      <h3>Up next on the roadmap</h3>
      <ul>${ROADMAP.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
    </div>
    <div class="actions">
      <a class="btn btn-primary" href="${CONTRIBUTING}">${ICON.github}Read the contributing guide</a>
      <a class="btn" href="${REPO}/issues">See open issues</a>
      <a class="btn" href="${ISSUE_BUG}">Report a problem</a>
    </div>
  </div>
</section>`;

const tryIt = (base) => `
<section class="band" aria-labelledby="try">
  <div class="wrap try">
    <div>
      <h2 id="try">Try the real thing</h2>
      <p>Open a live copy of the demo school in your browser — free, with a GitHub account. It takes about two minutes to start, then sign in as a parent, teacher, student or the principal with one click.</p>
    </div>
    <div class="actions">
      <a class="btn btn-primary" href="${CODESPACES}">${ICON.play}Open the live demo</a>
      <a class="btn" href="${REPO}">${ICON.github}View the code</a>
    </div>
  </div>
</section>`;

function productPage(key) {
  const p = PRODUCTS[key];
  const base = "../";
  const body = `
<section class="hero hero-product">
  <div class="wrap">
    <p class="kicker"><span class="dot"></span>${p.emoji} ${p.name} · ${p.tagline}</p>
    <h1>${esc(p.headline)}</h1>
    <p class="lede">${esc(p.intro)}</p>
    <p class="replaces">A free replacement for ${esc(p.replaces)}.</p>
  </div>
</section>
<section class="wrap demos" aria-label="Demo videos">
  ${p.videos.map((v) => video(base, v)).join("")}
</section>
<section class="wrap" aria-labelledby="features">
  <h2 id="features">What it does</h2>
  <ul class="features">
    ${p.features.map(([t, d]) => `<li>${ICON.check}<div><strong>${esc(t)}</strong><span>${esc(d)}</span></div></li>`).join("\n    ")}
  </ul>
</section>
<section class="wrap" aria-labelledby="screens">
  <h2 id="screens">Screens</h2>
  <div class="gallery">
    ${p.stills
      .map(
        ([f, c, phone]) =>
          `<figure class="${phone ? "shot shot-phone" : "shot"}"><a href="${base}media/stills/${f}.jpg"><img src="${base}media/stills/${f}.jpg" alt="${esc(c)}" loading="lazy"></a><figcaption>${esc(c)}</figcaption></figure>`,
      )
      .join("\n    ")}
  </div>
</section>
${helpBuild(base)}
${tryIt(base)}
<nav class="wrap more" aria-label="Other apps">
  ${Object.entries(PRODUCTS)
    .filter(([k]) => k !== key)
    .map(([k, o]) => `<a class="more-card theme-${k}" href="${base}${k}/"><span class="dot"></span><span><strong>${o.emoji} ${o.name}</strong><span>${o.tagline}</span></span>${ICON.arrow}</a>`)
    .join("")}
</nav>`;
  return page({
    title: `${p.name} — ${p.tagline} · Open Schools`,
    description: `${p.headline} ${p.intro}`,
    base,
    active: key,
    body,
  });
}

function appSection(key, i) {
  const p = PRODUCTS[key];
  const base = "./";
  const vids = p.videos
    .map(
      (v) => `
      <figure class="app-video${v.phone ? " app-video-phone" : ""}">
        <div class="frame${v.phone ? " frame-phone" : ""}">
          <video controls muted playsinline preload="none" poster="${base}media/${v.file}.jpg" aria-label="${esc(v.title)} (demo video)">
            <source src="${base}media/${v.file}.mp4" type="video/mp4">
          </video>
        </div>
        <figcaption><strong>${esc(v.title)}</strong> ${esc(v.text)}</figcaption>
      </figure>`,
    )
    .join("");
  return `
<section id="${key}" class="app theme-${key}${i % 2 ? " app-alt" : ""}" aria-labelledby="${key}-title">
  <div class="wrap">
    <div class="app-head">
      <p class="kicker"><span class="dot"></span>${p.emoji} ${p.name} · ${p.tagline}</p>
      <h2 id="${key}-title">${esc(p.headline)}</h2>
      <p class="lede">${esc(p.intro)}</p>
      <p class="replaces">A free replacement for ${esc(p.replaces)}.</p>
    </div>
    <div class="app-demos">${vids}
    </div>
    <ul class="features features-compact">
      ${p.features
        .slice(0, 4)
        .map(([t, d]) => `<li>${ICON.check}<div><strong>${esc(t)}</strong><span>${esc(d)}</span></div></li>`)
        .join("\n      ")}
    </ul>
    <div class="strip" role="list" aria-label="${p.name} screens">
      ${p.stills
        .map(
          ([f, c, phone]) =>
            `<figure role="listitem" class="${phone ? "strip-item strip-phone" : "strip-item"}"><a href="${base}media/stills/${f}.jpg"><img src="${base}media/stills/${f}.jpg" alt="${esc(c)}" loading="lazy"></a><figcaption>${esc(c)}</figcaption></figure>`,
        )
        .join("\n      ")}
    </div>
    <p class="app-more"><a href="${key}/">Everything about ${p.name} ${ICON.arrow}</a></p>
  </div>
</section>`;
}

function homePage() {
  const base = "./";
  const keys = Object.keys(PRODUCTS);
  const body = `
<section class="hero hero-home">
  <div class="wrap">
    <p class="kicker">Open source · Made for Australian schools</p>
    <h1>School software that's free, so the money goes to students.</h1>
    <p class="lede">Open Schools is three apps with one login — <a href="#assemble">Assemble</a> for school news and payments, <a href="#quad">Quad</a> for community chat and <a href="#fete">Fete</a> for fundraising. Any school can run it, change it and keep it forever.</p>
    <div class="actions">
      <a class="btn btn-primary" href="${CODESPACES}">${ICON.play}Try the live demo</a>
      <a class="btn" href="${REPO}">${ICON.github}View on GitHub</a>
    </div>
  </div>
  <div class="wrap reel">
    <div class="browser">
      <div class="browser-bar" aria-hidden="true"><i></i><i></i><i></i><span>wattlecreek.openschools.au</span></div>
      <video class="reel-video" autoplay muted loop playsinline preload="auto" poster="media/reel.jpg" aria-label="Highlights: paying for an excursion, marking the roll, live chat and donating to the Colour Run">
        <source src="media/reel.mp4" type="video/mp4">
      </video>
      <button class="reel-toggle" type="button" aria-label="Pause the highlight video">${ICON.pause}</button>
    </div>
  </div>
</section>
<nav class="app-tabs" aria-label="Jump to an app">
  <div class="wrap app-tabs-inner">
    ${keys.map((k) => `<a href="#${k}" class="tab-${k}"><span class="dot"></span>${PRODUCTS[k].emoji} ${PRODUCTS[k].name}<small>${PRODUCTS[k].tagline}</small></a>`).join("")}
  </div>
</nav>
${keys.map((k, i) => appSection(k, i)).join("")}
<section class="wrap why" aria-labelledby="why">
  <h2 id="why">Why open source?</h2>
  <div class="why-grid">
    <div><strong>Keep the money</strong><span>Schools pay thousands a year in subscriptions and fundraising platform fees. That can go to excursions, books and shade sails instead.</span></div>
    <div><strong>One login, one place</strong><span>Families stop juggling a portal, a chat app and a fundraising site. Staff manage it all from one dashboard.</span></div>
    <div><strong>Own your data</strong><span>Each school runs its own copy. Family information stays with the school, not a vendor.</span></div>
    <div><strong>Built to be kind</strong><span>Plain language, big tap targets, works on any phone, light and dark mode, built with GitHub's accessible Primer design system.</span></div>
  </div>
</section>
${helpBuild(base)}
${tryIt(base)}
<script>
  // Highlight reel: honour reduced-motion and offer a pause button.
  (() => {
    const v = document.querySelector(".reel-video");
    const b = document.querySelector(".reel-toggle");
    if (!v || !b) return;
    const icons = { pause: ${JSON.stringify(ICON.pause)}, play: ${JSON.stringify(ICON.play)} };
    const sync = () => {
      b.innerHTML = v.paused ? icons.play : icons.pause;
      b.setAttribute("aria-label", v.paused ? "Play the highlight video" : "Pause the highlight video");
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { v.removeAttribute("autoplay"); v.pause(); }
    b.addEventListener("click", () => (v.paused ? v.play() : v.pause()));
    v.addEventListener("play", sync);
    v.addEventListener("pause", sync);
    sync();
  })();
</script>`;
  return page({
    title: "Open Schools — free, open-source software for Australian schools",
    description:
      "Assemble for school–family communication and payments, Quad for community chat and Fete for fundraising. Free and open source.",
    base,
    active: null,
    body,
  });
}

fs.writeFileSync(path.join(ROOT, "index.html"), homePage());
for (const key of Object.keys(PRODUCTS)) {
  fs.mkdirSync(path.join(ROOT, key), { recursive: true });
  fs.writeFileSync(path.join(ROOT, key, "index.html"), productPage(key));
}
fs.writeFileSync(path.join(ROOT, ".nojekyll"), "");
console.log("✔ Built site/ (index, assemble, quad, fete)");
