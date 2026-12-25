import "fake-indexeddb/auto";
import { expect, test } from "vitest";
import { createDb } from "./db.ts";
import { addBook, reset, SAMPLE_BOOKS, seed } from "./seed.ts";

test("seed replaces what was there, and reset empties it", async () => {
  const db = createDb("seed-test");
  await addBook(db, { title: "Emma" });
  await seed(db);
  expect((await db.books.toArray()).map((b) => b.title)).toEqual(SAMPLE_BOOKS.map((b) => b.title));
  await reset(db);
  expect(await db.books.count()).toBe(0);
});
