import { useEffect, useState } from "react";
import type { ShelfDb } from "./db/db.ts";

// Smallest page the reference smoke tests need: one h1, an empty state, and a live count.
export default function App({ db }: { db: ShelfDb }) {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    let current = true;
    void db.books.count().then((n) => {
      if (current) setCount(n);
    });
    return () => {
      current = false;
    };
  }, [db]);
  return (
    <main>
      <h1>Shelf</h1>
      {count === null && <p>Loading…</p>}
      {count === 0 && <p>No books yet</p>}
      {!!count && <p data-testid="book-count">{count === 1 ? "1 book" : `${count} books`}</p>}
    </main>
  );
}
