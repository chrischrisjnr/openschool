# Help build Open Schools

Open Schools is built in the open so every school benefits from every improvement.
You don't need to be a programmer to help — teachers, parents, designers and
people who just care about schools are all welcome.

## Ways to help

### 💬 Tell us what your school needs
Parents, teachers, office staff, principals and P&C members know what's missing.
[Suggest an idea](https://github.com/chrischrisjnr/openschool/issues/new?template=idea.yml)
or [report something that isn't working](https://github.com/chrischrisjnr/openschool/issues/new?template=bug.yml).
Please never post real student or family names, photos or contact details.

### 🏫 Try it at your school
Thinking about a pilot for a class, a P&C or your next fun run? Open an issue and
tell us about your school (size, state, what you use now) — we'd love to help.

### 🎨 Design, writing and accessibility
The apps use GitHub's [Primer design system](https://primer.style). Improve a
screen, simplify wording for families, test with a screen reader, or check
things work on older phones. Plain-language copy and accessibility fixes are
some of the most valuable contributions.

### 🌏 Translations
Many families speak a language other than English at home. Help us add
translations (see the roadmap below).

### 🧑‍💻 Code
1. Install [Node.js](https://nodejs.org) 20 or newer.
2. Fork and clone the repository, then run:

   ```bash
   npm install
   ```

   ```bash
   npm run demo
   ```

3. Open http://localhost:3000 and sign in as anyone with one click.
4. Read [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) — it explains the
   folders, permissions model and conventions.
5. Before opening a pull request, check everything passes:

   ```bash
   npm run lint
   ```

   ```bash
   npm test
   ```

Prefer not to install anything? The repository includes a dev container, so
**Code → Codespaces → Create codespace** on GitHub gives you a ready-to-go
environment in your browser.

## Good things to work on

The [roadmap in the README](./README.md#whats-next) lists the bigger pieces:
notifications, editable term dates, parent–teacher interview booking, multi-server
chat and translations. Issues labelled
[`good first issue`](https://github.com/chrischrisjnr/openschool/labels/good%20first%20issue)
are small and well explained.

## Ground rules

- **Children's privacy comes first.** Collect as little data as possible, keep
  permissions tight (see the audience model in `src/lib/audience.ts`), and never
  add tracking or advertising.
- **Plain language.** Write for a busy parent on a phone, not for IT staff.
- **Accessible by default.** Keyboard, screen reader and colour-contrast friendly.
- **Open source, always.** The code is licensed under [AGPL-3.0](./LICENSE): anyone
  running a modified version for others must share their changes.
- Be kind. We're all here for the kids.
