import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

/** What a list file holds: questions, or precomputed answers aligned with the questions. */
export type ListKind = 'question' | 'answer';

/**
 * Parse a questions/answers list.
 * - .json:  an array of strings, or of objects with a `question` (or `answer`) field
 * - .jsonl: one JSON string or object per line
 * - anything else (.txt, .md, …): split on lines that are exactly `---` when present,
 *   otherwise one non-empty line per entry
 */
export function parseList(text: string, fileName: string, kind: ListKind): string[] {
  const ext = extname(fileName).toLowerCase();
  const normalized = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  if (ext === '.json') return parseJsonList(normalized, kind);
  if (ext === '.jsonl' || ext === '.ndjson') return parseJsonLines(normalized, kind);
  return parseTextList(normalized);
}

export async function readList(path: string, kind: ListKind): Promise<string[]> {
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch (err) {
    throw new Error(`Cannot read ${kind}s file ${path}: ${(err as Error).message}`);
  }
  const list = parseList(text, path, kind);
  if (list.length === 0) throw new Error(`No ${kind}s found in ${path}`);
  return list;
}

function parseTextList(text: string): string[] {
  const lines = text.split('\n');
  if (lines.some((l) => l.trim() === '---')) {
    const out: string[] = [];
    let current: string[] = [];
    for (const line of lines) {
      if (line.trim() === '---') {
        out.push(current.join('\n'));
        current = [];
      } else {
        current.push(line);
      }
    }
    out.push(current.join('\n'));
    return out.map((s) => s.trim()).filter((s) => s.length > 0);
  }
  return lines.map((l) => l.trim()).filter((l) => l.length > 0);
}

function parseJsonList(text: string, kind: ListKind): string[] {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (err) {
    throw new Error(`Invalid JSON: ${(err as Error).message}`);
  }
  if (!Array.isArray(value)) throw new Error(`Expected a JSON array of ${kind}s`);
  return value.map((entry, i) => entryToString(entry, kind, `entry ${i + 1}`));
}

function parseJsonLines(text: string, kind: ListKind): string[] {
  const out: string[] = [];
  text.split('\n').forEach((line, i) => {
    if (line.trim() === '') return;
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch (err) {
      throw new Error(`Invalid JSON on line ${i + 1}: ${(err as Error).message}`);
    }
    out.push(entryToString(value, kind, `line ${i + 1}`));
  });
  return out;
}

function entryToString(entry: unknown, kind: ListKind, where: string): string {
  if (typeof entry === 'string') return entry.trim();
  if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
    const field = (entry as Record<string, unknown>)[kind];
    if (typeof field === 'string') return field.trim();
  }
  throw new Error(`${where}: expected a string or an object with a "${kind}" string field`);
}
