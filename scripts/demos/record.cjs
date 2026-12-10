/**
 * Records the showcase videos for the GitHub Pages site (site/media).
 *
 *   npm run demo -- --prod          # in one terminal (fresh demo school)
 *   node scripts/demos/record.cjs   # in another: records every scene
 *   node scripts/demos/record.cjs quad-live   # just one scene
 *
 * Each scene signs in as a demo person, then acts like a real user while the
 * caption bar explains what's happening. Videos are converted to MP4 + a
 * poster image with ffmpeg.
 */
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { BASE, launch, signIn, record, sleep } = require("./director.cjs");

const OUT = path.join(__dirname, "..", "..", "site", "media");
const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844, mobile: true };

const PEOPLE = {
  principal: "Dr Helen Okafor",
  teacher: "Mr Daniel Reyes",
  parent: "Sarah Walker",
  student: "Mia Nguyen-Walker",
};

/* ------------------------------------------------------------------ */

const scenes = {
  /** Assemble, parent on a laptop: consent, pay, acknowledge, calendar. */
  async "assemble-family"(b) {
    const r = await record(b, { outDir: OUT, device: DESKTOP, state: await signIn(b, PEOPLE.parent) });
    const s = r.scene;
    await s.goto("/assemble");
    await s.caption("Sarah's morning: each child's day, and exactly what needs doing.", "Assemble · for families");
    await s.wait(2600);
    await s.scroll(330);
    await s.wait(1800);

    await s.caption("Permission slips and payments live together.");
    await s.click(s.page.getByRole("navigation", { name: "Assemble" }).getByRole("link", { name: /Forms & payments/ }));
    await s.wait(1200);
    await s.caption("One tap gives permission for Leo's zoo excursion…");
    await s.click(s.page.getByRole("button", { name: "Yes, I give permission" }).first(), { after: 1400 });
    await s.caption("…then pay for everything due in a single checkout.");
    const boxes = s.page.getByRole("checkbox");
    const n = await boxes.count();
    for (let i = 0; i < n; i++) {
      const box = boxes.nth(i);
      if (!(await box.isChecked())) await s.click(box, { after: 400 });
    }
    await s.wait(600);
    await s.click(s.page.getByRole("button", { name: /^Pay \$/ }).last(), { after: 900 });

    await s.caption("Real card payments with Stripe — or this safe practice checkout. Money goes straight to the school.");
    await s.wait(2200);
    await s.click(s.page.getByRole("button", { name: /^Pay \$/ }), { after: 1600 });
    await s.caption("Paid. Receipts with the school's ABN are kept for tax time.");
    await s.wait(2600);

    await s.caption("Notices that need a reply are easy to spot.");
    await s.click(s.page.getByRole("navigation", { name: "Assemble" }).getByRole("link", { name: /Notices/ }));
    await s.wait(1000);
    await s.click(s.page.locator('main a[href^="/assemble/notices/"]').first(), { after: 1000 });
    await s.scroll(250);
    const ack = s.page.getByRole("button", { name: /read this|acknowledge/i }).first();
    if (await ack.count()) {
      await s.caption("Tap once to tell the school you've read it.");
      await s.click(ack, { after: 1500 });
    }
    await s.caption("And the whole school calendar, ready to add to your phone.");
    await s.click(s.page.getByRole("navigation", { name: "Assemble" }).getByRole("link", { name: /Calendar/ }), { after: 1200 });
    await s.wait(3000);
    return r.finish("assemble-family");
  },

  /** Assemble, teacher: mark the roll; principal: post a notice with read receipts. */
  async "assemble-staff"(b) {
    const r = await record(b, { outDir: OUT, device: DESKTOP, state: await signIn(b, PEOPLE.teacher) });
    const s = r.scene;
    await s.goto("/assemble");
    await s.caption("Mr Reyes starts the day with what needs his attention.", "Assemble · for staff");
    await s.wait(2600);
    await s.caption("Marking the roll takes seconds.");
    await s.click(s.page.getByRole("navigation", { name: "Assemble" }).getByRole("link", { name: /Attendance/ }), { after: 1200 });
    const absent = s.page.getByRole("radio", { name: /Absent/ });
    if (await absent.count()) {
      await s.click(absent.nth(2), { after: 500 });
      await s.click(s.page.getByRole("radio", { name: /Late/ }).nth(5), { after: 500 });
    }
    await s.caption("Everyone else present — done. Families get a nudge to explain absences.");
    const allPresent = s.page.getByRole("button", { name: /Mark everyone else present/ });
    if (await allPresent.isEnabled()) await s.click(allPresent, { after: 800 });
    const save = s.page.getByRole("button", { name: /Save|Submit|Mark roll/i }).last();
    if (await save.count()) await s.click(save, { after: 1500 });
    await s.wait(2000);

    await s.caption("Posting a notice: choose who it's for and whether families must acknowledge it.");
    await s.goto("/assemble/notices/new");
    await s.type(s.page.locator('main input[name="title"]'), "6A Science expo — Wednesday 2 pm");
    await s.type(
      s.page.locator('main textarea[name="body"]'),
      "Our solar system projects are on display in Room 12. Families are very welcome — come and see what the kids have built!",
      { delay: 18 },
    );
    const audience = s.page.locator('main select[name="audience"]');
    if (await audience.count()) {
      await s.point(audience);
      const opts = await audience.locator("option").allTextContents();
      const sixA = opts.find((o) => /6A/.test(o));
      if (sixA) await audience.selectOption({ label: sixA });
      await s.wait(600);
    }
    await s.click(s.page.locator('main input[name="requiresAck"]'), { after: 500 });
    await s.click(s.page.getByRole("button", { name: "Post notice" }), { after: 1500 });
    await s.caption("Read receipts show which families have seen it.");
    await s.scroll(300);
    await s.wait(3000);
    return r.finish("assemble-staff");
  },

  /** Quad: two people chatting live, side by side. */
  async "quad-live"(b) {
    const parentState = await signIn(b, PEOPLE.parent);
    const teacherState = await signIn(b, PEOPLE.teacher);
    const r = await record(b, { outDir: OUT, device: DESKTOP, state: parentState });
    const s = r.scene;
    // The teacher acts in a hidden (unrecorded) browser.
    const t = await record(b, { outDir: OUT, device: DESKTOP, state: teacherState, record: false });

    await s.goto("/quad");
    await s.caption("Quad: friendly chat spaces for every class, year level and group.", "Quad · community chat");
    await s.wait(2600);
    await s.click(s.page.locator('a[href^="/quad/s/"]', { hasText: "6A families" }).first(), { after: 1200 });
    await s.caption("The 6A families space — the teacher is labelled, so it's clear who's who.");
    await s.wait(2400);

    const spaceUrl = new URL(s.page.url()).pathname;
    await t.scene.goto(spaceUrl);

    await s.caption("Messages arrive live — no refreshing.");
    const teacherBox = t.page.getByRole("textbox").last();
    await teacherBox.fill("Reminder: the science expo is Wednesday at 2 pm in Room 12. Hope to see lots of you there! 🪐");
    await teacherBox.press("Enter");
    await s.wait(2600);

    await s.caption("React with a tap…");
    const last = s.page.locator('[data-message-id], article, li').filter({ hasText: "science expo is Wednesday" }).last();
    await s.point(last);
    await s.wait(500);
    const reactBtn = s.page.getByRole("button", { name: /react|emoji|add reaction/i }).last();
    if (await reactBtn.count()) {
      await s.click(reactBtn, { after: 500 });
      const heart = s.page.getByRole("menuitem", { name: /❤️|heart/i }).or(s.page.getByRole("button", { name: /❤️/ })).first();
      if (await heart.count()) await s.click(heart, { after: 900 });
    }
    await s.caption("…or reply.");
    await s.type(s.page.getByRole("textbox").last(), "Wouldn't miss it! Leo wants to come too 😄", { delay: 45 });
    await s.page.keyboard.press("Enter");
    await s.wait(1800);

    await s.caption("Private messages with teachers, too.");
    await s.click(s.page.getByRole("link", { name: /Direct messages/ }).first(), { after: 1200 });
    const dm = s.page.locator('main a[href^="/quad/s/"]').first();
    if (await dm.count()) await s.click(dm, { after: 1500 });
    await s.wait(2500);
    await t.ctx.close();
    return r.finish("quad-live");
  },

  /** Quad on a phone. */
  async "quad-phone"(b) {
    const r = await record(b, { outDir: OUT, device: PHONE, state: await signIn(b, PEOPLE.parent) });
    const s = r.scene;
    await s.goto("/quad");
    await s.caption("Made for phones first.", "Quad");
    await s.wait(2200);
    await s.scroll(300);
    await s.click(s.page.locator('main a[href^="/quad/s/"]', { hasText: "P&C" }).filter({ visible: true }).first(), { after: 1500 });
    await s.caption("The P&C planning the Christmas BBQ.");
    await s.wait(2500);
    await s.type(s.page.getByRole("textbox").last(), "I can do the 5–6 pm shift on the BBQ 🌭", { delay: 50 });
    await s.page.keyboard.press("Enter");
    await s.wait(2500);
    return r.finish("quad-phone");
  },

  /** Fete: a grandparent scans the QR code and donates on their phone. */
  async "fete-donate"(b) {
    // Find Mia's public page via the parent's view (not recorded).
    const look = await record(b, { outDir: OUT, device: DESKTOP, state: await signIn(b, PEOPLE.parent), record: false });
    await look.scene.goto("/fete");
    const href = await look.page.locator('a[href^="/give/"]').first().getAttribute("href");
    await look.ctx.close();
    const giveUrl = href.split("#")[0];

    const r = await record(b, { outDir: OUT, device: PHONE, state: undefined });
    const s = r.scene;
    await s.goto(giveUrl);
    await s.caption("Grandma scans Mia's QR code from the note that came home.", "Fete · donating");
    await s.wait(2800);
    await s.scroll(420);
    await s.wait(1200);
    await s.caption("Pick an amount, add a message…");
    const fifty = s.page.locator("#donate label", { has: s.page.locator('input[name="preset"][value="50"]') });
    await s.scrollTo(fifty);
    await s.click(fifty, { after: 500 });
    await s.type(s.page.locator('#donate input[name="donorName"]'), "Grandma Jo");
    await s.type(s.page.locator('#donate input[name="donorEmail"]'), "jo@example.com", { delay: 35 });
    await s.type(s.page.locator('#donate textarea[name="message"]'), "So proud of you Mia! Run fast 🌈", { delay: 45 });
    await s.click(s.page.getByRole("button", { name: /Donate \$/ }), { after: 1000 });
    await s.caption("…and pay securely.");
    await s.wait(1600);
    await s.click(s.page.getByRole("button", { name: /^Pay \$/ }), { after: 1500 });
    await s.caption("Thank you! Mia's total — and her class and house points — go up instantly.");
    await s.wait(4000);
    await s.scroll(500);
    await s.wait(2500);
    return r.finish("fete-donate");
  },

  /** Fete: family + student + staff views. */
  async "fete-school"(b) {
    const r = await record(b, { outDir: OUT, device: DESKTOP, state: await signIn(b, PEOPLE.student) });
    const s = r.scene;
    await s.goto("/fete");
    await s.caption("Mia sees her progress, prizes unlocked and how her class is going.", "Fete · for students");
    await s.wait(3000);
    await s.scroll(450);
    await s.wait(2500);
    await s.scroll(450);
    await s.wait(2000);
    await r.ctx.close().catch(() => {});
    const video1 = await r.page.video()?.path();

    const r2 = await record(b, { outDir: OUT, device: DESKTOP, state: await signIn(b, PEOPLE.principal) });
    const s2 = r2.scene;
    await s2.goto("/fete");
    await s2.caption("Staff run the whole campaign from one dashboard.", "Fete · for the school");
    await s2.wait(2000);
    await s2.click(s2.page.locator('main a[href^="/fete/campaigns/"]').first(), { after: 1500 });
    await s2.caption("Live totals and leaderboards for students, classes, year levels and houses.");
    await s2.wait(2000);
    await s2.scroll(500);
    await s2.wait(2500);
    const tabs = ["QR", "Points", "Prizes"];
    for (const name of tabs) {
      const tab = s2.page.getByRole("link", { name: new RegExp(name) }).first();
      if (!(await tab.count())) continue;
      await s2.scroll(-2000, { duration: 500 });
      await s2.click(tab, { after: 1400 });
      await s2.caption(
        name === "QR"
          ? "Print a QR card for every student to take home."
          : name === "Points"
            ? "Award bonus points — best costume, most spirit…"
            : "Know exactly which prize every child has earned.",
      );
      await s2.wait(2600);
    }
    const v2 = await r2.finish("fete-school-b");
    if (video1) fs.renameSync(video1, path.join(OUT, "fete-school-a.webm"));
    return [path.join(OUT, "fete-school-a.webm"), v2];
  },

  /** Gather: the principal arranges next year's Year 4 classes. */
  async "gather-board"(b) {
    const r = await record(b, { outDir: OUT, device: DESKTOP, state: await signIn(b, PEOPLE.principal) });
    const s = r.scene;
    await s.goto("/gather");
    await s.caption("Gather: planning next year's classes, without the spreadsheets.", "Gather · class placement");
    await s.wait(2600);
    await s.click(s.page.locator('main a[href^="/gather/"]', { hasText: "Year 4" }).first(), { after: 1200 });
    await s.click(s.page.getByRole("link", { name: "Students" }).first(), { after: 1200 });
    await s.caption("Teachers add what they know: learning level, support needs, private notes.");
    await s.wait(2800);
    await s.click(s.page.getByRole("link", { name: "Rules & notes" }).first(), { after: 1200 });
    await s.caption("Keep-apart rules, notes from families and every student's friend choices.");
    await s.wait(2200);
    await s.scroll(520);
    await s.wait(1800);
    await s.scroll(-2000, { duration: 500 });
    await s.click(s.page.getByRole("link", { name: "Board" }).first(), { after: 1200 });
    await s.caption("One click suggests balanced classes…");
    await s.wait(1600);
    await s.click(s.page.getByRole("button", { name: "Auto-arrange" }), { after: 2600 });
    await s.caption("…every rule kept, every child with a friend, needs spread fairly.");
    await s.wait(3200);
    await s.click(s.page.locator('main section[aria-label="4A"] button[aria-pressed]').nth(3), { after: 900 });
    await s.caption("Tap a student to see their friends, rules and family notes.");
    await s.wait(3200);
    await s.click(s.page.getByRole("button", { name: "Close" }), { after: 600 });
    await s.caption("Fine-tune by dragging — the balance figures update as you go.");
    await s.drag(
      s.page.locator('main section[aria-label="4A"] li').nth(1),
      s.page.locator('main section[aria-label="4B"]'),
    );
    await s.wait(3200);
    await s.click(s.page.getByRole("link", { name: "Graph" }).first(), { after: 1500 });
    await s.caption("The graph shows every friendship and rule — who's connected to whom, class by class.");
    await s.wait(2600);
    await s.point(s.page.locator('main g[role="button"]').nth(4));
    await s.wait(2600);
    await s.point(s.page.locator('main g[role="button"]').nth(15));
    await s.wait(2600);
    return r.finish("gather-board");
  },

  /** Progress: the principal looks for students who need support, then opens one profile. */
  async "progress-staff"(b) {
    const r = await record(b, { outDir: OUT, device: DESKTOP, state: await signIn(b, PEOPLE.principal) });
    const s = r.scene;
    await s.goto("/progress");
    await s.caption("Progress: learning growth, attendance and wellbeing for the whole school.", "Progress · learning & wellbeing");
    await s.wait(3000);
    await s.caption("Who might need a check-in — and why, in plain words.");
    await s.scroll(330);
    await s.wait(3200);
    await s.caption("NAPLAN proficiency and wellbeing trends at a glance.");
    await s.scroll(560);
    await s.wait(2800);
    await s.caption("PAT growth by class, compared with typical growth.");
    await s.scroll(520);
    await s.wait(3000);
    await s.scroll(-3000, { duration: 700 });
    const showing = s.page.getByLabel("Showing");
    await s.point(showing);
    const year4 = (await showing.locator("option").allTextContents()).find((o) => /Year 4/.test(o));
    if (year4) {
      await showing.selectOption({ label: year4 });
      await s.settle(1200);
      await s.caption("Zoom in on a year level or class.");
      await s.wait(2600);
    }
    await s.click(s.page.locator('main a[href^="/progress/students/"]', { hasText: "Lily Chen" }).first(), { after: 1400 });
    await s.caption("Every student's story across the years: PAT, NAPLAN, grades, attendance, wellbeing.");
    await s.wait(3000);
    await s.scroll(420);
    await s.wait(2600);
    await s.scroll(560);
    await s.wait(2600);
    await s.caption("Private mentoring notes with follow-ups keep everyone on the same page.");
    await s.scroll(700);
    await s.wait(3200);
    return r.finish("progress-staff");
  },

  /** Still screenshots for the gallery. */
  async stills(b) {
    const shots = [
      ["parent", DESKTOP, "/", "home"],
      ["parent", DESKTOP, "/assemble", "assemble-today"],
      ["parent", DESKTOP, "/assemble/payments", "assemble-payments"],
      ["parent", DESKTOP, "/assemble/calendar", "assemble-calendar"],
      ["teacher", DESKTOP, "/assemble/attendance", "assemble-roll"],
      ["parent", PHONE, "/assemble", "assemble-phone"],
      ["parent", DESKTOP, "/quad", "quad-home"],
      ["parent", PHONE, "/quad", "quad-phone"],
      ["principal", DESKTOP, "/quad/moderation", "quad-moderation"],
      ["parent", DESKTOP, "/fete", "fete-family"],
      ["student", DESKTOP, "/fete", "fete-student"],
      ["principal", DESKTOP, "/fete", "fete-staff"],
      ["principal", DESKTOP, "/gather", "gather-rounds"],
      ["parent", DESKTOP, "/gather", "gather-family"],
      ["principal", DESKTOP, "/progress", "progress-dashboard"],
      ["principal", DESKTOP, "/progress/students", "progress-students"],
      ["parent", DESKTOP, "/progress", "progress-family"],
      ["student", PHONE, "/progress", "progress-checkin-phone"],
    ];
    const states = {};
    for (const [who, device, p, name] of shots) {
      states[who] ??= await signIn(b, PEOPLE[who]);
      const ctx = await b.newContext({
        viewport: { width: device.width, height: device.height },
        deviceScaleFactor: 2,
        isMobile: !!device.mobile,
        storageState: states[who],
        locale: "en-AU",
        timezoneId: "Australia/Melbourne",
      });
      const page = await ctx.newPage();
      await page.goto(BASE + p);
      await page.waitForLoadState("networkidle");
      await sleep(600);
      await page.screenshot({ path: path.join(OUT, "stills", `${name}.jpg`), type: "jpeg", quality: 85 });
      await ctx.close();
    }
    // The public donation page (signed out).
    const ctx = await b.newContext({ viewport: { width: PHONE.width, height: PHONE.height }, deviceScaleFactor: 2, isMobile: true, storageState: states.parent });
    const page = await ctx.newPage();
    await page.goto(BASE + "/fete");
    const href = (await page.locator('a[href^="/give/"]').first().getAttribute("href")).split("#")[0];
    await ctx.clearCookies();
    await page.goto(BASE + href);
    await page.waitForLoadState("networkidle");
    await sleep(600);
    await page.screenshot({ path: path.join(OUT, "stills", "fete-give-phone.jpg"), type: "jpeg", quality: 85 });
    await ctx.close();

    // Gather: the teacher-input table and an arranged board (arranges if needed).
    const lctx = await b.newContext({ viewport: DESKTOP, deviceScaleFactor: 2, storageState: states.principal, locale: "en-AU", timezoneId: "Australia/Melbourne" });
    const lp = await lctx.newPage();
    await lp.goto(BASE + "/gather");
    await lp.locator('main a[href^="/gather/"]', { hasText: "Year 4" }).first().click();
    await lp.waitForLoadState("networkidle");
    const board = lp.url();
    await lp.goto(board + "/students");
    await lp.waitForLoadState("networkidle");
    await lp.screenshot({ path: path.join(OUT, "stills", "gather-students.jpg"), type: "jpeg", quality: 85 });
    await lp.goto(board);
    await lp.waitForLoadState("networkidle");
    if (await lp.locator('main section[aria-label="Not placed"]').count()) {
      await lp.getByRole("button", { name: "Auto-arrange" }).click();
      await lp.locator('main section[aria-label="Not placed"]').waitFor({ state: "detached" });
    }
    await sleep(600);
    await lp.screenshot({ path: path.join(OUT, "stills", "gather-board.jpg"), type: "jpeg", quality: 85 });
    await lp.goto(board + "/graph");
    await lp.waitForLoadState("networkidle");
    await lp.locator('main g[role="button"]').nth(4).hover();
    await sleep(500);
    await lp.screenshot({ path: path.join(OUT, "stills", "gather-graph.jpg"), type: "jpeg", quality: 85 });
    // Progress: one student's profile.
    await lp.goto(BASE + "/progress/students?flagged=1");
    await lp.waitForLoadState("networkidle");
    await lp.locator('main a[href^="/progress/students/"]', { hasText: "Lily Chen" }).first().click();
    await lp.waitForLoadState("networkidle");
    await sleep(600);
    await lp.screenshot({ path: path.join(OUT, "stills", "progress-profile.jpg"), type: "jpeg", quality: 85 });
    await lctx.close();
    return [];
  },
};

/* ------------------------------------------------------------------ */

function toMp4(webm) {
  const mp4 = webm.replace(/\.webm$/, ".mp4");
  const poster = webm.replace(/\.webm$/, ".jpg");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", webm, "-c:v", "libx264", "-preset", "slow", "-crf", "26", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", mp4]);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", "2.5", "-i", mp4, "-frames:v", "1", "-q:v", "3", poster]);
  fs.rmSync(webm);
  return mp4;
}

/** Joins two webm clips into one mp4. */
function concat(parts, name) {
  const list = path.join(OUT, ".raw", `${name}.txt`);
  const mp4s = parts.map(toMp4);
  fs.writeFileSync(list, mp4s.map((p) => `file '${p}'`).join("\n"));
  const out = path.join(OUT, `${name}.mp4`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", "-movflags", "+faststart", out]);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", "2.5", "-i", out, "-frames:v", "1", "-q:v", "3", out.replace(/\.mp4$/, ".jpg")]);
  for (const p of mp4s) {
    fs.rmSync(p);
    fs.rmSync(p.replace(/\.mp4$/, ".jpg"), { force: true });
  }
}

(async () => {
  fs.mkdirSync(path.join(OUT, ".raw"), { recursive: true });
  fs.mkdirSync(path.join(OUT, "stills"), { recursive: true });
  const wanted = process.argv.slice(2);
  const names = wanted.length ? wanted : Object.keys(scenes);
  const b = await launch();
  const failed = [];
  for (const name of names) {
    process.stdout.write(`● ${name} … `);
    const t0 = Date.now();
    let result;
    try {
      result = await scenes[name](b);
    } catch (err) {
      console.log("FAILED");
      console.error(err.message.split("\n").slice(0, 6).join("\n"));
      failed.push(name);
      let i = 0;
      for (const c of b.contexts()) for (const pg of c.pages()) {
        await pg.screenshot({ path: path.join(OUT, ".raw", `fail-${name}-${i++}.png`), fullPage: true }).catch(() => {});
        await c.close().catch(() => {});
      }
      continue;
    }
    if (name === "fete-school") concat(result, "fete-school");
    else if (typeof result === "string") toMp4(result);
    console.log(`done in ${Math.round((Date.now() - t0) / 1000)}s`);
  }
  await b.close();
  if (failed.length) console.log("Failed scenes:", failed.join(", "));
  if (!failed.length) fs.rmSync(path.join(OUT, ".raw"), { recursive: true, force: true });
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
