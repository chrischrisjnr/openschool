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
      "Notices, calendar, permission slips, payments and attendance — for families on their phones and staff at their desks.",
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
      "A space for every class, year level and group, plus private messages with teachers — live, clearly labelled and moderated.",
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
      "Every student gets a page and QR code. Families donate in under a minute, and classes and houses climb live leaderboards.",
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
  gather: {
    name: "Gather",
    emoji: "🧩",
    tagline: "Class placement",
    replaces: "Class Solver and placement spreadsheets",
    headline: "Next year's classes in an afternoon — balanced, fair, and every child with a friend.",
    intro:
      "Teachers add what they know, students choose friends, families share anything important. Gather suggests balanced classes you can fine-tune by dragging.",
    videos: [
      {
        file: "gather-board",
        title: "Arranging Year 4",
        text: "The principal reviews teacher input and rules, auto-arranges two balanced classes, fine-tunes by dragging, then explores the relationship graph.",
      },
    ],
    features: [
      ["Auto-arrange", "Balances class sizes, gender, learning levels and support needs in under a second."],
      ["Friendships first", "Students choose up to five friends; everyone gets at least one wherever possible."],
      ["Keep apart · keep together", "Rules that auto-arrange never breaks, with private reasons for staff."],
      ["Drag to fine-tune", "Move or lock students; balance figures and warnings update as you go."],
      ["Relationship graph", "See every friendship and rule as a network, grouped by class."],
      ["Family notes", "Parents can privately share anything the school should know."],
      ["Export", "Download the final class lists as a spreadsheet."],
    ],
    stills: [
      ["gather-board", "Balanced classes"],
      ["gather-graph", "Relationship graph"],
      ["gather-students", "Teacher input"],
      ["gather-rounds", "Placements"],
      ["gather-family", "A note from a family"],
    ],
  },
  progress: {
    name: "Progress",
    emoji: "📈",
    tagline: "Learning & wellbeing",
    replaces: "SPA and TrackOne Studio",
    headline: "Every student's learning and wellbeing, across the years, in one place.",
    intro:
      "NAPLAN, PAT, report grades, attendance, wellbeing check-ins and mentoring notes — with growth and cohort analysis that shows who needs support.",
    videos: [
      {
        file: "progress-staff",
        title: "Who needs support?",
        text: "The principal checks a year level's NAPLAN and PAT growth, attendance and wellbeing, then opens a student's multi-year profile.",
      },
    ],
    features: [
      ["NAPLAN & PAT analysis", "Proficiency levels, scale scores and growth by class, year level and cohort."],
      ["Students to check in on", "Flags low attendance, slow growth, wellbeing dips and follow-ups — with reasons."],
      ["Multi-year profiles", "Every result, grade, attendance record and note for a student in one place."],
      ["Wellbeing check-ins", "Students tell their teachers how their week is going, in a few seconds."],
      ["Mentoring notes", "Private, staff-only notes with follow-up dates."],
      ["Import results", "Upload PAT, NAPLAN and report grades from a spreadsheet."],
    ],
    stills: [
      ["progress-dashboard", "School dashboard"],
      ["progress-profile", "A student's multi-year profile"],
      ["progress-students", "Every student at a glance"],
      ["progress-family", "For families"],
      ["progress-checkin-phone", "Weekly wellbeing check-in", true],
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

const LOGO = `<svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true"><rect x="2.5" y="2.5" width="12" height="12" rx="2.5" fill="#0969da"/><circle cx="23.5" cy="8.5" r="6.25" fill="#8250df"/><path d="M16 17.6 23.4 29.5H8.6Z" fill="#bc4c00" stroke="#bc4c00" stroke-width="1.6" stroke-linejoin="round"/></svg>`;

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
    <p><strong>Open Schools</strong> is an open-source school software suite for Australian schools, licensed under AGPL-3.0.</p>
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
const CONTRIBUTING = `${REPO}/blob/HEAD/CONTRIBUTING.md`;


const helpBuild = (base) => `
<section id="help" class="help" aria-labelledby="help-title">
  <div class="wrap">
    <h2 id="help-title">Help build it</h2>
    <p class="lede">Open Schools is made in the open, and every improvement goes to every school. You don't need to code to help.</p>
    <div class="help-grid">
      <a class="help-card" href="${ISSUE_IDEA}"><span class="help-emoji" aria-hidden="true">🏫</span><strong>Teachers &amp; parents</strong><span>Tell us what your school needs, or pilot it.</span></a>
      <a class="help-card" href="${CONTRIBUTING}#-code"><span class="help-emoji" aria-hidden="true">🧑‍💻</span><strong>Developers</strong><span>Next.js and TypeScript. One command starts a demo school.</span></a>
      <a class="help-card" href="${CONTRIBUTING}#-design-writing-and-accessibility"><span class="help-emoji" aria-hidden="true">🎨</span><strong>Designers &amp; writers</strong><span>Make it simpler, kinder and more accessible.</span></a>
      <a class="help-card" href="${CONTRIBUTING}#-translations"><span class="help-emoji" aria-hidden="true">🌏</span><strong>Translators</strong><span>Help every family read notices in their language.</span></a>
    </div>
    <div class="actions">
      <a class="btn btn-primary" href="${CONTRIBUTING}">${ICON.github}How to contribute</a>
      <a class="btn" href="${REPO}/issues">Open issues</a>
    </div>
  </div>
</section>`;

const tryIt = (base) => `
<section class="band" aria-labelledby="try">
  <div class="wrap try">
    <div>
      <h2 id="try">Try the real thing</h2>
      <p>Open a live copy of the demo school in your browser with a GitHub account. It takes about two minutes to start, then sign in as a parent, teacher, student or the principal with one click.</p>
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
  const others = Object.entries(PRODUCTS).filter(([k]) => k !== key);
  const body = `
<section class="hero hero-product">
  <div class="wrap">
    <p class="kicker"><span class="dot"></span>${p.emoji} ${p.name} · ${p.tagline}</p>
    <h1>${esc(p.headline)}</h1>
    <p class="lede">${esc(p.intro)}</p>
    <p class="replaces">An open-source alternative to ${esc(p.replaces)}.</p>
  </div>
</section>
<section class="wrap pdemos" aria-label="Demo videos">
  ${p.videos
    .map(
      (v) => `
  <figure class="pdemo${v.phone ? " pdemo-phone" : ""}">
    <div class="frame${v.phone ? " frame-phone" : ""}">
      <video controls muted playsinline preload="none" poster="${base}media/${v.file}.jpg" aria-label="${esc(v.title)} (demo video)">
        <source src="${base}media/${v.file}.mp4" type="video/mp4">
      </video>
    </div>
    <figcaption><strong>${esc(v.title)}</strong> ${esc(v.text)}</figcaption>
  </figure>`,
    )
    .join("")}
</section>
<section class="wrap" aria-labelledby="features">
  <h2 id="features">What it does</h2>
  <ul class="checks">
    ${p.features.map(([t]) => `<li>${ICON.check}${esc(t)}</li>`).join("\n    ")}
  </ul>
  ${p.stills.length ? "" : "<!-- no screens yet -->"}
  <div class="strip" role="list" aria-label="${p.name} screens"${p.stills.length ? "" : " hidden"}>
    ${p.stills
      .map(
        ([f, c, phone]) =>
          `<figure role="listitem" class="${phone ? "strip-item strip-phone" : "strip-item"}"><a href="${base}media/stills/${f}.jpg"><img src="${base}media/stills/${f}.jpg" alt="${esc(c)}" loading="lazy"></a><figcaption>${esc(c)}</figcaption></figure>`,
      )
      .join("\n    ")}
  </div>
</section>
<section class="band" aria-label="Next steps">
  <div class="wrap next">
    <div>
      <h2>Try it live</h2>
      <p>A working copy of the demo school in your browser, with a GitHub account.</p>
      <a class="btn btn-primary" href="${CODESPACES}">${ICON.play}Open the live demo</a>
    </div>
    <div>
      <h2>Help build it</h2>
      <p>Teachers, parents, designers and developers all welcome.</p>
      <a class="btn" href="${CONTRIBUTING}">${ICON.github}How to contribute</a>
    </div>
    <div>
      <h2>The other apps</h2>
      <p>${others.map(([k, o]) => `<a class="theme-${k}" href="${base}${k}/">${o.emoji} ${o.name} ${ICON.arrow}</a>`).join("<br>")}</p>
    </div>
  </div>
</section>`;
  return page({
    title: `${p.name} — ${p.tagline} · Open Schools`,
    description: `${p.headline} ${p.intro}`,
    base,
    active: key,
    body,
  });
}

function appRow(key, i) {
  const p = PRODUCTS[key];
  const v = p.videos.find((x) => !x.phone) ?? p.videos[0];
  return `
  <article id="${key}" class="app-row theme-${key}${i % 2 ? " app-row-flip" : ""}">
    <div class="frame">
      <video controls muted playsinline preload="none" poster="media/${v.file}.jpg" aria-label="${esc(p.name)}: ${esc(v.title)} (demo video)">
        <source src="media/${v.file}.mp4" type="video/mp4">
      </video>
    </div>
    <div class="app-row-text">
      <p class="kicker"><span class="dot"></span>${p.tagline}</p>
      <h3>${p.emoji} ${p.name}</h3>
      <p>${esc(p.headline)}</p>
      <ul>${p.features.slice(0, 3).map(([t]) => `<li>${ICON.check}${esc(t)}</li>`).join("")}</ul>
      <p class="replaces">Replaces ${esc(p.replaces)}.</p>
      <a class="app-more" href="${key}/">More demos of ${p.name} ${ICON.arrow}</a>
    </div>
  </article>`;
}

function homePage() {
  const base = "./";
  const body = `
<section class="hero hero-home">
  <div class="wrap">
    <p class="kicker">Open-source school software</p>
    <h1>An open-source school software suite to make your school shine.</h1>
    <p class="lede">Open Schools brings school news and payments, community chat, fundraising, class placement and learning analytics together — one place, one login, for families, students and staff. Any school can run it, own it and help make it better.</p>
    <ul class="pillars">
      <li><strong>✨ Everything in one place</strong><span>Five apps that work together, with one login.</span></li>
      <li><strong>🔒 The school owns it</strong><span>Family data stays with the school.</span></li>
      <li><strong>🤝 Built together</strong><span>Shaped in the open by teachers, parents and developers.</span></li>
    </ul>
    <div class="actions">
      <a class="btn btn-primary" href="#apps">${ICON.play}See the apps</a>
      <a class="btn" href="${CODESPACES}">Try the live demo</a>
      <a class="btn" href="${REPO}">${ICON.github}GitHub</a>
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
<section id="apps" class="wrap apps" aria-labelledby="apps-title">
  <h2 id="apps-title">Five apps, one login</h2>
  ${Object.keys(PRODUCTS).map((k, i) => appRow(k, i)).join("")}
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
    title: "Open Schools — open-source school software to make your school shine",
    description:
      "An open-source school software suite to make your school shine: school news and payments, community chat, fundraising, class placement and learning analytics.",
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
console.log(`✔ Built site/ (index, ${Object.keys(PRODUCTS).join(", ")})`);
