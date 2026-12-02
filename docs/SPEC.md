# Configra specification

This document is the contract for the rule language, the configurator's
behaviour and the checks that decide whether the engine is correct. When the
code and this document disagree, the code is wrong.

## 1. Rule files

A product is described by one `.cfr` file in UTF-8. Comments start with `#`
or `//` and run to the end of the line. Whitespace is insignificant.

```
product "Hydrel C-Series centrifugal pump" version 4

option frame: enum { compact, standard, heavy } label "Frame size";
option motor_kw: int 5..250 step 5;
option seal: enum { lip, mechanical, double_mechanical };
option atex: bool;

rule atex_seal: atex -> seal in { mechanical, double_mechanical }
    message "Hazardous-area pumps need a mechanical seal";
rule compact_motor: frame == compact -> motor_kw <= 45;
rule big_motor_frame: motor_kw >= 160 -> frame == heavy;

default seal = lip;

bom {
  assembly "ASM-FRAME" qty 1 {
    part "FR-C-100" qty 1 when frame == compact;
    part "FR-S-200" qty 1 when frame == standard;
    part "FR-H-300" qty 1 when frame == heavy;
    part "BOLT-M12" qty 4 + 2 * (frame == heavy) pack 10;
  }
  part "MTR-GEN" qty motor_kw / 5;
}

shape base { box size (60, 40, 8) at (0, 0, 4) color "#4a5560"; }
shape motor {
  cylinder radius 6 + motor_kw / 25 length 30 at (0, 0, 20) axis x color "#a83a2c";
}
```

### 1.1 Grammar

```
file       := header decl* EOF
header     := 'product' STRING ('version' INT)?
decl       := option | rule | default | group | bom | shape
option     := 'option' IDENT ':' type ('label' STRING)? ';'
type       := 'bool'
            | 'enum' '{' IDENT (',' IDENT)* '}'
            | 'int' INT '..' INT ('step' INT)?
rule       := 'rule' IDENT ':' expr ('message' STRING)? ';'
default    := 'default' IDENT '=' literal ';'
group      := 'group' STRING '{' IDENT (',' IDENT)* '}'
bom        := 'bom' '{' bomitem* '}'
bomitem    := 'part' STRING 'qty' expr ('when' expr)? ('pack' INT)? ';'
            | 'assembly' STRING 'qty' expr ('when' expr)? '{' bomitem* '}'
shape      := 'shape' IDENT ('when' expr)? '{' prim* '}'
prim       := 'box' 'size' vec3 'at' vec3 ('color' STRING)? ';'
            | 'cylinder' 'radius' expr 'length' expr 'at' vec3
                  ('axis' ('x'|'y'|'z'))? ('color' STRING)? ';'
vec3       := '(' expr ',' expr ',' expr ')'

expr       := implies
implies    := or (('->' | '<->') implies)?          (right associative)
or         := and ('or' and)*
and        := not ('and' not)*
not        := 'not' not | compare
compare    := sum (cmpop sum | 'in' set | 'not' 'in' set)?
cmpop      := '==' | '!=' | '<' | '<=' | '>' | '>='
sum        := product (('+' | '-') product)*
product    := unary (('*' | '/') unary)*
unary      := '-' unary | primary
primary    := INT | IDENT | 'true' | 'false' | '(' expr ')'
            | 'count' '(' expr (',' expr)* ')'
set        := '{' literal (',' literal)* '}' | INT '..' INT
literal    := INT | '-' INT | IDENT | 'true' | 'false'
```

`option`, `rule`, `shape` and group names share one namespace. Keywords are
reserved and cannot be used as names, except that `x`, `y` and `z` are only
keywords after `axis`.

### 1.2 Types

| Expression | Type |
|---|---|
| bool option, `true`, `false`, comparisons, `and`/`or`/`not`/`->`/`<->`, `in` | bool |
| int option, integer literal, `+ - * /`, `count(...)` | int |
| enum option | that enum |

* Enum values are written as bare identifiers and only make sense next to an
  enum option: `frame == compact`, `frame in { compact, heavy }`. An enum
  value that is not in the option's domain is a compile error.
* Two enum options are comparable only if their domains are identical.
* `count(e1, ..., en)` takes bool arguments and is the number that are true.
* In arithmetic a bool is **not** silently an int, with one exception:
  inside a `qty` or a shape dimension, `(bool-expr)` is 1 when true and 0
  when false. This keeps BOM formulas short without weakening rules.
* `/` is integer division rounding towards zero. Division by a constant zero
  is a compile error; division by an expression that is zero in some
  configuration makes the rule false in that configuration and the `qty` an
  error at BOM time.
* `*` needs at least one side to be a constant inside a `rule`. BOM
  quantities and shape dimensions may multiply options.
* Rule bodies must be bool. `qty` and dimensions must be int.

Compile errors carry `line:column` of the first offending token and a stable
code (`E_SYNTAX`, `E_UNKNOWN_NAME`, `E_DUP_NAME`, `E_TYPE`, `E_DOMAIN`,
`E_EMPTY_DOMAIN`, `E_DIV_ZERO`, `E_NONLINEAR`).

### 1.3 Domains

* `bool`: `{false, true}`.
* `enum { a, b, c }`: the listed values in order. Duplicates are an error.
* `int lo..hi step s`: `lo, lo+s, ...` up to and including the largest value
  not above `hi`. `step` defaults to 1. `lo > hi` or `s <= 0` is
  `E_EMPTY_DOMAIN`.

Every option has a finite domain. Domains may be large (`int 0..100000`), and
the engine must not enumerate them blindly.

## 2. Configurations

A **configuration** assigns one domain value to every option. It is
**valid** when every rule evaluates to true.

A **session** holds an ordered list of user choices `option = value`. A
choice is **consistent** if at least one valid configuration agrees with all
choices.

### 2.1 Availability (the exactness bar)

For a consistent session, value `v` of option `o` is **available** exactly
when some valid configuration agrees with all current choices *and* has
`o = v`. Otherwise it is **unavailable**.

This is global consistency, not local consistency. An engine that shows a
value as available when no valid configuration contains it is wrong, and so
is an engine that hides a value that some valid configuration contains. There
is no tolerance: one wrong value in one state fails that state.

For an option the user has already chosen, availability is reported as if
that one choice were withdrawn, so the UI can show which alternatives the
user could switch to without touching anything else.

### 2.2 Defaults

`default o = v` is applied only when the user has not chosen `o` and `v` is
available after all user choices. Defaults are applied in file order and each
applied default counts as a choice for the defaults after it. Defaults never
make a session inconsistent and never override a user choice.

### 2.3 Inconsistent input

The UI only offers available values, but the API accepts any choice. A choice
that makes the session inconsistent is rejected with `E_CONFLICT` and an
explanation (section 3) of why; the session is left unchanged.

## 3. Explanations

When value `o = v` is unavailable, the engine must say why. An explanation is
a pair `(R, C)`: a set `R` of rule names from the model and a set `C` of
current user choices.

An explanation is **correct** when the cited rules alone, with the cited
choices and `o = v`, have no solution over the domains of the options they
mention. Rules that are not cited do not exist for this check.

An explanation is **minimal** when it is correct and removing any single
rule from `R` or any single choice from `C` gives a set that does have a
solution.

Minimal is subset-minimal, not smallest. A value can have several minimal
explanations; any one is accepted. The engine must return a minimal
explanation for every unavailable value and must never return one for an
available value.

Explanations are rendered to the user using the rules' `message` strings,
falling back to the rule's source text.

## 4. Bills of materials

A BOM is computed only for a complete, valid configuration.

1. Walk the `bom` tree in file order. An item whose `when` is false is
   skipped together with its children.
2. Each item's effective quantity is its `qty` multiplied by the effective
   quantities of all enclosing assemblies. A negative quantity is an error
   (`E_NEG_QTY`). A zero quantity drops the item.
3. Assemblies appear in the BOM themselves (as `kind: "assembly"`) in
   addition to their children.
4. Lines with the same part number are merged by adding quantities. An
   assembly and a part may not share a number (`E_KIND_CLASH`).
5. After merging, a line with `pack n` rounds its total up to a multiple of
   `n`. If the same part number appears with different `pack` values
   (a line with no `pack` counts as its own value), that is `E_PACK_CLASH`.
6. The output is sorted by part number (byte order) and printed as
   `<part> <qty>` lines, one per part, LF line endings. Two runs on the same
   input must produce byte-identical output.

## 5. 3D preview

Shapes are boxes and cylinders in millimetres in a right-handed, Z-up
frame. A shape block whose `when` is false is hidden. Dimensions are int
expressions evaluated against the current configuration; while the
configuration is incomplete, unassigned options use their default if one
applies and otherwise the first available value.

The preview must update within one frame of the configuration changing and
must hold the frame budget in `bench/budgets.json` on a scene of 2,000
primitives in Chrome with software rendering.

## 6. The bars

All test data is generated from a seed. Nothing in the bars depends on real
products or real companies; the product families (Hydrel pumps, Kestrun
trucks, Modulor buildings) are made up.

| Bar | How it is checked | Runner |
|---|---|---|
| Exact propagation | Engine availability equals the brute-force reference on every state of seeded choice scripts over generated tiny rule sets; on large sets every witness value is available and every planted dead value is unavailable | `npm run conformance` |
| Explanations | Every returned explanation is correct and minimal per section 3, checked by the explanation checker; covers hand-worked fixtures and planted chains | `npm run explain` |
| BOM | Byte-identical to the reference BOM evaluator on hand-worked fixtures and on every witness configuration of the generated sets | `npm run bom` |
| Speed | Budgets in `bench/budgets.json` at the stated scale on 4 cores; runs below that scale are reported as NOT ELIGIBLE | `npm run bench` |
| Preview | Frame-time budget in Chrome via Playwright | `npm run preview-perf` |

### 6.1 Generated rule sets

`src/gen` builds a rule set from `(family, options, seed)`:

* It first draws `K` **witness** configurations, then only adds rules that
  every witness satisfies. Every value used by any witness is therefore
  available in the empty session, at any scale, without running a solver.
* It then plants **dead values**: for a chosen `A = X` that no witness uses,
  it adds a chain of rules `A == X -> B in S1`, `B in S1 -> C in S2`, ...,
  `Z in Sk -> A != X`, where every `S` avoids all witness values. The chain
  makes `A = X` unavailable, and the chain itself is a known minimal
  explanation. Chains have length 2 to 6 and their options are distinct.
* The manifest written next to the `.cfr` file records the witnesses, the
  dead values with their chains, the expected BOM of each witness, counts
  and a SHA-256 of the rule text.

Tiers:

| Tier | Options | Rules (approx.) | Used for |
|---|---|---|---|
| tiny | 6 to 12 | 10 to 40 | brute-force reference, every state checked |
| dev | 500 | 2,000 | development, ground-truth checks |
| large | 5,000 | 20,000 | ground truth, propagation budget |
| stress | 40,000 | 160,000 | stress budget, memory budget |

### 6.2 Reference implementations

`src/reference` holds deliberately slow, obviously correct code:

* `brute.ts` enumerates configurations depth-first, checking a rule as soon
  as all its options are assigned. It refuses models whose search space is
  over its cap rather than taking hours.
* `bom.ts` evaluates the BOM tree exactly as section 4 reads.

The engine must never import from `src/reference`. The runners use it only
to judge the engine.
