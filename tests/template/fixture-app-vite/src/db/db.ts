import { Dexie, type EntityTable } from "dexie";

export interface Book {
  id: number;
  title: string;
  author: string;
  readAt: string | null;
}

export type ShelfDb = Dexie & { books: EntityTable<Book, "id"> };

export function createDb(name = "shelf"): ShelfDb {
  const db = new Dexie(name) as ShelfDb;
  // Add a new version for every schema change; never edit an old one.
  db.version(1).stores({ books: "++id, title" });
  return db;
}
