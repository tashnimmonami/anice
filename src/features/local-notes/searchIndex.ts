import type { WorkspaceSearchResult } from "../../domain/workspace";

export interface SearchDocument extends WorkspaceSearchResult {
  fields: readonly { text: string; weight: number }[];
}

export function searchTokens(text: string) {
  return (
    text
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{N}\p{M}_]+/gu) ?? []
  );
}

function excerpt(document: SearchDocument, terms: readonly string[]) {
  const text = document.fields.at(-1)?.text ?? "";
  if (!text) return document.excerpt;
  const offset = text.toLowerCase().indexOf(terms[0] ?? "");
  if (offset < 0) return document.excerpt;
  const start = Math.max(0, offset - 45);
  const end = Math.min(text.length, offset + 105);
  return (
    (start ? "…" : "") +
    text.slice(start, end).replace(/\s+/g, " ").trim() +
    (end < text.length ? "…" : "")
  );
}

export class SearchIndex {
  private readonly documents = new Map<string, SearchDocument>();
  private readonly postings = new Map<string, Map<string, number>>();
  private readonly dictionary: string[];

  constructor(documents: readonly SearchDocument[]) {
    for (const document of documents) {
      this.documents.set(document.id, document);
      for (const { text, weight } of document.fields) {
        for (const token of new Set(searchTokens(text))) {
          const posting = this.postings.get(token) ?? new Map<string, number>();
          posting.set(
            document.id,
            Math.max(weight, posting.get(document.id) ?? 0),
          );
          this.postings.set(token, posting);
        }
      }
    }
    this.dictionary = [...this.postings.keys()].sort();
  }

  query(text: string, limit = 30): WorkspaceSearchResult[] {
    const terms = [...new Set(searchTokens(text))];
    if (!terms.length) return [];
    let scores: Map<string, number> | undefined;

    for (const term of terms) {
      const matches = new Map<string, number>();
      let start = 0;
      let end = this.dictionary.length;
      while (start < end) {
        const middle = (start + end) >>> 1;
        if (this.dictionary[middle]! < term) start = middle + 1;
        else end = middle;
      }
      for (let index = start; index < this.dictionary.length; index++) {
        const token = this.dictionary[index]!;
        if (!token.startsWith(term)) break;
        for (const [id, weight] of this.postings.get(token)!) {
          if (!scores || scores.has(id))
            matches.set(
              id,
              Math.max(matches.get(id) ?? 0, weight + (token === term ? 2 : 0)),
            );
        }
      }
      if (!scores) scores = matches;
      else {
        for (const [id, score] of scores) {
          const match = matches.get(id);
          if (match === undefined) scores.delete(id);
          else scores.set(id, score + match);
        }
      }
      if (!scores.size) return [];
    }

    const phrase = terms.join(" ");
    return Array.from(scores ?? [], ([id, score]) => {
      const doc = this.documents.get(id)!;
      return {
        doc,
        score: score + (searchTokens(doc.title).join(" ") === phrase ? 20 : 0),
      };
    })
      .sort(
        (a, b) =>
          b.score - a.score ||
          a.doc.title.localeCompare(b.doc.title) ||
          a.doc.id.localeCompare(b.doc.id),
      )
      .slice(0, limit)
      .map(({ doc }) => ({
        id: doc.id,
        kind: doc.kind,
        title: doc.title,
        excerpt: excerpt(doc, terms),
        href: doc.href,
      }));
  }
}
