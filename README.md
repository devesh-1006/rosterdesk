# RosterDesk

A browser-based monthly roster and coverage planner for multi-brand operations. Built by **Devesh Pillai** · [LinkedIn](https://www.linkedin.com/in/deveshp2004)

## Try it

- **Application** — [RosterDesk on Vercel](https://rosterdesk-devesh-2027.vercel.app)
- **Source** — [GitHub repository](https://github.com/devesh-1006/rosterdesk)
- **Walkthrough** — [3–5 minute demo](demo/rosterdesk-walkthrough.mp4)
- **Design** — [Approach note](docs/approach.md)

The sample workspace includes 36 employees, 30 brands, 6 pods and 3 processes. Exactly 24 brands have one assigned employee. The remaining brands have multiple employees with primary and backup process assignments. Some staff are cross-trained across brands.

## Run locally

Use Node.js 22.13 or newer.

~~~sh
npm ci
npm start
~~~

Open **http://127.0.0.1:4173**. The local server uses SQLite in `.data/rosterdesk.sqlite` and needs no credentials. Set `PORT` to change the port. The first visit creates a private sample workspace in the database.

## Features

- Maintain employees, pods, leads, brands, processes, assignments, operating rules, holidays and absences.
- Configure brand and process weekdays, holiday behavior, daily minimum staffing, fixed or flexible weekly offs, availability, approved leave and comp-offs.
- Generate monthly rosters and inspect company, pod, brand, process and employee calendar views.
- Review daily coverage, unavailable duties, overlapping duties and preference advisories.
- Preview manual duty edits, repair affected days, publish validated rosters and export CSV.
- Export or restore a workspace backup from the team directory.

## Demonstration scenario

1. Start with January 2027 and select **Roster calendar**, then **Plan absence**.
2. Add approved leave for Aanya Rao on January 6. The coverage monitor shows the gaps for Aster & Oak.
3. In **Team directory → Assignments**, add Sara Mathew as a backup for Aster & Oak's Customer Support and Abandoned Cart Conversions.
4. Select **Repair gaps**, review the plan and apply it. The planner rechecks the affected date and preserves other days.
5. Return to the overview, publish the valid roster and export the CSV.

## Architecture

The UI uses plain JavaScript modules, HTML and CSS. `src/core.js` contains the deterministic scheduling and validation logic. The Node API stores ordered workspace records in PostgreSQL on Vercel and SQLite for local development. A randomly generated 256-bit workspace key is kept in browser storage and only its hash is stored in the database. Updates use revision checks to prevent stale writes. The browser retains a recovery cache and reports sync conflicts.

Workspace keys are browser-scoped. Clearing browser storage removes access to that workspace unless a backup was exported. This is a demonstration access model. A production deployment handling real employee data should add authenticated accounts, role-based permissions, audit history, rate limiting and retention controls.

## Deploy on Vercel

1. Import the GitHub repository into a personal Vercel Hobby project.
2. Connect a **Neon Free** Postgres resource through the Vercel Marketplace, or set `DATABASE_URL` to a pooled Neon connection string in the project's environment variables. Keep credentials out of Git.
3. Deploy. Vercel builds `dist/` and deploys `api/workspace.js` as a Node function. The server initializes the schema under a database lock on first use.

Vercel Hobby is for personal, non-commercial use and has usage limits. Select free plans only. See [Vercel Hobby](https://vercel.com/docs/plans/hobby) and [Neon pricing](https://neon.com/pricing).

## Verification

~~~sh
npm test
npm run build
node scripts/browser-check.js
~~~

The browser check starts an isolated local server and exercises generation, filters, absences, conflicts, backups, repair, publication and rule navigation. It uses Brave when installed. Set `BROWSER_PATH` to another Chromium executable if needed. The test uses an in-memory SQLite database.

## Rebuild the demo video

On Windows with a Chromium browser and an installed English speech voice, run the following commands.

~~~powershell
node scripts/capture-demo.js
pwsh -NoProfile -File scripts/narrate.ps1
node scripts/render-demo.js
~~~

The walkthrough uses captured application screens with chapter captions and synthesized narration. Intermediate frames and audio are written to the ignored `artifacts/` directory.

## How I approached the problem

1. **Data model.** Employees belong to pods with a designated lead. Brands also belong to pods. Assignments connect employees, brands and processes with primary or backup priority. Rules connect brands and processes. Absences and holidays are dated records.
2. **Generation.** The planner builds daily requirements from operating calendars and weekday minimums, removes unavailable staff and searches for disjoint sets of qualified employees. It validates the generated result against the same rules.
3. **Staffing patterns.** A dedicated employee can cover multiple qualified processes within one brand duty. Multiple employees can share a process or cover different processes. Each employee can hold one brand duty per day.
4. **Dedicated employee absent.** Validation flags the unavailable duty and missing process coverage. The manager can add a qualified backup and review a targeted repair.
5. **Infeasible demand.** The bounded search falls back to best-effort scheduling and leaves unmet requirements visible. Publication is blocked while mandatory errors remain. Preferences are advisory.
6. **Human control.** Generation, validation and repair are automated. Managers approve changes, choose qualified backups, configure rules and publish the roster.
7. **Growth.** At twice the size I would replace the bounded search with a full constraint solver, move computation to background jobs and add incremental database writes and authenticated collaboration.
8. **Next week.** I would prioritize cross-month weekly-off accounting and a stronger optimization model for fairness, workload and multi-shift coverage.

## Scheduling assumptions

- A duty covers all open processes for which an employee is qualified at one brand on a given day. The model assumes those processes can be pooled within a daily duty.
- Fixed weekly offs and approved absences are mandatory. Flexible weekly offs are selected per calendar week within the chosen month. Partial weeks are evaluated within the month.
- Public holidays are explicitly configured dates. Process holiday settings can inherit the brand calendar or override it.
- The search is bounded and can report an unresolved gap even when a more expensive search might find a solution. Review the conflict queue and adjust assignments when needed.
