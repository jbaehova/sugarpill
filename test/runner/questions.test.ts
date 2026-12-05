import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseList, parseListInfo, readList, readListInfo } from '../../src/runner';

describe('parseList', () => {
  it('reads one non-empty line per question from .txt', () => {
    expect(parseList('  first?\n\nsecond?\r\n  \nthird?\n', 'q.txt', 'question')).toEqual(['first?', 'second?', 'third?']);
  });

  it('splits on --- lines when present, keeping multi-line blocks', () => {
    const text = 'line one\nline two\n---\n\nsecond block\n  ---  \nthird\n---\n';
    expect(parseList(text, 'q.md', 'question')).toEqual(['line one\nline two', 'second block', 'third']);
  });

  it('treats unknown extensions as text and strips a BOM', () => {
    expect(parseList('﻿a\nb', 'questions', 'question')).toEqual(['a', 'b']);
  });

  it('reads .json arrays of strings or objects', () => {
    expect(parseList('["a", " b "]', 'q.json', 'question')).toEqual(['a', 'b']);
    expect(parseList('[{"question":"a"},{"question":"b","extra":1}]', 'q.json', 'question')).toEqual(['a', 'b']);
    expect(parseList('[{"answer":"x"},"y"]', 'a.json', 'answer')).toEqual(['x', 'y']);
  });

  it('reads .jsonl lines', () => {
    expect(parseList('"a"\n\n{"question":"b"}\n', 'q.jsonl', 'question')).toEqual(['a', 'b']);
  });

  it('rejects malformed JSON lists with a readable message', () => {
    expect(() => parseList('{"question":"a"}', 'q.json', 'question')).toThrow(/array/);
    expect(() => parseList('[{"answer":"a"}]', 'q.json', 'question')).toThrow(/entry 1.*"question"/);
    expect(() => parseList('"a"\n{oops', 'q.jsonl', 'question')).toThrow(/line 2/);
  });
});

describe('parseListInfo', () => {
  it('says how the text was split', () => {
    expect(parseListInfo('a\nb', 'q.txt', 'question').format).toBe('lines');
    expect(parseListInfo('a\n---\nb', 'q.txt', 'question').format).toBe('blocks');
    expect(parseListInfo('["a"]', 'q.json', 'question').format).toBe('json');
    expect(parseListInfo('"a"', 'q.jsonl', 'question').format).toBe('jsonl');
  });

  it('flags lines ending with a colon in one-per-line files, which usually belong with the next line', () => {
    const info = parseListInfo('Summarize this email:\nHi team, the launch moved to Friday.\n\nWhat is our refund policy?\nTranslate：\n', 'q.txt', 'question');
    expect(info.items).toHaveLength(4);
    expect(info.colonLines).toEqual([1, 5]);
    // With --- separators a colon is fine: the block keeps its lines together.
    expect(parseListInfo('Summarize this email:\nHi team.\n---\nNext?', 'q.txt', 'question').colonLines).toEqual([]);
  });
});

describe('readList', () => {
  it('readListInfo reads a file with its format', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'sugarpill-qi-'));
    await writeFile(join(dir, 'q.txt'), 'one:\ntwo\n');
    expect(await readListInfo(join(dir, 'q.txt'), 'question')).toEqual({ items: ['one:', 'two'], format: 'lines', colonLines: [1] });
  });

  it('reads a file and errors on empty or missing files', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'sugarpill-q-'));
    await writeFile(join(dir, 'q.txt'), 'one\ntwo\n');
    await writeFile(join(dir, 'empty.txt'), '\n\n');
    expect(await readList(join(dir, 'q.txt'), 'question')).toEqual(['one', 'two']);
    await expect(readList(join(dir, 'empty.txt'), 'question')).rejects.toThrow(/No questions/);
    await expect(readList(join(dir, 'missing.txt'), 'question')).rejects.toThrow(/Cannot read questions file/);
  });
});
