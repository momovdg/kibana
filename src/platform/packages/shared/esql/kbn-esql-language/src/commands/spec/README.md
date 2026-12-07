# Autocomplete from specs

The autocomplete of a command is not written by hand. Each command has a **spec**: its syntax
after the command name, as data. The code in this folder (the **engine**) reads any spec and
works out what can come at the cursor.

- A spec lives with its command: `commands/registry/<command>/spec.ts`.
- The engine lives here. It names no command, imports from no command folder, runs the code
  of no command and does not ask which commands there are (`boundary.test.ts` enforces this).
- Validation, `columnsAfter` and the AST are not affected: they are still written per command.

## A spec in one minute

```ts
// commands/registry/limit/spec.ts
/** `LIMIT max_rows [BY grouping1[, ..., groupingN]]` */
export const limitSpec: CommandSpec = [
  slot('constant', { suggestedValues: ['10', '100', '1000'] }),
  optional(
    keyword('BY'),
    repeat(slot('expression', { functions: Location.LIMIT_BY, unique: true }))
  ),
];

// commands/registry/limit/index.ts
export const limitCommand = {
  name: Commands.LIMIT,
  spec: limitSpec,
  …
};
```

A spec is a list of **nodes**, in the order they are written. Nodes that take a value are
**slots**; each slot has a **role** that says what kind of value it takes.

### Nodes (`types.ts`)

| Builder | Meaning |
| :-- | :-- |
| `keyword('BY')` | A keyword of the grammar. The list of keywords is closed (`Keyword`). |
| `word('prefix')` | A word that acts as a keyword but that the grammar reads as a name. |
| `symbol('=')` | One of `=`, `,`, `;`, written once in its place. |
| `slot(role, options)` | A value. See the roles below. |
| `listOf(slot, options)` | One or more of a column or constant slot, separated by commas, with what holds for the list (`unique`, `wildcard`). |
| `optional(keyword, ...nodes)` | A part that may be left out. It starts with a keyword or word. |
| `choice(form, form, ...)` | One of several forms. Each form is a list of nodes. |
| `repeat(...nodes)` | One or more of the same nodes, separated by commas. |
| `several(...nodes)` | The same, with nothing between them (FORK branches). `atMost(n, …)` limits how many. |
| `anyOrder(optional, optional, ...)` | Optional parts in any order, each at most once. `notTogether` keeps pairs apart. |
| `named(slot)` | `[name =] value`: shorthand for a choice with a `newName` slot and `=`. |
| `optionalOneOf(keyword, ...)` | At most one of several keywords (`ASC` / `DESC`). |

### Roles (`roles/<role>/type.ts`)

| Role | Takes | Typical options |
| :-- | :-- | :-- |
| `column` | A column of the query, or a field of an entity. | `types`, `of`, `matchedWith` |
| `newName` | A name for a new column. | `suggestedName` |
| `constant` | A literal value. | `suggestedValues`, `words`, `valuesBy`, `valueToFill`, `placeholders` |
| `expression` | Columns, functions and operators. | `functions` (required), `type`, `prefers`, `single`, `unique`, `aggregates`, `computed` |
| `entity` | Something that exists where the query runs: an index, a policy, a setting. | `entity` (the kind, required) |
| `map` | `{ "key": value }`. | `parameters` or `parametersBy` |
| `subquery` | A query in brackets. | `standsFor` or `continues` |
| `embedded` | A query in another language, to the end of the command. | `language` |

The options are typed per role: an option a role does not have is a compile error. Read the
doc comment of each option in `roles/<role>/type.ts` before using it; each states the fact of
the language it stands for.

A slot can point at another slot of the same spec, by reference to the same object. ENRICH is
the example: the columns after `WITH` are the fields of the policy written for the `policy`
slot.

```ts
const policy = slot('entity', { entity: 'policy' });

export const enrichSpec: CommandSpec = [
  policy,
  optional(keyword('ON'), slot('column', { matchedWith: policy })),
  optional(keyword('WITH'), repeat(named(slot('column', { of: policy })))),
];
```

## How a request is answered

A request goes through two levels. The editor's entry point
(`language/autocomplete/autocomplete.ts`, `suggest`) works at the level of the query: it reads
the query (`readQueryAtCursor`), finds where the cursor is (`locateCursor`: in a comment,
where a command starts, after a word that is no command, in a command name of several words,
after the `?` of a control, or inside a command), lets the code of
that place make the suggestions (`suggestAtPlace`), and orders and ranges them
(`finalizeSuggestions`). Inside a command, it calls the command's autocomplete, which is the
second level and is described here. A name of several words (`LOOKUP JOIN`, `INLINE STATS`)
is finished at the first level, before the command is asked; so is what is written in the
brackets of a branch, which the command hands back (`suggestInBrackets`).

The entry point reads the `spec` the command declares: `createSpecAutocomplete(spec)` in
`spec_autocomplete.ts` runs these steps for every request:

1. **The cursor** (`read/cursor.ts`, `read/tokens.ts`). The text from the command name to the cursor is
   lexed with the ES|QL lexer. The result is the tokens written, the word being typed (if
   any), the brackets open at the cursor, and the cursor position: `at_start`, `in_word` or
   `after_written`.
2. **Entities** (`roles/entity/load.ts`). Each kind of entity the spec names asks the editor
   for what exists (policies, indices, endpoints), once.
3. **Matching** (`read/match.ts`, `read/read_*.ts`, `read/reading.ts`). The tokens are read against the spec. Where the spec has a choice the tokens
   are read each way, so there can be several readings. The result is a list of `Expected`:
   what the spec allows at the cursor (a slot, a keyword, a symbol, a list separator, the end
   of the command). Text that does not follow the spec gives an empty list.
4. **Offering** (`offer/offer.ts`, `roles/`). Each `Expected` is turned into suggestion items. A
   slot is offered by the code of its role; keywords, symbols, the comma and the pipe are
   built by the engine.
5. **Spacing** (`offer/format.ts`). Every item gets its spaces from one table (`SPACING`), by what
   kind of thing it is and by the cursor position. Item builders write no spaces themselves.

Two points in step 3 are worth knowing before reading the code:

- **A value that can be read two ways.** In `STATS x▮`, `x` can be a new name or a column.
  Each role says whether a written value `fits` its slot (a column fits if it exists); the
  readings where the last value fits are kept, or all of them if none fits.
- **What follows a slot.** A slot comes with `then` (what the spec has after it, offered once
  the role says the value is whole, as for an expression) and `afterWord` (what follows the
  word being typed, if that word is already a whole value). This is why `KEEP bytes▮` offers
  `,` and `|` next to any longer column name that starts with `bytes`.

Expressions are not parsed by the engine. The `expression` role finds the expression in the
AST and asks the code all commands share (`definitions/utils/autocomplete/expressions`); the
engine decides only where the expression starts and ends and how its items are spaced.

## Where things are

| File or folder | What it holds |
| :-- | :-- |
| `types.ts` | The vocabulary: the nodes and their builders. It brings in the types of the roles only. |
| `spec_autocomplete.ts` | The entry: `createSpecAutocomplete`. |
| `read/` | What is written up to the cursor (`cursor.ts`, `tokens.ts`), and reading it against a spec (`match.ts`, `read_*.ts`, `reading.ts`); what is written elsewhere in the command (`references.ts`, `rest.ts`, `written_next.ts`). |
| `offer/` | Turning what is expected into items (`offer.ts`, `keyword.ts`, `punctuation.ts`) and all spacing (`format.ts`). |
| `roles/index.ts` | The one table of what each role says: how it is read, what fits it, what it offers. |
| `roles/types.ts` | The slot of every role, as one type. |
| `roles/<role>/` | A role: its slot type (`type.ts`), what it offers (`offer.ts`), and what only it needs. |
| `roles/entity/kinds/` | One file per kind of entity. |
| `roles/embedded/` | Embedded languages: what a language says of itself (`language.ts`) and where each is (`languages.ts`). The languages are in `../languages/` (PromQL); a language spaces its own items. |
| `roles/*.ts` | What several roles share: controls, values to fill in, the word being typed. |

## Adding things

### A command

1. Write `registry/<command>/spec.ts`. Put the declaration in a doc comment above the spec.
2. In the command's `index.ts`, declare it: `spec: <command>Spec`.
3. Add `registry/<command>/scenarios.test.ts` (see Tests).
4. Run `registry/specs.test.ts` and `registry/specs_parse.test.ts`: they pick the spec up by
   its folder.

If the spec cannot say something the command needs, do not add a branch for the command in
the engine. First answer two questions in writing: which fact of the language does the
addition state, and which second command could use it? Without an answer to the first, it is
an accommodation for one command and does not belong in the engine.

### An option on a role

Add it to `roles/<role>/type.ts` with a doc comment that states the fact, read it in the
role's code next to it, and add a guard to `registry/specs.test.ts` if a spec could use it
wrongly in a way the types do not catch.

### A kind of entity

Add the kind to `EntityCapabilities` in `roles/entity/type.ts` and a definition in
`roles/entity/kinds/<kind>.ts` (`EntityKindDefinition`): how the ones that exist are loaded and
listed, and what the kind can say of one that is written (`fields`, `match`, `columns`).

### A role

Add a folder `roles/<role>/` with its slot type (`type.ts`) and its code, name the type in
`roles/types.ts`, and add one entry to the table in `roles/index.ts`. No other engine file
should need to name the role.

## Tests

| Test | What it guards |
| :-- | :-- |
| `registry/<command>/scenarios.test.ts` | What a user sees, through the editor's entry point. `▮` marks the cursor. |
| `__tests__/editor/scenarios/*.test.ts` | Behaviour across commands: columns, expressions, function arguments, spacing around the cursor. |
| `registry/specs.test.ts` | Every spec uses the vocabulary correctly (keywords exist in the grammar, slots point at slots of the same spec, and so on). |
| `registry/specs_parse.test.ts` | What a spec allows is written out and parsed: a spec wider than the grammar fails. It does not catch a spec that is narrower. |
| `spec/boundary.test.ts` | The engine names no command, imports from no command folder, runs no command and does not ask the registry. |
| `spec/types.test.ts` | A wrong spec does not compile. |
| `spec/**/*.test.ts` | Unit tests of the engine's parts, next to each. |

The scenario kit is in `__tests__/editor/`: `createEditor()` gives `at(query)` (what is
offered), `typing(query)` (what is shown while a word is typed) and `choose(query, ...labels)`
(the text after accepting suggestions one after the other). `cluster.ts` is the only fake.

```ts
const editor = createEditor();

expect((await editor.at('FROM logs | LIMIT 10 ▮')).labels).toEqual(['BY', 'New line ⏎', '|']);
expect(await editor.choose('FROM logs | ▮', 'LIMIT', '10', '|')).toBe('FROM logs | LIMIT 10 | ▮');
```

A behaviour fix comes with a scenario that fails before the fix.

## Glossary

The code uses plain words in place of parser terms. This table maps them.

| Here | Usual term |
| :-- | :-- |
| spec | Grammar rule of one command (its right-hand side). |
| node | Grammar symbol or combinator (sequence, optional, alternation, repetition). |
| slot | Non-terminal that takes a value. |
| role | The kind of a slot: what reads it and what completes it. |
| keyword, word, symbol | Terminals. |
| reading | One parse state: a path through the spec that the tokens follow so far. |
| written | Consumed: the part of the input a reading has matched. |
| expected | The follow set at the cursor: what can come next. |
| pending | A reading that treats an expression reaching the cursor as complete, to see what would follow. |
| `then` | What follows a slot, offered once its value is complete. |
| `afterWord` | What follows the word being typed, if that word is already a complete value. |
| fits | Semantic check that tells two readings of the same value apart (does the column exist?). |
| offer | Produce completion items for one expected thing. |
| entity | A resource outside the query (index, policy, inference endpoint, setting). |
| kind | The type of an entity. |
| listed | The values already written in a list, used to offer each once. |

## Decisions

Behaviour that was looked at and decided, so that it is not taken for an oversight. Each has
a scenario unless it says otherwise.

| Where | What happens | Decided |
| :-- | :-- | :-- |
| A snippet with a name to type over (`USER_AGENT ▮`, the suffix of DENSE_VECTOR) | The suggestions do not open again after Tab. | Left so. |
| `(▮)` in a PROMQL query, choosing a function | `(rate(▮))`: what ends with a closing bracket brings no space before another one. A metric keeps its space (`rate(cpu ▮)`): a selector, a range or an operator can follow it. | No space between two closing brackets. |
| `▮FROM logs`, choosing a command | The name is written at the cursor, in front of what is there. | No smart handling: the editor does what it is asked. |
| A word that is no command, then a space (`FROM logs \| FOO ▮`, `FOO ▮`, `FORK (FOO ▮`) | Nothing is offered: no command starts after it, and the command before the pipe does not read it. | Offer nothing. |
| A text that is still open (`WHERE KQL("status: ▮`, `EVAL x = "a ▮`) | An expression offers only what says which part of the text it takes the place of (the key or value of a map). Anything else would be written over the text. | Offer nothing else. |
| FUSE | `WITH` stays last. | Left so. |

