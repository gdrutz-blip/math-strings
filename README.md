# Math Strings

An easy number-strings board for Grades 4–8 math. Show one problem at a time, run a think timer,
record student answers (even wrong ones), and model their thinking with an open number line,
ratio table, area model, array, double number line, clock, bar model, strips, base ten blocks, counting or integer tiles, or the student's own words.
Earlier problems stay visible, shrunk down in the column on the left. Teachers pick their grade and a topic,
and the app keeps track of which strings they've done (✓).

Live at **https://gdrutz-blip.github.io/math-strings/**. Plain HTML, CSS and JavaScript; GitHub Pages publishes it on every push (`.github/workflows/pages.yml`), after `build.js` combines the `strings/` files.

## Files

| File | What it is |
|---|---|
| `index.html`, `styles.css`, `app.js` | The app |
| `models.js` | The drawing tools (number line, clock, …) |
| `strings/` | **Your string library**, one `.json` file per week. Every computer that opens the site gets these. |
| `build.js` | The publish step runs this to combine the `strings/` files into `strings.json` (generated; don't edit) |
| `PLANNING-GUIDE.md` | Instructions for a Claude planning chat: the file format and model inputs |

## Free board

**Free board** is at `#/free` (https://gdrutz-blip.github.io/math-strings/#/free), also under **☰ More** and in Settings, marked Beta.
Each free board is a set of pages, and each page grows as you write. When you make one you can paste problems (like Boards): each
starts its own page. ← → / Space, a two-finger swipe or the edge arrows turn pages; → on the last page adds one. The ⋯ menu adds,
duplicates or deletes a page (Undo brings a deleted one back), prints every page, and hides the toolbar.
Tools: **T Text** (click anywhere and type; Esc when done), **＋ Model** (M, or the usual tool keys: N, R, 1–9...), **Move** (Esc; drag
anything, the blue corner resizes, click a selected thing again to change it, ✕ or Delete removes it), **P** pen, **H** highlight,
**A** arrow, **E** eraser, **O** cover, Ctrl+Z undo, **K** random name, **L** hide or show the toolbar. Pen marks drawn on top of something move and
resize with it. Paste a picture with Ctrl+V. Once a model is selected, click an answer to hide it or a label to reword it.
**Y Graph and table** (free board only, `freeOnly` in `models.js`): `y = 2x + 1` · two or three rules `y = 2x + 1 ; y = x + 4` · a range `C = 5g + 20 ; g 0 to 20` ·
points `(0, 1) (2, 5)` or `A(2, 3)` · a pattern `5, 8, 11, 14` · a blank `grid` or `grid 0 to 10` · `; no table`. A rule in `n` is drawn as dots.
**A string on a free board** (⋯ → *Add a string*): the string gets its own page. Its problems sit in a column on the left that stays in view while you scroll;
→ shows the next one and starts the think timer, and once they are all up → goes to the next page. **＋ answer** (or Enter) adds a student answer; tap it to circle it or
cross it out. A model carries the number of the problem it goes with; tap an earlier problem to add to it. *Skip next* shows when the next problem is optional. The last problem marks
the string ✓ done. The regular strings screen is separate and unchanged; runs aren't saved from here, since the board itself keeps the work. (`pg.str` in `free.js`; `pickString` in `app.js`.)
**Save file** on the list of boards backs up one board (**Open a saved file** brings it in, on any computer); Export includes them all.
Code: `free.js`. Boards and pictures are saved in the browser's IndexedDB (`math-strings-free`); boards from the older localStorage `ms.free` move over by themselves.

## Quick board

**⚡ Quick board** (top of the library, beside Getting started) is a blank board for any math problem, not just strings. Type or paste the question
(a word problem is fine; Shift+Enter starts a new line), or paste a picture of it with Ctrl+V (Cmd+V on a Mac)
or the small **📷** beside the question. Then model it with any tool, the pen, or students' answers.

It opens on a clean screen, like a board: no top bar, just the problem and the tools. The **›** arrow on the right
(or →) starts a new problem. The **⋯** in the top corner has: back to the library, new problem, **save these problems
as a board**, the problem list, the pen, clear the board, and *Show all the controls* (the full top bar; *🧼 Clean
view* goes back). Pictures are kept in this browser, so clear the board now and then.

## Boards
**☰ More → 📋 Boards** keeps saved lists of problems (a unit test, a warm-up) that you show on a **clean screen**: the problem at the top, your tools along the bottom, nothing else.

- **Make one ahead of time:** the New board form is at the top of the Boards page. Name it, paste the problems (one per line, or separate longer ones with a blank line) and press *Create and open*. Question numbers like `1.` or `Q3:` are removed for you.
- **Move between problems** with ← → or Space, the arrows at the screen edges, or a two-finger swipe on the trackpad.
- **The ⋯ in the top corner** has: all my boards, edit this board's problems, add a problem, the problem list, the pen, clear answers and models, and *Show all the controls* (the normal top bar and list; *🧼 Clean view* goes back).
- **Pictures:** on the board, use **📷 Add a picture** or paste one with Ctrl+V (a diagram, or a screenshot of the question). When you edit a board's problems, a problem that is only a picture shows as `[picture]`, and work and pictures follow each problem even if you move it.
- **The pen** sits at the top right in the clean view, away from the problem. **✓ Done** puts it away.
- Boards, and any models you make on them, are saved in the browser. **Export** includes them, so they move to another computer with the rest.

The Quick board is the same clean screen for one-off problems. Its ⋯ menu can save what's on it as a board.

## Adding strings

1. **Quick way:** in the app open **☰ More → Import** and drop in a `.json` file (from Claude or from **Export** on
   another computer), or paste a plain list.
2. **Permanent way:** on GitHub, open the `strings` folder → **Add file** → **Upload files**, and drop in the
   week's `.json` file. The site republishes in a minute or two and every computer picks it up.
   Uploading a file with the same name replaces it.

If you edit a string in the app, your edited copy wins on that computer. The library card shows
↺ if you want the website's copy back, and a notice if the website's copy is revised after you edited yours
(**Use website version** or **Keep mine**). 🗑 on a website string only hides it; **Show hidden strings** at the
bottom of the library brings it back.

## Format (for Claude)

```json
{
  "version": 1,
  "strings": [
    {
      "id": "w2-d1-decimals-near-a-whole",
      "title": "Decimals Near a Whole",
      "label": "Day 1",
      "group": "Week 2 · Decimals",
      "tool": "numberline",
      "strategy": "Add a friendly number, then take back the extra.",
      "problems": [
        { "q": "2.5 + 1.5", "a": "4", "notes": "Look for: ... Ask: ..." },
        { "q": "2.5 + 1.9", "a": "4.4", "optional": true }
      ]
    }
  ]
}
```

- `id` is unique and stays the same when a string is revised.
- `tool` is one of: `numberline`, `slide`, `givetake`, `halve`, `tiles`, `split`, `column`, `calc`, `solve`, `strips`, `blocks`, `ratio`, `area`, `array`, `doubleline`, `clock`, `bar`, `text`.
- Problems are written plainly: `38 + 9`, `100 - 76`, `3/4 + 1/3`, `1 1/2 x 4`, `2^3 × 2^4`.
- `a` (answer), `notes`, `strategy`, `keywords`, `connection`, `watchFor`, `wrapUp` are for the teacher only.
  Students never see them.

## Keyboard (while presenting)

`→` / Space / Page Down next · `←` / Page Up back · `T` timer · `K` random name · `A` add answer ·
`Y` try a likely response · `P` pen · `E` eraser · `Ctrl+Z` undo a stroke · `L` problem list · `O` whole-string overview ·
`Enter` finish a model · `Esc` stop typing/drawing · `?` help

Tools: `N` number line · `V` vertical number line · `D` double number line · `R` ratio table · `B` bar · `X` array · `Q` area · `I` tiles · `S` slide · `G` give & take · `F` doubling & halving · `C` calculate · `=` solve · `W` words. The number keys 1 to 9 and 0 still work too.

Number keys add a model (shown on each tool button): `1` Number line · `2` Double number line · `3` Area model · `4` Array ·
`5` Ratio table · `6` Bar model · `7` Tiles · `8` Algorithm · `9` Slide · `0` Words (for anything else).
The other tools (vertical number line, give & take, halving, clock, split, calculate, solve) show in the tool bar when a string uses them, or under **More tools**.

## Model input cheat sheet

| Tool | Type | Draws |
|---|---|---|
| Number line | `38 +10 -1` | start at 38, jump +10, back 1 |
| | `76 >80 >100` | jump *to* 80, then to 100 |
| | `89 ~100` | the gap (distance) from 89 to 100 |
| | `0 +20x3` | three jumps of 20 |
| | `0 +1/4x3 ~2` | fraction jumps (points labeled as fractions); mixed numbers work: `1 1/2 -1/2 -1/4` |
| Vertical number line | `-8 +8 +7` (same typing as the number line) | a thermometer-style line: up is more, down is less |
| | `@100` | mark a point |
| Slide (same difference) | `62 - 49 = 63 - 50` or `62 - 49 > +1` | both numbers sliding together, same gap marked |
| Give & take | `49 + 26 = 50 + 25` or `49 + 26 > +1` | bars showing the amount moving from one number to the other |
| Doubling & halving | `16 x 25 = 8 x 50 = 4 x 100` | rectangle cut and rearranged at each step |
| Ratio table | `bags:apples, 1:7, 10:70, 5:35` · `100:60, 10:6, 5:3, 15:9` · `3:4 x2` (makes 6:8; `3:4 x2 x2` goes on to 12:16, and a step after typed columns works the same way, `3:4, 6:8, x2`; also `÷2`, a fraction like `x18/4`, or a percent like `x110%`, which is ×1.1 and which the arrow shows as typed). Pose it with an unknown, `3:4 ?:18`, then add the scale factor at the end, `3:4 ?:18 x18/4`: the ? stays and the arrow into it shows ×18/4 (it still works once the ? is filled in). Three rows: `juice:water:total, 2:5:7 x5`. Names can have spaces (`juice:total cups`), numbers can be mixed (`13 1/2:18`), money keeps two decimals (`6:7.20 /6` gives 1.20), and `3/3:24/3` shows 1 : 8 | table with ×/÷ arrows; a column made by adding (or subtracting) two others is marked, e.g. 10 + 5 |
| Area model | `30+8 x 7` | split rectangle with partial products |
| | `40-2 x 20` or `40x20 - 2x20` | 40 × 20 with a 2 × 20 strip taken away |
| | `84 / 7 = 70 + 14` · `86 / 7 = 70 + 14 + 2` · `84 / 7` | division as a missing side: 84 split into 70 and 14, sides 10 and 2 (a remainder is hatched) |
| | `2/3 x 3/4` · `1 1/2 x 2/3` · `3 x 2/5` | fraction area model: unit squares cut both ways, the overlap is the product |
| Array | `6 x 5+3` | dot array split into 5 and 3 |
| | `10-1 x 12` or `40x20 - 2x20` | dots with a row/column crossed out |
| Double number line | `miles:hours, 0:0, 60:1, 150:2.5` | two aligned lines (spaced evenly, marked "not to scale", when marks would overlap) |
| Clock | `3/4 + 1/3` | shaded minutes of an hour |
| Standard algorithm | `38 + 9` · `100 - 76` · `2.5 + 1.9` · `24 x 13` | column method with carries / regrouping / partial products |
| Tiles | `12` · `7 + 5` · `12 - 5` · `3 x 4` · `12 / 3` | counting tiles: rows of 10 (each part its own colour), crossed out, or in groups |
| | `3 + -5` · `-2 - 4` · `3 x -2` · `+7 - +3` | integer tiles (yellow +, red −) with zero pairs; any sign on a number gives integer tiles |
| Split by place value | `36 + 47` | tens with tens, ones with ones |
| Calculate | `100 x 0.75 x 1.13` · `$100 x 0.75` (money stays money: $75) · `2 + 3 x (4 - 1)^2` | one step per line in BEDMAS order, the part done next underlined |
| | `3 x 4 + 2, 3 x (4 + 2)` | a comma and space puts up to 8 calculations side by side (5 or more go in two rows) (1,000 stays one number) |
| | `2 + 3 x 4 = 5 x 4 = 20` | a student's own lines; ≠ (in red) marks a line that changes the value |
| Solve | `3x + 5 = 20` · `2(x + 3) = 14` · `5x - 4 = 2x + 8` | each move written under both sides (−5, ÷3) down to x = 5 |
| | `3x + 5 = 20 ; -5 ; /3` · `3x + 5 = 20 ; 3x = 15` | a student's moves, or their own lines (a line with a different answer is marked) |
| Words & equations | `38 x 20 = 40 x 20 - 2 x 20 ; = 800 - 40` | student words or equations; `;` starts a new line |
| Strips (fraction tiles and rods) | `3/4` · `1/2 + 1/4` · `1/2 = 2/4 = 4/8` · `3/4 - 1/3` · `1 = 1/3 + ?` | fraction pieces lined up under a whole strip marked 1 (click the 1 to name the whole); `-` and `?` show the gap |
| | `10 = 7 + 3` · `10 = 6 + ?` · `10 - 7` · `3x4` | coloured rods 1 to 10 (bigger numbers are a train of 10s); `=` or `;` starts a new row |
| Base ten blocks | `347` · `38 + 24` · `82 - 37` · `82 = 7 tens 12 ones` | flats, rods and ones in place columns; adding rings 10 ones to trade for a ten, subtracting trades a ten for 10 ones (dashed) and crosses out what is taken away |
| Bar model | `3/4 of 24` · `24 = 10 + ?` · `Ana: 12; Ben: 12 + 5` · `Juice: 5x2; Water: 5x5` (5x2 is two boxes of 5) | tape diagrams |

**Steps in one box**: type `|` (or the word `then` before an equation) to write a student's next steps under the model, up to 4 parts: `50:30, 5:3 | 5 - 3 = 2 | 50 - 30 = 20`. A tool letter and a space draws a step with that tool: `30 +20 | r 5:3:2 x10`. In the number line and slide tools, `then` before a plain number still means the next jump. Right after `|`, clicking a tool button (or pressing its letter) adds that tool as the next part. Tools without a letter are typed by name: `| split 36 + 47`, `| algorithm 50 - 30`. The hint under the typing box says "| adds a step" for every tool but Words, and the help sheet (`?`) explains it. The free board works the same way: right after `|`, a tool picked from ＋ Model joins the same box, and Shift+Enter starts a new line.

**Tool bar**: Number line, Algorithm and Words always show, with the string's suggested tools. The rest are under More tools ▾, where the small + beside a tool keeps it in the bar (− takes it off). Keyboard letters work for every tool. In Words, Shift+Enter (or `;`) starts a new line.

Click any label on a drawing to replace it with the student's words.

Class lists for the random picker are stored only in the browser, never in this repository.
