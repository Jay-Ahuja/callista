/** Runs one command on the list. Returns the new list and the text to print. */
export function run([command, ...words], books) {
  const title = words.join(" ").trim();
  switch (command) {
    case "add":
      if (!title) return { books, text: "Give the book a title." };
      if (books.some((b) => b.title === title)) return { books, text: `${title} is already on your list.` };
      return { books: [...books, { title }], text: `Added ${title}.` };
    case "remove":
      if (!books.some((b) => b.title === title)) return { books, text: `${title} isn't on your list.` };
      return { books: books.filter((b) => b.title !== title), text: `Removed ${title}.` };
    case "list":
      return { books, text: books.length ? books.map((b) => b.title).join("\n") : "No books yet." };
    default:
      return { books, text: `Unknown command: ${command ?? ""}. Try add, remove or list.` };
  }
}
