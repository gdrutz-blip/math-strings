# Math Strings: notes for Claude

Math Strings is a teaching site for number strings (short sets of related problems shown one at a time). It is live at https://gdrutz-blip.github.io/math-strings/ (GitHub Pages, built from `main`). Plain HTML, CSS and JS with no build step for the app itself. Read `README.md` and `PLANNING-GUIDE.md` before writing strings: they hold the file format, the modelling tools and what each tool accepts.

## Who it is for
The owner teaches Grade 8 in Ontario and leads a school PD for Grades 4 to 6 on number strings. Most colleagues using the site will not have Claude to talk to, so strings, models and screens must be self-explanatory and simple. Keep PD expectations light.

## Rules
- Write original strings. Never copy published string books or task sheets.
- No student names in any file, ever. Keep the owner's email and personal details private.
- Do not open the owner's Google Form (school account).
- Do not post the copyrighted common task on the site, and do not name the principal or any school contact on the PD page.
- Grade 7 strings are on hold until a Grade 7 teacher uses the app.
- The owner prefers simple, uncluttered screens and wants things removed over added. Ask before adding controls.
- Check every answer in a string and give every problem practice-card responses (see `PLANNING-GUIDE.md`).

## How the repo works
- `strings/*.json`: one file per week, unit or bank. `build.js` combines them into `strings.json`. Never commit a changed `strings.json`: run `git checkout -- strings.json` after any local build.
- `app.js` holds the app and the PD page's six-week plans (`PD.paths`: lists of string ids by grade). `models.js` draws the modelling tools. `styles.css` is the look.
- Test scripts can leave an `undefined/` folder behind. Delete it before committing.

## Working flow
1. Develop on the branch the session names. Commit, push, open a pull request, merge that exact pull request number (use the number the create call returns), then reset the branch: `git fetch`, `git checkout -B <branch> origin/main`, push with `--force-with-lease`.
2. Use `gh api` REST calls (open: `POST repos/gdrutz-blip/math-strings/pulls`; merge: `PUT .../pulls/N/merge` with `merge_method=squash`). `gh pr ...` commands do not work here.
3. Follow the attribution lines and pull request footer the session gives. Put no model name in code or commit messages beyond that.
4. Work in small steps: a few changes, merge, check the live site.

## Deploys
Pushes to `main` publish the site. GitHub sometimes fails the publish step with "No artifacts named github-pages were found". A short wait step is in the workflow to reduce this. If a deploy still fails, start a fresh run with the `workflow_dispatch` API call. Do not re-run failed jobs: that leaves two artifacts and fails again.

## Checking changes
- Models: a node script that loads `models.js` (`global.window = {}`, eval the file, use `window.MSModels.TOOLS`) and renders every `Model:` line and every response `type` in the strings, checking for errors. Number-line responses should land on the problem's answer.
- Browser: Playwright is preinstalled. Run `node build.js`, serve with `python3 -m http.server 8765`, and set localStorage `ms.welcomed` to skip the welcome banner. Keys are prefixed `ms.`.

## Working with the owner
The owner runs lessons and brings back debriefs: the question, what a student said, what they typed and what the board did. Advise how to model it with the existing tools and say plainly if the app needs a change. Report what was checked and what was not.
