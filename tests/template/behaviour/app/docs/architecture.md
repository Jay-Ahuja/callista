# Architecture

## Stack

Node.js 22, no dependencies. Tests use Node's own runner. There's no UI, server or database, so no browser tests.

## Structure

- `src/app.mjs`: what each command does to the list
- `src/cli.mjs`: reads and saves `books.json`, prints the answer
- `tests/`: unit tests

## Gotchas

None yet.

## Assumptions

None yet.

## Decisions

None yet.
