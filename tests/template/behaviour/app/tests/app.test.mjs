import { test } from "node:test";
import assert from "node:assert/strict";
import { run } from "../src/app.mjs";

/** Runs the commands in order, starting from an empty list. Returns what the last one printed. */
const say = (...commands) => {
  let state = { books: [] };
  for (const c of commands) state = run(c.split(" "), state.books);
  return state.text;
};

test("a new list says it's empty", () => {
  assert.equal(say("list"), "No books yet.");
});

test("lists books in the order they were added", () => {
  assert.equal(say("add Emma", "add Dune", "list"), "Emma\nDune");
});

test("won't add a book twice, or one without a title", () => {
  assert.equal(say("add Dune", "add Dune"), "Dune is already on your list.");
  assert.equal(say("add"), "Give the book a title.");
});

test("removes a book, and says when it isn't there", () => {
  assert.equal(say("add Emma", "add Dune", "remove Emma", "list"), "Dune");
  assert.equal(say("remove Emma"), "Emma isn't on your list.");
});
