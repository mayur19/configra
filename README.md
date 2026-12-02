# Configra

Configra is a product configurator for things that are hard to get right:
industrial pumps, trucks and modular buildings, where an order is only buildable
if hundreds or thousands of engineering rules agree. Engineers write the rules
once, in a small language of their own. The configurator keeps every choice the
salesperson makes consistent with them. When something is greyed out, it says
exactly why. A finished configuration produces the exact bill of materials and a
3D preview.

The core is a constraint solver written from scratch for this job, with no
solver library. "Consistent" here means globally consistent. If a value is
shown, at least one complete, valid product contains it. If a value is hidden,
none does. Plenty of configurators only check rules locally and let you walk
into dead ends. Not this one.

This is an early-stage project. The language front end, the reference
implementations and the test harnesses are in place. The engine itself mostly
isn't yet. The table below is honest about where things stand.

## Where things stand

| Area | Done | Pending |
|---|---|---|
| Rule language | Lexer, parser, type checker, error codes with line:column, spec in `docs/SPEC.md` | Error recovery, modules, constants, tables, templates, formatter, language server (M01) |
| Model | Compiled model, expression evaluator | Constraint network, domain bitsets, clause/linear/count/table forms, binary cache (M02) |
| Propagation | A naive forward-checking engine for tiny rule sets, used as a baseline | The real engine: exact availability, search with learning, incremental sessions, parallelism (M03) |
| Explanations | The explanation checker (correct + minimal), 10 hand-worked fixtures | Core extraction, minimisation, preferred explanations, what-if suggestions (M04) |
| Bill of materials | Reference BOM evaluator, 8 hand-worked fixtures | The BOM engine, structured output, incremental updates, prices, routings (M05) |
| 3D preview | WebGL 2 context setup, a bench page and a Playwright frame-time harness | Meshing, instanced drawing, camera, picking, incremental updates (M06) |
| UI | A plain configurator page wired to the API | Proper widgets, explanation panel, 40,000-option lists, undo, accessibility (M07) |
| Server | Loopback HTTP server with model listing, availability, explain, BOM and scene endpoints | Sessions, persistence, migrations, concurrency, limits (M08) |
| Authoring tools | None | Linter, rule-set tests, model diff, editor (M09) |
| Test data | Seeded generator for tiny to stress tiers with witnesses and planted dead values | More rule shapes, hard families, choice-dependent cases (M10) |
| Speed | Budgets written down, bench harness | Meeting them (M11) |

All remaining work is in [`docs/TASKS.md`](docs/TASKS.md): 157 tasks in 13
milestones (12 S, 89 M, 47 L, 9 XL). Code that isn't built yet throws an
error naming its task, for example `exact propagation is not implemented yet
(CF-301)`. The bar runners print the same task IDs in their "blocked by"
column.

## Stack

* **Language:** TypeScript on Node 22. The only dev dependencies are `typescript`, `@types/node` and `playwright`.
* **Solver, compiler, BOM engine:** our own code, no third-party solver or parser libraries.
* **Server:** `node:http`, bound to 127.0.0.1.
* **UI:** plain TypeScript and DOM, no framework. The preview uses raw WebGL 2 with no 3D library.
* **Tests:** `node:test` for unit tests, Playwright with Chrome (software GL) for the preview frame budgets.
* **Target machine:** an offline Linux box with 4 cores, 16 GB of RAM and no GPU. Every budget is stated for that machine.

## The bars

Configra is judged by five checks. Each one runs from a single command. All
test data is generated from a seed, and every product, part number and company
name in it is made up.

| Bar | What has to hold | Command | Today |
|---|---|---|---|
| Exact propagation | Availability equals a brute-force reference on every state of seeded choice scripts (tiny tier). On the 500- and 5,000-option tiers, every witness value is available and every planted dead value is not. | `npm run conformance` | **0 / 5,657** (blocked by CF-301) |
| Explanations | Every explanation is correct and subset-minimal, checked independently. Covers hand-worked fixtures, unavailable values on tiny sets and planted dead values on large sets. | `npm run explain` | **0 / 1,004** (blocked by CF-401) |
| BOM | Byte-identical to the reference evaluator on fixtures and on every witness configuration, up to the 40,000-option tier | `npm run bom` | **0 / 104** (blocked by CF-501) |
| Speed | 10 budgets in `bench/budgets.json` at full scale on 4 cores | `npm run bench` | **0 / 10 met** |
| Preview | 2 frame-time budgets with 2,000 primitives in Chrome | `npm run preview-perf` | **0 / 2 met** (blocked by CF-602) |

A few notes on these numbers:

* **The naive engine as a baseline.** `npm run conformance -- --engine naive`
  runs the forward-checking engine. It gets 892 of 5,513 tiny-tier states
  exactly right (16.2%). Across the states it gets wrong, it shows 18,503
  values that no valid product can contain. It never hides a value that is
  possible.
* **The one budget that can already run.** P05 (parse and type-check the
  40,000-option, 160,000-rule tier) takes about 2,100 ms on a development
  laptop, against a 400 ms budget.
* **What counts as met.** A budget only counts as met when it is measured at
  its stated tier on a 4-core machine. Anything else is reported as NOT
  ELIGIBLE.
* **The reference solver.** It lives in `src/reference/brute.ts` and is
  deliberately slow and obvious. The unit tests check it against hand-worked
  cases. They also check every hand-written list of minimal explanations by
  brute force over all subsets of rules and choices.

### How the test data works

`src/gen` builds rule sets in four tiers: tiny (6 to 12 options), dev (500),
large (5,000 options, 20,000 rules) and stress (40,000 options, 160,000 rules).

* **Witnesses.** The generator first draws a few witness configurations and
  only keeps rules that all witnesses satisfy. Every witness value is therefore
  known to be available, even at a size no reference could enumerate.
* **Planted dead values.** It then plants chains like
  `A == X -> B in S1`, `B in S1 -> C in S2`, `C in S2 -> A != X`, which kill
  `A = X`. Each chain is a known minimal explanation.
* **Manifests.** Everything known about a set goes into a manifest next to the
  rule file: the witnesses, the dead values with their chains, and digests of
  the expected BOMs.

## Running it

```
npm install
npm test                         # build + unit tests
npm run serve                    # http://127.0.0.1:8740, the configurator with the example models
npm run bars                     # conformance, explanations, BOM and bench
npm run preview-perf             # preview frame budgets in Chrome
npm run gen -- --tier large --family truck --out corpus
```

Each runner accepts `--seed`. Conformance and explain also accept `--quick`,
which skips the large tier. Full runs take a few minutes and write JSON
reports to `out/`.

The demo server uses the naive engine by default (`CONFIGRA_ENGINE=naive`), so
the page works on the three example models in `models/`. The page tells you it
can still offer values that lead nowhere. Pick slurry on the pump and the
stainless casings stay clickable, even though slurry needs a rubber lining and
the lining is only offered on iron casings.

## Layout

```
docs/SPEC.md          the language, availability, explanations, BOM rules and the bars
docs/TASKS.md         everything left to build
src/lang              lexer, parser, AST
src/model             compiler, model types, evaluator
src/solver            engine interface, naive engine, the (stub) propagator
src/explain           the explanation checker
src/bom               the (stub) BOM engine
src/reference         brute-force solver and reference BOM: the judges
src/gen               seeded rule-set generator
src/runners           conformance, explain and BOM bar runners
src/bench             speed bar
src/server            local HTTP server
web/                  configurator page and preview
models/               three hand-written example products
tests/unit            unit tests
tests/fixtures        hand-worked explanation and BOM cases
tests/perf            Playwright preview benchmark
bench/budgets.json    the speed budgets
```

## Licence

MIT. See [LICENSE](LICENSE).
