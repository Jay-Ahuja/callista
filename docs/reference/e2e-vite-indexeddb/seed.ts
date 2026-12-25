import type { Book, ShelfDb } from "./db.ts";

export const SAMPLE_BOOKS: Pick<Book, "title" | "author" | "readAt">[] = [
  { title: "The Pragmatic Programmer", author: "David Thomas, Andrew Hunt", readAt: "2026-11-01" },
  { title: "Designing Data-Intensive Applications", author: "Martin Kleppmann", readAt: null },
  { title: "The Design of Everyday Things", author: "Don Norman", readAt: "2026-11-01" },
  { title: "Thinking in Systems", author: "Donella Meadows", readAt: null },
];

/**
 * Add one book and return its id. Tests create records through helpers like this one (one per
 * main table), never by writing to a table directly, so a new required field only has to be added here.
 */
export function addBook(
  db: ShelfDb,
  { title, author = "", readAt = null }: { title: string; author?: string; readAt?: string | null },
): Promise<number> {
  return db.books.add({ title, author, readAt });
}

/** Replace all books with the sample set. */
export async function seed(db: ShelfDb): Promise<void> {
  await reset(db);
  for (const book of SAMPLE_BOOKS) await addBook(db, book);
}

/** Empty the database between tests. */
export async function reset(db: ShelfDb): Promise<void> {
  await db.transaction("rw", db.tables, () => Promise.all(db.tables.map((table) => table.clear())));
}
