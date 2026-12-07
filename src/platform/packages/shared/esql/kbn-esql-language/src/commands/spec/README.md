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

A request goes through two levels. The **query level** finds where the cursor is and which
code answers there. The **command level** is asked only where the cursor is inside a command:
it reads that command's spec. Paths below are from the package's `src/`.

```
suggest(fullText, offset, callbacks)                language/autocomplete/autocomplete.ts
│
├─ 1  readQueryAtCursor      → QueryAtCursor        language/autocomplete/query_at_cursor.ts
├─ 2  locateCursor           → CursorPlace          language/autocomplete/cursor_place.ts
├─ 3  suggestAtPlace, by the kind of place          language/autocomplete/autocomplete.ts
│      ├─ comment, unknownCommand → nothing
│      ├─ commandStart → suggestCommandNames        language/autocomplete/places/command_start.ts
│      ├─ commandName  → nameBeingWritten           language/autocomplete/places/command_name.ts
│      ├─ control      → suggestControls            language/autocomplete/places/control.ts
│      └─ inCommand    → suggestInsideCommand       language/autocomplete/places/inside_command.ts
│            │  the command's `spec`, from the registry
│            ▼
│         createSpecAutocomplete(spec)              commands/spec/spec_autocomplete.ts
│            ├─ a  readCursor    → Cursor           commands/spec/read/cursor.ts
│            ├─ b  loadEntities  → context          commands/spec/roles/entity/load.ts
│            ├─ c  matchSpec     → Expected[]       commands/spec/read/match.ts
│            └─ d  offerAtCursor → items            commands/spec/offer/offer.ts
│                     └─ suggestInBrackets: a branch asks the query back, at step 3
│
└─ 4  finalizeSuggestions    → ordered, with ranges language/autocomplete/finalize.ts
```

### The query level

The entry is `suggest` in
[`language/autocomplete/autocomplete.ts`](../../language/autocomplete/autocomplete.ts),
exported from `language/index.ts`. It names no command.

| Step | File | What goes in | What comes out |
| :-- | :-- | :-- | :-- |
| 1. `readQueryAtCursor` | [`query_at_cursor.ts`](../../language/autocomplete/query_at_cursor.ts) | The text and the offset. | `QueryAtCursor`: the text up to the cursor, its tokens, its tree (`root`), the command and option the cursor is in (`astContext`), and the header commands that end before the cursor. The query is parsed once, here. |
| 2. `locateCursor` | [`cursor_place.ts`](../../language/autocomplete/cursor_place.ts) | `QueryAtCursor`. | A `CursorPlace`: one of `comment`, `unknownCommand`, `commandStart`, `commandName`, `control`, `inCommand`. It reads the query only, and asks Kibana nothing. |
| — `kibanaResourcesFor` | [`kibana_resources.ts`](../../language/autocomplete/kibana_resources.ts) | `QueryAtCursor` and the editor's callbacks. | `KibanaResources`: columns, license, product, controls. Nothing is asked when it is made: each is asked when a place needs it, and once. |
| 3. `suggestAtPlace` | [`autocomplete.ts`](../../language/autocomplete/autocomplete.ts) | The place, the query, the resources. | The suggestions, and the place they were made for. One `switch` on the kind of place; each kind has its file in [`places/`](../../language/autocomplete/places/). |
| 4. `finalizeSuggestions` | [`finalize.ts`](../../language/autocomplete/finalize.ts) | The suggestions, the place, the query. | The final list: ordered for the place, without the new line on an empty line, and each item with the text it takes the place of (`attachReplacementRanges` in `utils/prefix_range.ts`). |

What each kind of place does at step 3:

| Place | Where the cursor is | Answered by |
| :-- | :-- | :-- |
| `comment` | In a comment. | Nothing is offered. |
| `unknownCommand` | After a word that is no command (`FROM logs \| FOO ▮`). | Nothing is offered. |
| `commandStart` | Where a command starts: an empty query, after a pipe, at the start of brackets. | `suggestCommandNames` ([`places/command_start.ts`](../../language/autocomplete/places/command_start.ts)): the names from the registry that can start there (`registry/command_names.ts`), filtered by the commands' metadata (`registry/gates.ts`), plus the recommended queries at the start of a query. |
| `commandName` | In a name of several words, after the first (`LOOKUP ▮`, `INLINE ST▮`). | `nameBeingWritten` ([`places/command_name.ts`](../../language/autocomplete/places/command_name.ts)): what is left of the name. A spec starts after the whole name, so the command is not asked. |
| `control` | Right after `?` or `??`. | `suggestControls` ([`places/control.ts`](../../language/autocomplete/places/control.ts)). It runs steps 1 to 3 again on the query without the marks, to learn which kind of control the place takes. |
| `inCommand` | Inside a command, after its name. | `suggestInsideCommand` ([`places/inside_command.ts`](../../language/autocomplete/places/inside_command.ts)): the handover to the spec, below. |

### The handover: from the query to the spec

`suggestInsideCommand` is the only code that connects the two levels. It does three things.

1. **It finds the spec.** `esqlCommandRegistry.getCommandByName(command.name)` returns the
   command's definition. The definition has a `spec` field, set in
   `commands/registry/<command>/index.ts` from `commands/registry/<command>/spec.ts`. There is
   no autocomplete function per command.
2. **It prepares what the command may know and ask.** Both types are in
   `commands/registry/types.ts`.
   - `ICommandContext` (`context`): what is known of the query around the command. The columns
     at the cursor, what the functions written in the command need, the product, the commands
     written before this one (`precedingCommandNames`), the named subqueries, and whether the
     cursor is in a subquery.
   - `ICommandCallbacks` (`forCommand`): what the command can ask for. Columns by type, a name
     for a new column, the columns of another query, the license check, the editor's own
     callbacks (`resources`), and `suggestInBrackets`.
3. **It calls the engine.**
   `createSpecAutocomplete(definition.spec)(fullText, command, forCommand, context, offset)`.
   The engine gets the full text, the AST node of the command, the two objects above and the
   offset. It gets nothing else of the query.

`suggestInBrackets` is the one way back. A command whose brackets hold commands (a branch of
`FORK`, a subquery in `FROM`) cannot offer what is in them, because that is a query. Its role
calls `suggestInBrackets` with where the brackets start. `locateCursorInBrackets`
([`places/inside_brackets.ts`](../../language/autocomplete/places/inside_brackets.ts)) then
finds the place of the cursor inside the brackets, as one of the same `CursorPlace` kinds, and
`suggestAtPlace` answers it as any other place. The place found in the brackets is returned
with the suggestions, so step 4 orders and ranges them for that place and not for the outer
command.

### The command level

`createSpecAutocomplete(spec)` in [`spec_autocomplete.ts`](spec_autocomplete.ts) runs these
steps for every request. It reads the spec it is given and names no command.

| Step | Files | What goes in | What comes out |
| :-- | :-- | :-- | :-- |
| a. `readCursor` | [`read/cursor.ts`](read/cursor.ts), [`read/tokens.ts`](read/tokens.ts) | The text up to the cursor, the command node, and the query level's lexer reading of that text (`QueryAtCursor.lexed`): the text is not lexed a second time. | `Cursor`: the tokens written after the command name (ES\|QL lexer), the word being typed if any, the brackets open at the cursor, whether the cursor is in an open text, and the position: `at_start`, `in_word` or `after_written`. |
| b. `loadEntities` | [`roles/entity/load.ts`](roles/entity/load.ts), [`roles/entity/kinds/`](roles/entity/kinds/) | The spec, the callbacks, the context. | The context, with what exists for each kind of entity the spec names (policies, indices, endpoints), kept by kind in `context.entities` (`KnownOfQuery`, the engine's own type over `ICommandContext`). Each kind asks the editor once. |
| c. `matchSpec` | [`read/match.ts`](read/match.ts), [`read/read_nodes.ts`](read/read_nodes.ts), [`read/read_slot.ts`](read/read_slot.ts), [`read/reading.ts`](read/reading.ts) | The spec, the tokens, the word, and `fits` from [`roles/index.ts`](roles/index.ts). | A list of `Expected`: what the spec allows at the cursor. Each is a `slot`, a `keyword`, a `word`, a `symbol`, a `separator` or the `end` of the command. The list is empty where the text does not follow the spec. |
| d. `offerAtCursor` | [`offer/offer.ts`](offer/offer.ts) | The `Expected` list and an `OfferContext` (query, command, callbacks, context, cursor, references). | The suggestion items. A slot is offered by the code of its role (`offerSlot` in `roles/index.ts`, then `roles/<role>/offer.ts`). Keywords come from [`offer/keyword.ts`](offer/keyword.ts); symbols, the comma, the pipe and the new line from [`offer/punctuation.ts`](offer/punctuation.ts). |

Three things support these steps:

- **The table of roles** ([`roles/index.ts`](roles/index.ts)). For each role it says how a
  slot is read (step c), whether a written value fits it (step c), and what it offers
  (step d). The engine reaches the code of a role only through this table.
- **References** ([`read/references.ts`](read/references.ts)). What is written elsewhere in
  the command for the slots that other slots point at, such as the names already listed. They
  are read when a slot first asks for them.
- **Spacing** ([`offer/format.ts`](offer/format.ts)). Every item gets its spaces from one
  table (`SPACING`), by what kind of thing it is and by the cursor position. Item builders
  write no spaces themselves.

Two points in step c are worth knowing before reading the code:

- **A value that can be read two ways.** In `STATS x▮`, `x` can be a new name or a column.
  Where the spec has a choice the tokens are read each way, so there can be several readings.
  Each role says whether a written value `fits` its slot (a column fits if it exists); the
  readings where the last value fits are kept, or all of them if none fits.
- **What follows a slot.** A slot comes with `then` (what the spec has after it, offered once
  the role says the value is whole, as for an expression) and `afterWord` (what follows the
  word being typed, if that word is already a whole value). This is why `KEEP bytes▮` offers
  `,` and `|` next to any longer column name that starts with `bytes`.

Expressions are not parsed by the engine. The `expression` role finds the expression in the
AST and asks the code all commands share (`definitions/utils/autocomplete/expressions`); the
engine decides only where the expression starts and ends and how its items are spaced.

### One request, step by step

`FROM logs | LIMIT 10 ▮`, with this spec (`commands/registry/limit/spec.ts`):

```ts
export const limitSpec: CommandSpec = [
  slot('constant', { suggestedValues: ['10', '100', '1000'] }),
  optional(keyword('BY'), repeat(slot('expression', { functions: Location.LIMIT_BY, unique: true }))),
];
```

| Step | Result |
| :-- | :-- |
| 1. `readQueryAtCursor` | The tree has two commands, `FROM` and `LIMIT`. The cursor is in `LIMIT`. |
| 2. `locateCursor` | `{ kind: 'inCommand', command: LIMIT }`: not a comment, no command starts, no `?`, and the name has one word. |
| 3. `suggestAtPlace` | `inCommand`, so `suggestInsideCommand` reads `limitCommand.spec` from the registry and calls the engine. |
| a. `readCursor` | One token, `10`. No word is being typed. The position is `after_written`. |
| b. `loadEntities` | The spec names no kind of entity: nothing is asked. |
| c. `matchSpec` | `10` is read as the `constant` slot. The optional part is not written, so two things are expected: the keyword `BY`, and the `end` of the command. |
| d. `offerAtCursor` | `BY ` for the keyword; `\| ` and the new line for the end. |
| 4. `finalizeSuggestions` | Ordered as `BY`, new line, `\|`. Each replaces nothing (range 21 to 21), as no word is typed. |

With brackets, `FROM logs | FORK (WHERE bytes > 1 | LIM▮`:

| Step | Result |
| :-- | :-- |
| 2. `locateCursor` | `inCommand` for `FORK`: to the query, all of this is inside `FORK`. |
| 3. and a. to c. | The spec of `FORK` expects a `subquery` slot at the cursor. |
| d. `offerAtCursor` | The `subquery` role calls `suggestInBrackets` with the start of the bracket. |
| back at 3. | `locateCursorInBrackets` finds a `commandStart` after `WHERE`, inside the brackets. `suggestCommandNames` offers the commands that can follow, without `FORK` itself. |
| 4. `finalizeSuggestions` | Done for the `commandStart` place: each name replaces `LIM` (range 36 to 39). |

## Where things are

| File or folder | What it holds |
| :-- | :-- |
| `types.ts` | The vocabulary: the nodes and their builders, and the one walk over a spec (`partsOf`, `sequencesOf`) for code that only collects parts. It brings in the types of the roles only. |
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

The command must be in the grammar first (`@elastic/esql`). The parser has to read its name
before anything is offered inside it: a command that is only registered here is offered where
a command starts, and then offers nothing. `registry/specs.test.ts` fails for such a command.

1. Write `registry/<command>/spec.ts`. Put the declaration in a doc comment above the spec.
2. In the command's `index.ts`, declare it: `spec: <command>Spec`, with its metadata (a source
   command says `type: 'source'` and `readsSources: true`). Add it to `registry/index.ts`.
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

1. Add the kind to `EntityCapabilities` in `roles/entity/type.ts`: what it can say of an entity
   that is written (`fields`, `match`, `columns`, or nothing).
2. If the kind asks the editor what exists, say what it keeps in `KnownEntities`, in the same
   file. `load` returns it under the kind's name, and the kind reads it back from
   `context.entities.<kind>`. That context is `KnownOfQuery`, the engine's own type: the shared
   `ICommandContext` plus `entities`. The kind needs no field in `ICommandContext`, which does
   not know of the engine.
3. Add its definition in `roles/entity/kinds/<kind>.ts` (`EntityKindDefinition`) and name it in
   the table in `roles/entity/entity.ts`.

Two things outside the engine are still needed for a kind that reads a new resource:

- The callback that asks for it: in `ESQLCallbacks` (`@kbn/esql-types`), implemented by the
  editor's host, and named in `EditorResources` (`commands/registry/types.ts`), the list of
  what a command may ask the editor.
- If its entities give columns to the commands after it, a member of `IAdditionalFields`
  (`commands/registry/registry.ts`). That is `columnsAfter`, which the specs do not cover.

The fields of `ICommandContext` named after a resource (`sources`, `policies`, `joinSources`
and so on) are still there: validation and a few helpers the commands share read them. The
engine does not: it neither fills nor reads them, apart from the endpoints a function of the
command asked for.

### A role

Add a folder `roles/<role>/` with its slot type (`type.ts`) and its code, name the type in
`roles/types.ts`, and add one entry to the table in `roles/index.ts`. No other engine file
should need to name the role. The one role the reading code names is `newName`: `named()` is
built of it, so a name and its `=` are a part of the structure, not a property of a role.

## Tests

| Test | What it guards |
| :-- | :-- |
| `registry/<command>/scenarios.test.ts` | What a user sees, through the editor's entry point. `▮` marks the cursor. |
| `__tests__/editor/scenarios/*.test.ts` | Behaviour across commands: columns, expressions, function arguments, spacing around the cursor. |
| `__tests__/editor/parity/parity.test.ts` | What is shown at 855 queries with a cursor, next to what was shown before the specs. A change at any of them fails until it is recorded in `differences.json`, where it is reviewed. |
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

### The scenarios a new command needs

In `registry/<command>/scenarios.test.ts`, through the editor (`createEditor()`), at least:

1. **Written from its name to its end** by choosing suggestions (`choose`), once per form the
   spec has: this is the one that catches wrong spacing.
2. **What each part offers**: after the name, after each keyword, after a value that is whole
   (`at(...).labels`), and what is shown while a word is typed (`typing(...).shown`).
3. **Each option of a role the spec uses** that changes what is offered (`unique`, `types`,
   `suggestedValues`, a slot that points at another): one scenario that would fail without it.
4. **Where it ends**: the pipe and the new line are offered after the last part, and nothing
   after text the syntax does not allow (a stray comma).
5. **What it asks the editor for**, where it reads an entity: with it, without it
   (`createEditor({ ... })` with that part of the cluster left out), and with none that fits.

What holds for every command is not repeated per command: the cursor inside a word, between
brackets or quotes the editor closed, and on a later line are in
`__tests__/editor/scenarios/cursor_states.test.ts`; spacing around symbols in
`around_cursor.test.ts`; names, branches and controls in `commands.test.ts`.

## What the specs do not cover

Known limits, so that nobody looks for them in the engine:

- **Validation and `columnsAfter`** are written per command, as before.
- **Checks by command name outside autocomplete.** The code that works out the columns of a
  query still names commands: `fork` and `eval` in `language/shared/get_query_for_fields.ts`,
  `fork` in `language/shared/subqueries_helpers.ts`, and `TRANSFORMATIONAL_COMMANDS` in
  `query_columns_service/helpers.ts`. They are main's, unchanged here. What autocomplete
  itself needs to know of a command is metadata (`type`, `readsSources`, `subquerySource`,
  `hiddenAfterCommands`, `orderedAs`, and the rest of `ICommandMetadata`).
- **The lexer is asked more than once for a request**, by the helpers the query level shares
  with main (`readEsqlLexer` keeps its last readings, so each text is lexed once). The engine
  is handed the reading of the text up to the cursor and lexes only what it reads beyond it:
  the rest of the command, and the text of an embedded query.
- **A new kind of resource** still needs its callback named outside the engine: see "A kind of
  entity".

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

## Where this differs from main

What the editor offers here and did not on main (`660f45034283`), or the other way round. It was
built by running 855 queries with a cursor through both, and reading every one whose shown
suggestions differ (144). Each row is a rule, with one query that shows it. Most have a
scenario.

The comparison can be run again: the queries, what main showed at each, and the 144
differences are in `__tests__/editor/parity/`, with a test that fails when what is shown at
one of the queries changes (see its header for how to record a change, or main again).

### Rules that hold everywhere

| Rule | Example | Main | Here |
| :-- | :-- | :-- | :-- |
| Text that does not follow the syntax offers nothing. | `LIMIT 10,▮`, `WHERE bytes > 1,▮`, `DISSECT message "%{a}",▮`, `PROMQL step=5m, ▮` | Kept offering (values, `AND`/`OR`, the pipe, parameters). | Nothing. |
| A word that is no command, then a space, offers nothing. | `FROM logs \| FOO ▮`, `FOO ▮`, `FORK (FOO ▮` | The command before read it, or commands were offered. | Nothing. |
| A word being typed is offered itself, also when it is a keyword typed in full. What follows comes after a space. | `SORT bytes ASC▮`, `ENRICH p ON▮`, `RENAME bytes AS▮`, `STATS COUNT(*) BY▮` | What follows the keyword (`\|`, `,`, `NULLS FIRST`), or a column that happens to match. | The keyword (`ASC`, `ON`, `AS`, `BY`). |
| A keyword is shown while it is typed. | `SORT x A▮`, `SORT x NULLS F▮`, `ENRICH p ON x W▮`, `FROM logs METADATA▮` | Nothing shown. | `ASC`, `NULLS FIRST`, `WITH`, `METADATA`. |
| A value that is whole offers what follows it, not itself again. | `LIMIT 10▮`, `MV_EXPAND bytes▮` | `10`, `bytes`. | `BY`, the pipe. |
| A name no column has is a whole value: what follows it is offered. | `SORT nope ▮`, `EVAL x = nope ▮`, `MMR nope ▮` | Nothing (or `=`). | `ASC`…, the pipe, the comma; `ON`. |
| A new name (`col0`) is offered only where one can be given. | `EVAL status +▮`, `EVAL x = COALESCE(status,▮`, `EVAL x = [1, ▮` | `col0` among the rest. | No `col0`. |
| A command can start right after a pipe, with no space. | `FROM logs \|▮`, `FORK (WHERE bytes > 1 \|▮` | Sources; `AND`/`OR`. | The commands. |
| A name of several words is finished word by word. | `LOOKUP ▮`, `LOOKUP J▮`, `FORK (LOOKUP▮` | Source commands and queries; `LOOKUP JOIN` over the typed `J`. | `JOIN`; all command names while the first word is typed. |
| In a text that is still open, only what takes the place of a part of the text is offered. | `WHERE message LIKE "a▮`, `WHERE KQL("status: ▮`, `EVAL x = "a ▮` | `AND`/`OR`, a value placeholder, a comma: written over the text. | Nothing; the key or value of a map in a function still is. |
| A key or value of a map chosen in quotes takes the place of the closing quote only where there is one. | `MATCH(message, "a", {"▮"})`, `{"operator": "▮})` | A stray quote after a key; the brace eaten after a value. | `{"operator": "▮"}`; `{"operator": "AND"▮}`. |
| A name that starts with `@` is one word. | `WHERE @t▮` | Every column and function (the range missed the `@`). | `@timestamp`. |
| Nothing is offered at the end of a command while a word is typed. | `FROM lo▮` | "New line" next to the sources. | Sources only. |
| Inside a branch, commands are offered and behave as in the query. | `FORK (▮`, `FORK (ENRICH ▮` | `METRICS_INFO` and `TS_INFO` without a time-series source; no modes for ENRICH. | Gated as after a pipe; `_any`, `_coordinator`, `_remote`. |
| After a branch that is closed, another can be opened. | `FORK (WHERE bytes > 1)▮` | `AND`, `OR`. | "New branch". |
| Two question marks ask for the kind of name the place takes. | `STATS ??▮` | Field controls. | Function controls. |
| A comma written right against the cursor is read as one with a space after it. | `ROUND(bytes,▮`, `ABS(bytes,▮` | Every column and function: the function is not read. | The next argument (`Insert number placeholder`), or nothing where the function has all its arguments. |
| INLINE STATS is ordered as STATS. | `INLINE STATS ▮` | No boost for aggregations. | Aggregations first. |

### Per command

| Command | Example | Main | Here |
| :-- | :-- | :-- | :-- |
| SORT | `SORT x NULLS ▮`, `SORT x DESC NULLS ▮` | The pipe, the comma and operators, with or without `NULLS FIRST`/`LAST`. | `NULLS FIRST`, `NULLS LAST`. |
| WHERE, EVAL | `WHERE @timestamp > NOW() - 1 ▮` | Comparison operators. | Time units: a number before a unit. |
| EVAL | `EVAL x = NOT status ▮` | `=` among the operators. | No `=`. |
| FILLNULL | `FILLNULL status = 0 ▮`, `FILLNULL VALUE ▮` | `ON`; a value placeholder. | Nothing: the text does not follow the syntax. |
| STATS | `STATS COUNT(*) BY CATEGORIZE(message, ▮` | Columns, functions, the date histogram: its fallback for any extra argument after `BY`. | Nothing: the function takes one argument, as any function with all its arguments written. |
| STATS | `STATS COUNT(nope) BY nope ▮` | The date histogram and `col0`. | `=` only: a name that is no column can only be a new name. |
| STATS | `STATS SUM(status) +▮` | `BY` and `col0` among the rest. | Neither: an operand comes after an operator. |
| FUSE | after a closed `WITH { }` | More options. | The pipe only: `WITH` stays last. |
| KEEP, DROP | `KEEP by*▮` | The pattern is not a value. | A pattern is whole as written. |
| PROMQL | `rate(cpu[▮`, `cpu[5m:▮` | Arithmetic operators. | "Insert duration", and nothing else. |
| PROMQL | `cpu{▮`, `cpu{h▮`, `{h▮` | Nothing, or the name of the index. | Label names; then the label operators. |
| PROMQL | `rate(cpu▮`, `abs(cpu▮` | Nothing shown. | The metric, "Add selector", "Add time range", operators. |
| PROMQL | `index=metrics +▮`, `()▮` | The name of the index. | Metrics, functions, a number. |
| PROMQL | `index=metrics 1 ▮` | Parameters and functions. | Operators, the pipe. |
| PROMQL | `start=… end=▮` | Functions. | The time picker, `?_tstart`, `?_tend`. |
| PROMQL | `sum ▮`, `cpu_total ▮` | No `=`. | `=` too: the word can be the name of the result. |
| PROMQL | `… ) \|▮` | Operators. | The commands. |
| PROMQL | `index=metrics ▮` | A `,` among the rest. | No `,` after a space. |
| PROMQL | `(▮)`, choosing a function | — | `(rate(▮))`: no space between two closing brackets. A metric keeps its space (`rate(cpu ▮)`). |

### Left as on main, on purpose

| Where | What happens |
| :-- | :-- |
| A snippet with a name to type over (`USER_AGENT ▮`, the suffix of DENSE_VECTOR) | The suggestions do not open again after Tab. |
| `▮FROM logs`, choosing a command | The name is written at the cursor, in front of what is there: no smart handling. |
| Detail texts of a few items (HIGHLIGHT `*`, FUSE `rank_constant`, SET `{ }`, MMR) | Not carried over; translations are left alone for now. |
