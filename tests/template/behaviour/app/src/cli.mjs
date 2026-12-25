import fs from "node:fs";
import { run } from "./app.mjs";

const file = process.env.BOOKS_FILE ?? "books.json";
const saved = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
const { books, text } = run(process.argv.slice(2), saved);
if (books !== saved) fs.writeFileSync(file, JSON.stringify(books, null, 2));
console.log(text);
