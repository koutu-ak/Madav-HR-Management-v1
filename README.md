# Madav HR

An HR application for small and medium companies, from the first application to the last day at work. It is part of Madav Studio.

The project is built by the Madav way of working. New here? Read the onboarding kit: `docs/onboarding-kit.html` in the repository [madavai/madav-project-template](https://github.com/madavai/madav-project-template).

## What it is

One place for a company to hire people, bring them in, and keep their records.
The plan is complete, and its first stage is being built. So far there is the frame: the menu, light and dark, on a computer and a phone. Home shows a greeting and what a new company does next, and the other places say that they are built later.
A company comes in by an invitation from us, and sets itself up with three questions: its name, its country, and about how many people.
Many companies share the app, and the records show each one its own information alone. One signs in with an email address and a code that comes by email, without a password.
Each important act is written into a log of who did what, which nobody can change afterwards.
Emails are trial emails so far: they stand on a page inside the app.
What we build, step by step, and what is still open: `docs/status-report.html`. Download it and open it in a browser.

## How to try it

You need [Node.js](https://nodejs.org), version 26 (22.18 or newer also works), and nothing else. In the project's folder:

```
npm start
```

It fetches what it needs, starts its own PostgreSQL with made-up information, and prints one address. Open that in your browser.
Type `amina@example.com`. The code stands on the page of the trial emails, which the sign-in page leads to. Type it, and the app opens. At the top stands who is signed in, and the way out.
The first time takes longer, and needs the internet.

While it runs, type one of these in the same window and press Enter:

- `greeting Good morning.` puts another greeting into the records. Reload the page to see it.
- `left bo@example.com`: Bo has left. Whoever is signed in as Bo is out, and no code comes any more.
- `forge Seven Kites Travel` tries to change a line of that company's log from outside. It is refused, and what was changed by force is found. `check` with the name looks through the whole log.
- `email nobody@example.com` asks for a test email to an address that does not exist. `emails off` switches the sending off, and `emails on` switches it on again.
- `away` takes the records away. Reload the page: it says so, and tries again by itself.
- `back` brings them back. The greeting returns without a reload.

The window names everybody one can be. Two companies are there, and a page for each: your own shows its name, the other says "This page does not exist". `eli@example.com` works for both, and chooses.
Open `/settings` as Amina or Chen, the first person of each: the company's name, its country and what follows from it.
Open `/log` as one of them: who did what, searched by person, by day and by kind, and how long it is kept. `/trial-emails`: every email the app would send, as it looks. None goes to anybody.
`/watch` is a page for us: how the parts of the app are, and what went wrong. When a page tells you a number, you find it there.

Ctrl+C stops it. What you changed is there again at the next start. To begin afresh, stop it and delete the folder `.trying`.

### The trial version

`npm start -- trial` starts it as it stands at the one link where the owner tries the app: it asks for a name and a password, which the window prints. A quiet line on every screen leads to the page that says who you can sign in as, and where you move the day.
There you also invite a new made-up company: the email stands on the page of the trial emails, and its button leads to the three questions. `docs/reference/setting-up.md`
The owner makes that place at Render. How it works: `docs/reference/online.md`.

### Running it for real

`node apps/server/src/main.ts` runs the app without anything for trying. Build the page before with `node apps/server/src/build.ts`. Its settings come from the environment. The first, `HOST`, `PORT` and `PAGE_FOLDER` have to be there:

- `DATABASE_URL`: the address of the records, a PostgreSQL 18, with the role the app asks with. It may see one company at a time. With one that could see more, the app does not start.
- `SHAPE_DATABASE_URL`: the same records, with the role that owns the tables. The app gives them their shape by itself with it. How the two roles are made: `docs/reference/records.md`.
  Without it the app changes nothing, and says so when something is missing.
- `APP_PASSWORD`: in the place of `DATABASE_URL`. With it and the address above, the app makes its own role by itself.
- `HOST` and `PORT`: where the app answers.
- `PAGE_FOLDER`: the folder with the built page.
- `LOG_PAGE`: `on` opens the log of who did what, so far for the first person of each company alone.
- `EMAIL_WAY`: `trial` is the only way yet: emails go to the page `/trial-emails`, which everybody who can open the app can read, with the codes to sign in.
  So with it the app starts only where `HOST` is this computer alone, such as `127.0.0.1`, or with `TRIAL`. Without it none goes out, and they wait: then nobody gets a code, and nobody can sign in. `ALARM_EMAIL`: the address an alarm goes to.
- `TRIAL` and `TRIAL_PEOPLE`: the trial version, and who may open it. Never for real people.
- `FRONT_DOORS`: how many doors of the hosting service stand before the app. Without it, none.
- `WATCH_PAGE`: `on` hands out the page `/watch` to everybody who is signed in. Leave it out otherwise.

`node apps/server/src/invite.ts somebody@example.com https://app.example.com` invites a company. It needs `SHAPE_DATABASE_URL`: `docs/reference/setting-up.md`.
`node apps/server/src/changes.ts` prints the list of changes to the records, and when each ran. It needs `DATABASE_URL` alone.

It is not live anywhere yet. The settings for the trial version at Render: `apps/server/render.yaml`.

### Trying every screen by itself

`npm run walks` starts the app and tries it in a real browser, on a computer and a phone, in light and dark. `npm run walks -- greeting` runs one alone.
The first time, fetch the browser with `npx playwright install chromium`. It needs Linux or macOS.
When one is red, its picture is in `apps/web/test/walks/results/`. More: `docs/reference/walks.md`.

## Where things are

- `docs/`: what we build and why, the plan, and the status.
- `apps/web`: the screens. `packages/ui`: the objects they are made of, in the look of the theme. `apps/server`: the program that runs and puts the parts together.
- `packages/rules`: what is answered. `packages/records`: the stored information. `packages/shared`: the wording, and what the parts send each other.
- `design/`: the look, the Madav House theme.
- `tools/`: the checks that guard the project.
