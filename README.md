# Madav HR

An HR application for small and medium companies, from the first application to the last day at work. It is part of Madav Studio.

The project is built by the Madav way of working. New here? Read the onboarding kit: `docs/onboarding-kit.html` in the repository [madavai/madav-project-template](https://github.com/madavai/madav-project-template).

## What it is

One place for a company to hire people, bring them in, and keep their records.
The plan is complete, and its first stage is being built. So far there is the frame: the menu, light and dark, on a computer and a phone. Home shows a greeting that comes from the records, and the other places say that they are built later.
Many companies share the app, and the records show each one its own information alone. Nobody signs in yet, so nothing of a company is shown, but for trying.
Each important act is written into a log of who did what, which nobody can change afterwards.
Emails are trial emails so far: they stand on a page inside the app.
What we build, step by step, and what is still open: `docs/status-report.html`. Download it and open it in a browser.

## How to try it

You need [Node.js](https://nodejs.org), version 26 (22.18 or newer also works), and nothing else. In the project's folder:

```
npm start
```

It fetches what it needs, starts its own PostgreSQL with made-up information, and prints one address. Open that in your browser.
The first time takes longer, and needs the internet.

While it runs, type one of these in the same window and press Enter:

- `greeting Good morning.` puts another greeting into the records. Reload the page to see it.
- `company Seven Kites Travel` lets you be somebody of that made-up company. Two are there, and the window names the address of each one's page.
  Open both: your own shows its name, the other says "This page does not exist". `company` alone: nobody is signed in, and neither page exists.
- Choosing a company stands in for signing in, and the log says so. Open `/log`, the third address the window prints: who did what, searched by person, by day and by kind, and how long it is kept.
- `person Bo Example` lets you be another person of that company.
- `forge` tries to change a line of the log from outside. It is refused, and what was changed by force is found. `check` looks through the whole log.
- `email nobody@example.com` asks for a test email to an address that does not exist. `emails off` switches the sending off, and `emails on` switches it on again.
- `away` takes the records away. Reload the page: it says so, and tries again by itself.
- `back` brings them back. The greeting returns without a reload.

Open `/trial-emails`, the fourth address the window prints: every email the app would send, as it looks. They are trial emails, and none goes to anybody. A press there asks for one.

The second address it prints is a page for us, `/watch`: how the parts of the app are, and what went wrong. When a page tells you a number, you find it there.

Ctrl+C stops it. What you changed is there again at the next start. To begin afresh, stop it and delete the folder `.trying`.

### The trial version

`npm start -- trial` starts it as it stands at the one link where the owner tries the app: it asks for a name and a password, which the window prints. A quiet line on every screen leads to the page where you are somebody, and move the day.
The owner makes that place at Render. How it works: `docs/reference/online.md`.

### Running it for real

`node apps/server/src/main.ts` runs the app without anything for trying. Build the page before with `node apps/server/src/build.ts`. Its settings come from the environment. The first, `HOST`, `PORT` and `PAGE_FOLDER` have to be there:

- `DATABASE_URL`: the address of the records, a PostgreSQL 18, with the role the app asks with. It may see one company at a time. With one that could see more, the app does not start.
- `SHAPE_DATABASE_URL`: the same records, with the role that owns the tables. The app gives them their shape by itself with it. How the two roles are made: `docs/reference/records.md`.
  Without it the app changes nothing, and says so when something is missing.
- `APP_PASSWORD`: in the place of `DATABASE_URL`. With it and the address above, the app makes its own role by itself.
- `HOST` and `PORT`: where the app answers.
- `PAGE_FOLDER`: the folder with the built page.
- `LOG_PAGE`: `on` opens the log of who did what to everybody of a company. Leave it out until there are rights.
- `EMAIL_WAY`: how emails are sent. `trial` is the only way yet: they go to the page `/trial-emails`, which everybody who can open the app can read. Without it none goes out, and they wait.
- `ALARM_EMAIL`: the address an alarm goes to. Without it an alarm stands on the page `/watch` and in the server's log alone.
- `TRIAL` and `TRIAL_PEOPLE`: the trial version, and who may open it. Never for real people.
- `WATCH_PAGE`: `on` hands out the page `/watch` to everybody who can open the app. Leave it out otherwise.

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
