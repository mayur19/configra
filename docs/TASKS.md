# Tasks

Everything left to build, grouped into milestones. Sizes are relative: S is a contained change, M touches a few modules, L is a subsystem, XL is a major piece of the engine with its own design work. Every task has a "done when" line that can be checked; most point at one of the bars in docs/SPEC.md section 6.

Task IDs are referenced from code (`notImplemented("CF-301", ...)`) and from the bar runners' "blocked by" output.

Totals: 157 tasks (12 S, 89 M, 47 L, 9 XL).

## Milestones

| Milestone | Tasks | S | M | L | XL |
|---|---|---|---|---|---|
| M01 Language and compiler | 17 | 1 | 10 | 6 | 0 |
| M02 Model IR and indexing | 12 | 0 | 7 | 5 | 0 |
| M03 Exact propagation | 21 | 0 | 7 | 9 | 5 |
| M04 Explanations | 13 | 0 | 6 | 6 | 1 |
| M05 Bill of materials | 11 | 0 | 6 | 5 | 0 |
| M06 3D preview | 13 | 1 | 7 | 5 | 0 |
| M07 Configurator UI | 12 | 2 | 10 | 0 | 0 |
| M08 Sessions, API and server | 12 | 1 | 8 | 2 | 1 |
| M09 Rule authoring tools | 8 | 0 | 4 | 3 | 1 |
| M10 Generators, corpus and runners | 14 | 1 | 10 | 2 | 1 |
| M11 Performance and scale | 10 | 0 | 6 | 4 | 0 |
| M12 Robustness and tooling | 9 | 4 | 5 | 0 | 0 |
| M13 Documentation and release | 5 | 2 | 3 | 0 | 0 |

## M01 Language and compiler

The parser and type checker exist. What is missing is everything that makes the language pleasant and safe to use at scale: good errors, modules, constants, tables, and a formatter.

### CF-101 · M · Error recovery in the parser

Today the parser stops at the first syntax error. Add panic-mode recovery at declaration boundaries (`;`, `}` and declaration keywords) so one pass reports every independent syntax error.

**Done when:** A file with five unrelated syntax errors reports all five with correct positions; a test covers each recovery point; no error is reported twice.

### CF-102 · M · Multiple compile errors per run

Depends on: CF-101

Let the checker continue after a name or type error by giving the bad node an error type that silences follow-on errors. Report errors sorted by position.

**Done when:** Seeded files with planted errors report exactly the planted set, in order; error codes and positions match fixtures.

### CF-103 · L · Module system: import and namespaces

Depends on: CF-102

Add `import "path.cfr" as name;` so large products can be split by module. Names from an import are addressed as `name.option`. Detect cycles, keep positions per file, and make error messages show the file.

**Done when:** A 40,000-option stress set split into 200 files compiles to a model identical (same canonical dump) to the single-file version; cyclic imports give `E_IMPORT_CYCLE` with the cycle listed.

### CF-104 · M · Named constants

Depends on: CF-102

Add `const max_kw = 250;` usable anywhere an integer literal is. Constants may refer to earlier constants with + - * /. Fold them at compile time.

**Done when:** Constants work in domains, sets, rules, quantities and shapes; using a constant before its declaration is `E_UNKNOWN_NAME`; tests cover folding and overflow.

### CF-105 · L · Compatibility tables

Depends on: CF-102

Engineers keep many rules as tables: `table seal_ok (seal, liquid) { lip water; mechanical *; ... }` meaning only listed combinations are allowed (`*` = any). Compile a table to an extensional constraint, not to thousands of rules, and give each row a name usable in explanations.

**Done when:** Tables with 50,000 rows compile in under 1 s; a table is equivalent to the expanded rules on 500 random tiny cases checked with the reference; explanations cite `table/row` names.

### CF-106 · M · Reusable option templates

Depends on: CF-103

Add `template motor_block(prefix) { ... }` with instantiation, so generated families with thousands of near-identical modules can be written compactly. Expansion must keep source positions of the template and of the instantiation.

**Done when:** Instantiating a template 1,000 times compiles to the same model as hand-expanded text; errors inside a template point at both positions.

### CF-107 · M · Canonical formatter

Depends on: CF-102

Write `configra fmt` that prints a rule file in one canonical layout (indentation, spacing, line breaks at 100 columns, comment preservation).

**Done when:** Formatting is idempotent on the whole generated corpus; formatting never changes the compiled model (canonical dump equal before and after); comments survive.

### CF-108 · M · Canonical model dump

Add a stable text dump of a compiled model (options, domains, normalised rule IR, BOM, shapes) used to compare models built in different ways.

**Done when:** Two semantically identical sources that differ only in whitespace, comments and rule order produce the same dump; dumps of the pinned generated sets are stored as fixtures.

### CF-109 · L · Rule normalisation pass

Depends on: CF-108

Normalise rule IR: push negations inward, flatten and/or, turn `x in {all values}` into true, merge comparisons on the same option, detect rules that are always true or always false at compile time and warn.

**Done when:** Normalised rules evaluate identically to the originals on every configuration of 300 tiny sets (checked exhaustively); tautologies and contradictions are reported with `W_TAUTOLOGY` / `E_ALWAYS_FALSE`.

### CF-110 · M · Integer range analysis

Depends on: CF-109

Compute the possible range of every int sub-expression from the domains. Use it to warn about comparisons that can never be true or false and to choose integer widths for the propagator.

**Done when:** Ranges are sound on 10,000 random expressions checked against exhaustive evaluation; warnings appear for planted always-true comparisons.

### CF-111 · M · Overflow semantics

Depends on: CF-110

Define and implement what happens when an expression exceeds 2^31-1 in a rule or quantity. Write it into SPEC 1.2 and make the compiler reject expressions whose range can overflow.

**Done when:** SPEC updated; `E_OVERFLOW` raised for planted cases with exact positions; no false positives on the generated corpus.

### CF-112 · S · Unused option and rule warnings

Depends on: CF-102

Warn about options no rule, BOM line or shape mentions, and about groups that name an option twice.

**Done when:** Warnings listed with positions on fixtures; the example models produce none.

### CF-113 · L · Language server

Depends on: CF-102, CF-107

A small LSP-compatible server over stdio: diagnostics, go-to-definition for options and rules, hover showing domains, completion of option names and enum values.

**Done when:** A scripted LSP session test exercises each request on the example models; responses arrive within 100 ms on the large tier.

### CF-114 · M · Incremental recompilation

Depends on: CF-103

When one imported file changes, recompile only that file and the files that depend on it, and patch the model in place.

**Done when:** Editing one file of a 200-file stress product recompiles in under 300 ms; the patched model's dump equals a full rebuild.

### CF-115 · M · Source maps for compiled rules

Depends on: CF-109

Keep a map from every normalised IR node back to source spans so explanations and the editor can highlight the exact sub-expression that caused a conflict.

**Done when:** For the hand-worked explanation fixtures, the highlighted spans match the expected spans stored in the fixtures.

### CF-116 · L · Conditional options

Depends on: CF-102, CF-301

Add `option x: ... visible when expr;`. A hidden option has no value in the configuration and rules mentioning it are only checked while it is visible. Write the semantics into SPEC 2, extend the reference solver to match, then the engine.

**Done when:** SPEC updated; reference and engine agree on 300 tiny sets with conditional options; BOM lines for hidden options never appear.

### CF-117 · L · Multi-valued options

Depends on: CF-201

Add `option accessories: set of { a, b, c } min 0 max 3;` with `a in accessories` tests and `size(accessories)` in expressions. Model it as bool channels in the network.

**Done when:** Reference extended; engine availability (per member: can be in / can be out) matches it on 300 tiny sets.

## M02 Model IR and indexing

The compiled model is a plain tree. The engine needs a compact, indexed form it can propagate over quickly.

### CF-201 · L · Constraint network representation

Depends on: CF-109

Turn normalised rules into a constraint network: variables with domain bitsets, constraints with typed kinds (clause, table, linear, count, equality), and occurrence lists from each variable to its constraints.

**Done when:** Network built for the stress tier in under 800 ms and under 400 MiB; a round-trip test checks that every constraint accepts exactly the assignments its rule accepts on 300 tiny sets.

### CF-202 · M · Domain bitsets

A domain type for up to 1,000,000 values with fast remove, contains, count, first, next and iteration over set bits, plus an interval representation for wide int domains.

**Done when:** Unit and property tests against a plain array model on random operation sequences; benchmarks for 64-value and 100,000-value domains recorded in the bench report.

### CF-203 · L · Clause extraction

Depends on: CF-201

Detect rules that are clauses over literal tests (`x == v`, `x in S`, bools) and store them as clauses with two-watched-literal support.

**Done when:** At least 80% of generated rules land as clauses; watched-literal propagation matches naive clause evaluation on random states.

### CF-204 · L · Linear constraint form

Depends on: CF-201

Store sums with constant coefficients (`2*a + b <= 300`) as linear constraints with bounds reasoning.

**Done when:** Bounds propagation is sound against exhaustive checks on 2,000 random small linear constraints and removes every value the exhaustive check removes for single constraints.

### CF-205 · M · Count constraint form

Depends on: CF-201

Store `count(...) op k` as a cardinality constraint with counters of true, false and undecided literals.

**Done when:** Propagation agrees with exhaustive evaluation for single count constraints on 5,000 random cases.

### CF-206 · M · Table constraint form

Depends on: CF-105, CF-201

Extensional constraints with compressed rows and support lists for generalised arc consistency.

**Done when:** GAC on single tables matches exhaustive filtering on 2,000 random tables up to 4 columns and 10,000 rows.

### CF-207 · M · Equality and channelling between options

Depends on: CF-201

Handle `a == b` across options with identical domains as a channel, and `a <-> b` between bools, without enumerating value pairs.

**Done when:** Single-constraint propagation is exact on random cases; memory for a 40,000-option chain of equalities stays linear.

### CF-208 · L · Variable and constraint ordering

Depends on: CF-201

Compute orderings used by search (degree, weighted degree seed, module locality) and a decomposition of the network into connected components and biconnected blocks.

**Done when:** Components computed for the stress tier in under 200 ms; tests check component counts on generated sets with known structure.

### CF-209 · M · Model fingerprint

Depends on: CF-108

A stable SHA-256 of the canonical dump so caches and sessions can tell whether a stored result belongs to the current model.

**Done when:** Fingerprint unchanged by formatting and rule reordering; changed by any domain, rule or BOM change; fixtures for each.

### CF-210 · L · Binary model cache

Depends on: CF-201, CF-209

Serialise the compiled network to a binary file keyed by fingerprint so the server can load a stress product without parsing text.

**Done when:** Loading the stress tier from cache takes under 300 ms; the loaded network is identical to a fresh build (deep-equal test); stale caches are ignored.

### CF-211 · M · Option metadata and units

Depends on: CF-102

Add `unit "kW"`, `help "..."`, `hidden` and `order` attributes to options and carry them through to the API.

**Done when:** Attributes appear in GET /api/models/:id; unknown attributes are compile errors; UI shows units.

### CF-212 · M · Derived options

Depends on: CF-201

Allow `derived total_kw: int = motor_kw + aux_kw;` options that the user cannot choose but rules can mention. The engine treats them as functionally defined variables.

**Done when:** Availability with derived options matches the reference (which enumerates derived values by evaluation) on 300 tiny sets.

## M03 Exact propagation

The heart of the product. Availability must be exact (SPEC 2.1) at the large and stress tiers within the budgets in bench/budgets.json.

### CF-301 · XL · Exact propagation engine

Depends on: CF-201, CF-203, CF-204, CF-205

Implement `Propagator.availability`: decide for every value of every option whether a valid configuration with that value exists. Combine fast local propagation (arc consistency over the network) with search to confirm or refute each remaining value, reusing solutions found for one value as supports for others.

**Done when:** Conformance: tiny tier 100% of states, dev and large tiers 100% of ground-truth states (`npm run conformance`).

### CF-302 · L · Arc-consistency propagation queue

Depends on: CF-201

A propagation loop with per-constraint-kind filtering, a priority queue (cheap constraints first), and change events at domain granularity.

**Done when:** Fixpoint reached on the stress tier from the empty session in under 300 ms; result equals a naive fixpoint on 300 tiny sets.

### CF-303 · XL · Support search for unproven values

Depends on: CF-301, CF-302

After propagation, each surviving value still needs a witness. Implement a DFS/conflict-driven search that tries to extend the current state with the value, with restarts, conflict analysis and learned clauses, and cache found solutions as supports for every value they contain.

**Done when:** On the large tier, the empty session is decided completely with at most 5,000 search calls; supports cover at least 95% of available values without a dedicated search.

### CF-304 · XL · Conflict-driven learning

Depends on: CF-303

Record learned clauses from failed searches with first-UIP analysis, minimise them, and keep a bounded learned-clause database with activity-based deletion.

**Done when:** Learned clauses are implied by the model (verified by the reference on tiny sets); search calls on the large tier drop by at least 3x compared with learning off.

### CF-305 · L · Incremental sessions

Depends on: CF-301

Keep solver state between calls in a session: adding a choice reuses the previous fixpoint and supports; withdrawing a choice restores state from a trail rather than recomputing.

**Done when:** A 300-choice session replay (P09) meets its budget; results equal a from-scratch run at every step on 50 large-tier scripts.

### CF-306 · L · Availability of already-chosen options

Depends on: CF-305

SPEC 2.1 asks for alternatives of chosen options as if that one choice were withdrawn. Implement this without one full re-solve per chosen option, using retraction and supports.

**Done when:** Matches the reference on every tiny-tier state with chosen options; P01 still met when half the options are chosen.

### CF-307 · M · Defaults application

Depends on: CF-305

Apply `default` declarations per SPEC 2.2 after each change, in file order, skipping defaults that are unavailable.

**Done when:** Defaults behaviour matches a reference implementation built on the brute-force solver on 300 tiny sets with defaults.

### CF-308 · M · Conflict reporting for inconsistent choices

Depends on: CF-301

When the API receives a choice that makes the session inconsistent, reject it with `E_CONFLICT` and keep the session unchanged.

**Done when:** Planted inconsistent choices are rejected on all tiers; session state after rejection equals the state before.

### CF-309 · L · Component decomposition at runtime

Depends on: CF-208, CF-301

Solve independent components separately and cache their results so a choice in one module does not re-solve the rest of a 40,000-option product.

**Done when:** P02 met on the stress tier; changing one option re-solves only its component (counted in tests).

### CF-310 · XL · Wide integer domains

Depends on: CF-202, CF-204

Make propagation and search work with interval reasoning on int options with up to 1,000,000 values without enumerating them, while still reporting exact per-value availability (as ranges).

**Done when:** A generated set with 200 options of 100,000 values each matches a reference built from interval arithmetic and spot-checked values; memory stays under 512 MiB.

### CF-311 · M · Availability as ranges in the API

Depends on: CF-310

Return availability for int options as sorted disjoint ranges instead of every value, and update the UI to show sliders with gaps.

**Done when:** API schema documented; UI test shows a gap in a slider; tiny-tier conformance still 100% after expanding ranges.

### CF-312 · L · Parallel support search

Depends on: CF-303

Use worker threads to confirm independent values or components in parallel on 4 cores, sharing learned clauses safely.

**Done when:** P03 improves by at least 2.5x on 4 cores versus 1; results identical to the single-thread engine on every conformance case.

### CF-313 · M · Deterministic results under parallelism

Depends on: CF-312

Make the engine's answers (availability, explanations, defaults) independent of thread timing.

**Done when:** 100 repeated runs of the conformance suite with 4 workers produce byte-identical reports.

### CF-314 · L · Optimisation queries

Depends on: CF-303

Add `minimise` / `maximise` objectives (e.g. total price) and an API call for the best completion of the current session.

**Done when:** Optimal values match exhaustive search on 300 tiny sets; on the large tier the call returns a proved optimum or a bound gap within 2 s.

### CF-315 · M · Complete-configuration suggestion

Depends on: CF-305

An API call that completes the current session to a valid configuration, preferring defaults, then the first available value, deterministically.

**Done when:** Completions are valid on every tier; same input gives the same completion; completion of the large tier in under 200 ms.

### CF-316 · M · Engine stats and tracing

Depends on: CF-301

Counters (propagations, search nodes, learned clauses, cache hits) and an optional trace for one call, exposed to the bench and the API.

**Done when:** Stats appear in bench output; the trace of a tiny case is stable and checked as a fixture.

### CF-317 · XL · Stress-tier propagation budget

Depends on: CF-305, CF-309, CF-312

Profile and optimise until P01, P02 and P03 are met on the target machine at full scale.

**Done when:** `npm run bench` on the 4-core target reports P01, P02 and P03 as MET.

### CF-318 · L · Robustness against adversarial rule sets

Depends on: CF-303

Generate rule sets designed to be hard (pigeonhole-like count constraints, long implication chains, many near-duplicate tables) and make sure the engine degrades gracefully with a time limit and a clear `E_TIMEOUT`, never a wrong answer.

**Done when:** Adversarial suite of 50 sets runs with no incorrect availability (spot-checked against the reference where feasible) and every timeout is reported.

### CF-319 · L · Checkable refutations for dead values

Depends on: CF-304

For a value reported unavailable, optionally emit a refutation proof (a sequence of learned clauses ending in a contradiction) and write an independent proof checker.

**Done when:** Every dead value on the large tier gets a proof that the checker accepts; a corrupted proof is rejected.

### CF-320 · M · Session snapshots

Depends on: CF-305

Snapshot and restore a session's solver state so the UI can jump around its history without replaying.

**Done when:** Restoring any of 300 snapshots gives the same availability as a replay; restore under 20 ms on the large tier.

### CF-321 · L · Soft rules and preferences

Depends on: CF-314

Add `prefer` rules with weights used only to rank completions and suggestions, never to hide values.

**Done when:** Completions maximise total preference weight (checked exhaustively on tiny sets); availability unchanged by any preference.

## M04 Explanations

Every unavailable value needs a correct, minimal explanation (SPEC 3), fast.

### CF-401 · XL · Minimal explanations

Depends on: CF-301, CF-304

Implement `Propagator.explain`: for an unavailable value, find a set of rules and current choices that is correct and subset-minimal. Start from the conflict the solver found, then shrink it (deletion-based or QuickXplain-style) using the solver as the oracle.

**Done when:** `npm run explain` passes every case: fixtures, tiny tier and planted dead values on dev and large tiers.

### CF-402 · L · Assumption-based core extraction

Depends on: CF-304

Treat choices and rules as assumptions with selector literals so a failed solve returns an unsatisfiable core directly.

**Done when:** Cores returned for planted dead values are always correct (checker) and on average within 2x of the minimal size before shrinking.

### CF-403 · L · Fast core minimisation

Depends on: CF-402

Implement QuickXplain and a deletion-based fallback with incremental solving, and pick between them by core size.

**Done when:** P06 met on the large tier; minimisation never returns a non-minimal result on the explanation suite.

### CF-404 · M · Preferred explanations

Depends on: CF-401

When several minimal explanations exist, prefer those citing user choices over rules, then fewer items, then rules with messages, deterministically.

**Done when:** On the hand-worked fixtures the chosen explanation matches the preferred one stored in the fixture; repeated runs give the same answer.

### CF-405 · M · Explanation rendering

Depends on: CF-401, CF-115

Turn an explanation into user-facing text using rule messages, falling back to rule source text with option labels substituted.

**Done when:** Golden text for every explanation fixture; no option names leak when labels exist.

### CF-406 · L · Explanations for every unavailable value at once

Depends on: CF-401

An API call that explains all unavailable values of one option, sharing work between them.

**Done when:** Explaining all values of the largest option in the large tier takes under 1 s; every explanation passes the checker.

### CF-407 · M · Conflict explanations for rejected choices

Depends on: CF-308, CF-401

When a choice is rejected with `E_CONFLICT`, include a minimal explanation in the error.

**Done when:** Every planted inconsistent choice gets an explanation the checker accepts.

### CF-408 · L · What-if suggestions

Depends on: CF-401

For an unavailable value, propose the smallest set of current choices to withdraw so it becomes available (a minimal correction set).

**Done when:** Suggestions are minimal (removing fewer choices does not make the value available) on 300 tiny sets, checked with the reference.

### CF-409 · M · Explanation stability across sessions

Depends on: CF-404

The same model, choices and target always give the same explanation, independent of the order choices were made.

**Done when:** Permuting choice order on 500 tiny-tier states never changes the explanation.

### CF-410 · L · Stress-tier explanation budget

Depends on: CF-403, CF-309

Optimise until P07 is met at full scale.

**Done when:** `npm run bench` on the target reports P06 and P07 as MET.

### CF-411 · M · Explanation checker at scale

The checker enumerates cited options by brute force. Make it handle explanations citing up to 30 rules over wide int domains by using the reference only where feasible and a verified alternative otherwise; document its limits.

**Done when:** Checker runs every planted chain on the stress tier in under 60 s total; its verdicts match the brute-force checker wherever both run.

### CF-412 · M · Explanations in the editor

Depends on: CF-113, CF-401

Hovering a dead value warning in the editor shows its explanation with links to the cited rules.

**Done when:** Scripted LSP test returns the explanation for a planted dead value.

### CF-413 · L · Explanations with conditional and multi-valued options

Depends on: CF-116, CF-117, CF-401

Extend explanations and the checker to cover visibility conditions and set options.

**Done when:** Checker extended with fixtures; engine passes them and the tiny-tier cases with the new option kinds.

## M05 Bill of materials

The reference evaluator exists; the production engine does not.

### CF-501 · L · BOM engine

Depends on: CF-201

Implement `compileBom` and `evaluate`: compile the BOM tree once per model, evaluate per configuration, merge and round per SPEC 4.

**Done when:** `npm run bom` passes every fixture and every witness BOM on the tiny, dev, large and stress tiers.

### CF-502 · M · BOM error parity

Depends on: CF-501

Produce the same error codes as the reference (`E_INVALID_CONFIG`, `E_NEG_QTY`, `E_KIND_CLASH`, `E_PACK_CLASH`, `E_DIV_ZERO_RUNTIME`) in the same situations.

**Done when:** Error fixtures pass; a fuzz test of 10,000 random small BOMs agrees with the reference on outcome.

### CF-503 · L · Structured BOM output

Depends on: CF-501

Besides the flat text, return the indented assembly tree with per-level quantities, and a where-used index from part to assemblies.

**Done when:** Flattening the tree reproduces the flat BOM exactly on every witness; where-used is checked on fixtures.

### CF-504 · M · Incremental BOM

Depends on: CF-501, CF-305

Update the BOM after one choice changes without re-walking the whole tree, using dependency lists from options to BOM lines.

**Done when:** P08 met on the stress tier; incremental results equal a full evaluation after every step of 50 scripts.

### CF-505 · M · Partial-configuration BOM preview

Depends on: CF-501

For an incomplete session, return the lines that are already certain (true in every valid completion) and the lines still open.

**Done when:** Certain lines are verified with the reference on 300 tiny sets: every certain line appears in every completion.

### CF-506 · M · Compile-time BOM checks

Depends on: CF-501

Detect at compile time part numbers used with different pack sizes and part/assembly clashes that can occur in some valid configuration.

**Done when:** Planted clashes are reported with positions; no false alarms on the generated corpus.

### CF-507 · L · Price roll-up

Depends on: CF-501

Add `price` per part and per option in the language and compute a priced BOM with exact decimal arithmetic (no floating point).

**Done when:** Prices on fixtures match hand-worked totals to the cent; totals are byte-identical across runs.

### CF-508 · M · BOM export formats

Depends on: CF-503

Export the structured BOM as CSV and as an indented text report, both deterministic.

**Done when:** Golden files for fixtures; exporting the stress-tier witness BOM takes under 500 ms.

### CF-509 · L · Routing and work instructions

Depends on: CF-501

Add optional `operation` lines to assemblies (work centre, minutes as an int expression) and produce a routing per configuration.

**Done when:** Routings for fixtures match hand-worked expectations; totals are exact integers.

### CF-510 · M · BOM differences between configurations

Depends on: CF-503

Show what changes in the BOM between two configurations (added, removed, quantity changed).

**Done when:** Diffs on fixtures match expected output; diff of two stress-tier witnesses in under 300 ms.

### CF-511 · L · Alternates and supersession in the BOM

Depends on: CF-501

Add `part "A" alt "B" when ...` and `supersedes` so a BOM can pick replacement parts by rule, with clear precedence written into SPEC 4.

**Done when:** SPEC updated; reference and engine agree on fixtures and on generated BOMs with alternates.

## M06 3D preview

Only WebGL context setup exists. The preview must draw the configured product and hold its frame budgets.

### CF-601 · M · Camera and controls

Orbit, pan and zoom camera with mouse and keyboard, a fit-to-scene action, and an orthographic toggle.

**Done when:** Playwright test drags the canvas and checks the camera matrix changed as expected; fit-to-scene frames a known scene.

### CF-602 · L · Meshing and drawing primitives

Depends on: CF-601

Generate meshes for boxes and cylinders (with axis), upload them with instancing (one draw per primitive kind), and draw with simple lighting and per-instance colour.

**Done when:** Pixel test: a fixed scene rendered in Chrome with software GL matches a stored reference image within a 1% pixel tolerance; P11 measured.

### CF-603 · M · Depth, picking and highlight

Depends on: CF-602

Pick the primitive under the cursor with an ID buffer and highlight the shape and the options that drive it.

**Done when:** Clicking a known point of a fixed scene selects the expected shape in a Playwright test.

### CF-604 · M · Scene evaluation

Depends on: CF-305

Evaluate shape `when` conditions and dimension expressions for the current session (using defaults or first available values for unassigned options per SPEC 5) and serve them from `/api/models/:id/scene`.

**Done when:** Scenes for fixtures match expected primitive lists; evaluating the large-tier scene takes under 50 ms.

### CF-605 · L · Frame budget at 2,000 primitives

Depends on: CF-602

Make the preview hold P11 with 2,000 primitives in Chrome with software rendering: instancing, frustum culling, no per-frame allocation.

**Done when:** `npm run preview-perf` reports P11 as MET on the target machine.

### CF-606 · M · Level of detail for cylinders

Depends on: CF-602

Choose cylinder segment counts by screen size so large scenes stay within budget without visible faceting up close.

**Done when:** Pixel test at two zoom levels passes; triangle count for the 2,000-primitive scene drops by at least 50% when zoomed out.

### CF-607 · L · Incremental scene updates

Depends on: CF-602, CF-604

Update only the instances whose primitives changed after a choice instead of rebuilding the scene.

**Done when:** `npm run preview-perf` reports P12 as MET; a test checks that unchanged instances are not re-uploaded.

### CF-608 · M · Labels and dimensions overlay

Depends on: CF-602

Draw shape names and the dimension of the driving option as a 2D overlay that follows the camera.

**Done when:** Playwright screenshot test of a fixed scene with labels; labels never overlap the canvas edge.

### CF-609 · M · Context loss and resize

Depends on: CF-602

Handle WebGL context loss and canvas resize without leaking buffers or showing stale frames.

**Done when:** Test forces context loss via the WEBGL_lose_context extension and checks the scene redraws; resize test checks aspect ratio.

### CF-610 · S · Preview fallback

Depends on: CF-602

When WebGL 2 is missing, show a clear message and a 2D top-down outline drawn on a 2D canvas.

**Done when:** Test with WebGL disabled shows the fallback outline for a fixed scene.

### CF-611 · L · Exploded and section views

Depends on: CF-602

Exploded view (shapes moved apart along their group's axis) and a single clipping plane section view.

**Done when:** Pixel tests for both views on a fixed scene.

### CF-612 · M · Shape groups and transforms

Depends on: CF-604

Group primitives with translate and rotate (multiples of 90 degrees) driven by option values.

**Done when:** Scene fixtures with transforms match expected primitive lists; pixel test of one transformed scene.

### CF-613 · L · Geometric clash rules

Depends on: CF-604, CF-201

A rule kind `noclash(shape_a, shape_b)` that is false when the two shapes' boxes overlap in a configuration. It must work in propagation and explanations like any other rule.

**Done when:** Reference extended with box-overlap evaluation; engine matches on 300 tiny sets with clash rules.

## M07 Configurator UI

A plain page that lists options and calls the API. It needs to become something a sales engineer can use all day.

### CF-701 · M · Option widgets by kind

Depends on: CF-311

Proper widgets: segmented buttons for small enums, searchable lists for large ones, sliders with gaps for int ranges, toggles for bools. Unavailable values stay visible but marked.

**Done when:** Playwright tests cover each widget kind on the example models.

### CF-702 · M · Explanation panel

Depends on: CF-405

Clicking an unavailable value shows the rendered explanation, highlights the cited options, and offers the what-if suggestion from CF-408.

**Done when:** Playwright test: clicking a planted dead value in a tiny generated set shows text that names its chain rules.

### CF-703 · M · Large products: virtualised option list

Depends on: CF-701

Render 40,000 options with a virtualised list, group collapsing and search by name or label.

**Done when:** Scrolling the stress-tier product keeps frame time under 16 ms in Chrome (measured by Playwright); search returns in under 100 ms.

### CF-704 · M · Undo, redo and session history

Depends on: CF-305

Keep a history of choices with undo/redo and a list view of what changed.

**Done when:** Playwright test performs 20 changes, undoes 10, redoes 5 and checks state each time.

### CF-705 · M · Keyboard operation and accessibility

Depends on: CF-701

Full keyboard use, focus order, ARIA roles for option widgets, and screen-reader text for availability and explanations.

**Done when:** Automated accessibility checks pass on all pages; a keyboard-only Playwright script completes a configuration.

### CF-706 · M · BOM and price panel

Depends on: CF-503, CF-507

Show the structured BOM, totals and the diff against the previous state.

**Done when:** Playwright test completes the pump model and checks the BOM text equals the reference output.

### CF-707 · S · Saved configurations

Depends on: CF-804

Save, name, reopen and duplicate configurations from the UI.

**Done when:** Playwright test saves and reopens a configuration and gets identical choices.

### CF-708 · M · Compare two configurations

Depends on: CF-510

Side-by-side comparison of two saved configurations: choices, BOM diff and price difference.

**Done when:** Playwright test on two saved pump configurations shows the expected differences.

### CF-709 · M · Responsive layout

Depends on: CF-701

Layout that works from 1280 px wide down to a tablet, with the preview collapsing below the options.

**Done when:** Screenshot tests at three widths.

### CF-710 · S · Loading and error states

Depends on: CF-701

Visible loading states for slow calls and readable errors for every API error code.

**Done when:** Playwright tests for each error code rendered.

### CF-711 · M · Guided selling mode

Depends on: CF-701

A step-by-step mode that asks one group at a time in an author-defined order, skipping groups whose options are already decided.

**Done when:** Playwright test walks the pump model in guided mode and ends with a complete, valid configuration.

### CF-712 · M · Localised labels and messages

Depends on: CF-211

Allow per-language labels and rule messages in a side file, and pick by browser language.

**Done when:** UI test renders the pump model in two languages; missing translations fall back to the source text.

## M08 Sessions, API and server

The server is a thin demo. It needs real sessions, persistence and a stable API.

### CF-801 · M · Server-side sessions

Depends on: CF-305

Session objects held by the server with IDs, so availability updates are incremental instead of re-solving from the full choice list.

**Done when:** API tests create a session, apply 300 choices and check results against stateless calls; idle sessions expire.

### CF-802 · M · API schema and validation

Document every endpoint (request and response JSON) and validate requests strictly, with stable error codes.

**Done when:** Schema file in docs/; tests send malformed requests for each endpoint and get the documented error code.

### CF-803 · M · Model management endpoints

Depends on: CF-210

Upload, list, version and delete models; compile on upload and return all compile errors.

**Done when:** API tests upload the generated stress set, see it listed, and get compile errors for a broken file.

### CF-804 · L · Configuration store

Depends on: CF-209

Persist saved configurations in SQLite with the model fingerprint, and re-validate them when the model changes (still valid, now invalid with explanation, or needs migration).

**Done when:** Tests save 10,000 configurations, change the model, and get the right status for each; store survives restarts.

### CF-805 · XL · Configuration migration between model versions

Depends on: CF-804, CF-401

When a model changes, migrate saved configurations: map renamed options and values, drop removed ones, and repair invalid configurations with the fewest changes.

**Done when:** Migration of 1,000 configurations across a generated model change keeps every still-valid configuration unchanged and repairs the rest minimally (checked with the reference on tiny sets).

### CF-806 · M · Concurrent requests

Depends on: CF-801

Serve concurrent sessions from worker threads without blocking the event loop; one slow solve must not stall other sessions.

**Done when:** Load test with 50 concurrent sessions on the large tier keeps p95 under 3x the single-session time.

### CF-807 · M · Request limits and timeouts

Depends on: CF-806

Per-request time limits for solving and explaining, returning `E_TIMEOUT` with partial information instead of hanging.

**Done when:** Adversarial sets from CF-318 return `E_TIMEOUT` within the limit; no request runs longer than the limit plus 100 ms.

### CF-808 · S · Health and metrics endpoints

Depends on: CF-316

`/api/health` and a plain-text metrics endpoint with request counts, latencies and engine stats.

**Done when:** Endpoints documented and covered by tests.

### CF-809 · M · Batch validation endpoint

Depends on: CF-301

Validate many complete configurations in one call (for order imports), returning validity and explanations for invalid ones.

**Done when:** Validating 100,000 witness-derived configurations of the large tier takes under 60 s; results agree with direct rule evaluation.

### CF-810 · M · Quote document export

Depends on: CF-507, CF-503

Produce a printable HTML quote with the configuration, BOM summary, price and preview snapshot.

**Done when:** Golden HTML for a fixed configuration; snapshot embedded as PNG via the preview.

### CF-811 · M · Session export and import

Depends on: CF-801

Export a session as JSON (model fingerprint plus choices) and import it, refusing mismatched models unless migration applies.

**Done when:** Round trip on 100 large-tier sessions gives identical availability.

### CF-812 · L · Shared live sessions

Depends on: CF-801, CF-806

Two browsers editing one configuration see each other's changes live (server-sent events), with conflicting choices resolved by order of arrival and explained.

**Done when:** Playwright test with two pages applies interleaved choices and both converge to the same state.

## M09 Rule authoring tools

Engineers write the rules. They need tools to find mistakes before sales does.

### CF-901 · L · Rule-set linter

Depends on: CF-301, CF-401

Report dead values (with explanations), options with only one possible value, rules implied by other rules, and rules that never fire. Run on the whole model.

**Done when:** On generated sets, every planted dead value is reported with a checker-approved explanation; implied-rule reports are verified with the reference on tiny sets.

### CF-902 · M · Rule-set unit tests

Depends on: CF-301

A test file format (`expect available a = x after b = y`, `expect bom contains P 2`) and a runner, so authors can pin behaviour.

**Done when:** Runner executes 200 generated test cases on the example models; failures show explanations.

### CF-903 · L · Model diff

Depends on: CF-108, CF-301

Compare two versions of a model: which configurations became invalid, which values became available or unavailable in the empty session, and which BOMs change.

**Done when:** On a generated model with planted changes, the diff reports exactly the planted effects.

### CF-904 · L · In-browser rule editor

Depends on: CF-113

An editor page with syntax highlighting, live diagnostics from the language server, and a side panel that runs the linter.

**Done when:** Playwright test types a rule with an error and sees the diagnostic at the right position within 500 ms.

### CF-905 · M · Coverage of rules by test configurations

Depends on: CF-902

Report which rules were ever the reason a value was unavailable across a set of test sessions.

**Done when:** Coverage on the example models' tests is computed and matches a hand-checked fixture.

### CF-906 · M · Redundant-option detection

Depends on: CF-301

Find options whose value is always determined by others and propose turning them into derived options.

**Done when:** Planted determined options in generated sets are all found; no false positives on 100 tiny sets (checked with the reference).

### CF-907 · XL · Counting valid configurations

Depends on: CF-303

Count valid configurations exactly for tiny and dev models and approximately (with bounds) for large ones, per option value.

**Done when:** Exact counts match brute force on 300 tiny sets; approximate counts on dev sets fall within their stated bounds of exact counts from a slow reference.

### CF-908 · M · Import from spreadsheets

Depends on: CF-105

Import option lists and compatibility tables from CSV files into rule-file syntax.

**Done when:** Round trip CSV -> rules -> model -> CSV is identical for generated tables.

## M10 Generators, corpus and runners

The generator and the runners exist. They need more variety so the engine cannot pass by exploiting the generator's habits.

### CF-1001 · L · More rule shapes in the generator

Add generated tables, derived options, wide int domains, nested implications, disjunctions of three or more tests and long-range rules between distant modules, all still satisfied by every witness.

**Done when:** Each new shape appears in at least 5% of rules on the large tier; witness and dead-value invariants hold (unit tests extended).

### CF-1002 · M · Choice-dependent dead values

Depends on: CF-1001

Plant values that become unavailable only after specific user choices, with the chain citing those choices, so explanations with choices are tested at scale.

**Done when:** Manifest records the triggering choices; the checker accepts the planted explanation; tests verify the value is available before the trigger on tiny sets.

### CF-1003 · M · Planted alternative explanations

Depends on: CF-1001

Plant dead values with two or more disjoint minimal explanations to test that the engine returns one minimal one rather than a union.

**Done when:** Checker confirms each planted alternative is minimal; on tiny sets the reference confirms there are at least two.

### CF-1004 · XL · Hard instance families

Depends on: CF-1001

Generator families designed to stress search: pigeonhole-style count constraints, parity chains over bools and tightly coupled linear constraints. Keep ground truth by construction.

**Done when:** Each family documented in SPEC 6.1 with its invariant; unit tests verify invariants on tiny instances with the reference.

### CF-1005 · M · Corpus build and verify

`npm run corpus` writes the standard corpus (tiers x families x seeds) with manifests, and `corpus-verify` checks every file against a pinned digest list.

**Done when:** Digest list committed; verify fails if any byte changes; build of the full corpus documented with timings.

### CF-1006 · M · Conformance on the stress tier

Depends on: CF-317

Add stress-tier ground-truth states to the conformance runner with a seeded sample of witness prefixes.

**Done when:** Runner reports a stress row; runtime documented.

### CF-1007 · M · Mutation testing of the reference

Prove the runners would catch a wrong engine: run them against deliberately broken engines (drop one rule, flip one comparison, skip withdrawal semantics) and require each to be detected.

**Done when:** Every mutant scores below 100% on conformance or explanations; mutants listed in docs.

### CF-1008 · M · Cross-check the two references

Write a second, independent brute-force solver using a different enumeration order and plain recursion, and run it against `src/reference/brute.ts` on the tiny tier.

**Done when:** Both references agree on availability for every state of 1,000 tiny sets.

### CF-1009 · S · Runner output in machine-readable form

Make every runner write a JSON report with per-case results and a stable summary line format used by the README table.

**Done when:** A script regenerates the README results table from out/*.json.

### CF-1010 · M · Seeded session scripts with withdrawals and switches at scale

Depends on: CF-305

Ground-truth scripts on large tiers that also withdraw and switch choices (staying inside a witness), to test session retraction.

**Done when:** Scripts recorded in the manifest; conformance reports them in a separate row.

### CF-1011 · M · Real-looking product families

Depends on: CF-1001

Add two more made-up families (agricultural sprayers, server racks) with their own vocabulary, BOM structures and shapes.

**Done when:** Generated sets for both families pass all generator invariants; example hand-written models added for each.

### CF-1012 · L · Fuzzing the compiler

A grammar-based fuzzer that produces random valid and invalid rule files and checks the compiler never crashes, always returns a coded error with a valid position, and is deterministic.

**Done when:** One million fuzz cases run without an uncaught exception; any crash found becomes a regression fixture.

### CF-1013 · M · Deep BOM generator

Depends on: CF-501

Generate products with assembly trees ten levels deep and 100,000 BOM lines, keeping expected BOMs from the reference.

**Done when:** Generated deep sets pass the BOM runner's reference self-checks; generation takes under 10 s.

### CF-1014 · M · Explanation runner rows for choice-dependent cases

Depends on: CF-1002

Add a row to `npm run explain` for choice-dependent planted values on dev and large tiers.

**Done when:** Runner reports the row; planted explanations pass the checker in the runner's self-check.

## M11 Performance and scale

Budgets live in bench/budgets.json. Most of them are blocked today; the one that can run (P05) misses badly.

### CF-1101 · L · Fast parser and type checker

Depends on: CF-109

Rewrite the hot paths of lexing, parsing and checking for large files: avoid substring allocation, intern names, skip the enum-domain string joins, and stream the input.

**Done when:** P05 met on the target machine: parse and type-check of the stress tier in under 400 ms.

### CF-1102 · M · Memory profile of the stress tier

Depends on: CF-201

Measure and reduce memory of the compiled model and network: typed arrays, shared domains, no per-node closures.

**Done when:** P10 met: heap after loading the stress tier under 1,024 MiB.

### CF-1103 · L · Engine construction budget

Depends on: CF-201, CF-210

Bring text-to-ready-engine time on the stress tier under budget, with and without the binary cache.

**Done when:** P04 met on the target machine.

### CF-1104 · M · Bench harness improvements

Warm-up runs, multiple seeds, standard deviation, and a comparison against the last committed results to flag regressions.

**Done when:** Bench output shows variance; a planted 20% slowdown is flagged.

### CF-1105 · M · Profiling scripts

Scripts that run a budget under the V8 profiler and write a flame-graph-ready profile.

**Done when:** Documented in docs/PERF.md; profiles produced for P01 and P05.

### CF-1106 · L · Worker-thread solver pool

Depends on: CF-312

A pool of solver workers holding a shared read-only network (SharedArrayBuffer) to avoid copying the stress model per worker.

**Done when:** Memory with 4 workers stays under 1.5x the single-worker figure; P02 met.

### CF-1107 · M · Startup time

Depends on: CF-210

Server start to first answer on the stress tier, using the binary cache.

**Done when:** Under 1.5 s on the target machine, measured by a new bench entry.

### CF-1108 · M · Browser-side performance budget for the UI

Depends on: CF-703

Measure and meet a budget for applying an availability update to the 40,000-option UI.

**Done when:** New budget entry added; Playwright measurement shows it met.

### CF-1109 · L · Profile-guided search heuristics

Depends on: CF-303, CF-1104

Tune variable and value ordering, restart policy and clause deletion on the bench suite without overfitting: tune on even seeds, report on odd seeds.

**Done when:** Median search nodes on odd-seed large sets drop by 30%; no correctness change.

### CF-1110 · M · Deep BOM budget

Depends on: CF-1013, CF-504

Add and meet a budget for evaluating the deep BOM after one choice.

**Done when:** New entry in bench/budgets.json measured as MET on the target machine.

## M12 Robustness and tooling

Things that keep the project honest over time.

### CF-1201 · S · One command for all bars

`npm run bars` runs every runner and prints one summary table; document expected runtime.

**Done when:** Summary printed; exit code is 0 even when bars fail, non-zero only on crashes.

### CF-1202 · M · Determinism audit

Find and remove every source of nondeterminism (Map iteration over insertion of equal keys, Math.random, timing) in the engine, BOM and generator outputs.

**Done when:** Running all runners twice gives byte-identical JSON reports apart from timing fields.

### CF-1203 · M · Linux target check script

A script that checks the target machine (4 cores, Node 22, Chrome for Playwright) and runs the full bar suite with results stamped with machine info.

**Done when:** Script documented; results JSON includes core count, Node version and Chrome version.

### CF-1204 · M · Property-based tests for the evaluator

Random expressions and assignments compared against a second tiny interpreter written from SPEC 1.2.

**Done when:** 100,000 random cases agree; seeds of any failure saved as fixtures.

### CF-1205 · S · Strict TypeScript settings

Turn on `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` and fix the fallout.

**Done when:** Build passes with both flags; no `any` in src/.

### CF-1206 · M · Test coverage reporting

Coverage with Node's built-in coverage for unit tests, with a floor for src/lang, src/model and src/reference.

**Done when:** Coverage report generated; floors of 90% enforced for those directories.

### CF-1207 · M · Crash-safe configuration store

Depends on: CF-804

Make saved configurations survive process kills mid-write (SQLite WAL, transactions) and test it by killing the server during saves.

**Done when:** Kill test with 500 kills never loses an acknowledged save and never leaves a half-written record.

### CF-1208 · S · Log format

Depends on: CF-806

Structured JSON logs with request IDs, levels and timings; no logging of full choice lists at info level.

**Done when:** Log lines validated against a schema in tests.

### CF-1209 · S · Golden-file update tool

A script that regenerates golden files (BOM text, explanation text, scenes) and shows a diff before writing.

**Done when:** Script documented; running it on a clean tree changes nothing.

## M13 Documentation and release

### CF-1301 · M · Rule language guide

Depends on: CF-105, CF-104

A guide for engineers: writing options, rules, tables, BOMs and shapes, with worked examples from the example models.

**Done when:** Every example in the guide is extracted and compiled by a test.

### CF-1302 · M · Engine design document

Depends on: CF-301, CF-401

Explain how propagation, search, learning, sessions and explanations work, with diagrams of the data structures.

**Done when:** docs/ENGINE.md reviewed against the code; every named structure exists.

### CF-1303 · S · API reference

Depends on: CF-802

Generate an API reference page from the schema.

**Done when:** Generated page lists every endpoint and error code.

### CF-1304 · M · Example product catalogue

Depends on: CF-1011

Ten hand-written made-up products of increasing size with tests, used in docs and demos.

**Done when:** All ten compile, have no dead values unless intended, and pass their rule-set tests.

### CF-1305 · S · Release packaging

Depends on: CF-1203

A tarball with built JS, web assets, example models and a start script that works offline on the target.

**Done when:** Tarball builds from a clean checkout; start script serves the UI on the target machine with no network.
