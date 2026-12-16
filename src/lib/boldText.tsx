import { Fragment, type ReactNode } from "react";

// Article bodies are plain text. Wrapping words in **double asterisks** makes
// them bold on the website (e.g. an "About ..." line); everywhere else the
// asterisks are stripped so cards and search snippets read cleanly.
export function renderBold(text: string): ReactNode {
  return text.split(/(\*\*[^*\n]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
      <strong key={i} className="font-bold text-ink">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    )
  );
}

export function stripBold(text: string): string {
  return text.replace(/\*\*([^*\n]+)\*\*/g, "$1");
}
