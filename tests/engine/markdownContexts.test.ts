import {describe, expect, it} from 'vitest';
import {parseMarkdown} from '../../src/engine/parser';
import {spaceBeforePunctuationRule} from '../../src/engine/rules/spaceBeforePunctuation';

const doc = (content: string) => parseMarkdown({absolutePath: '/docs/a.md', relativePath: 'a.md', content});
const check = (content: string) => spaceBeforePunctuationRule.run({documents: [doc(content)], config: {undesirablePhrases: []}});

describe('Markdown and YFM code contexts (#6)', () => {
  it('ignores fences inside lists and multiline table cells, preserving the prose line number', () => {
    const text = ['#|', '|| Ячейка | Описание ||', '    ```sql', '    SELECT value ;', '    ```', '|#', 'Текст , пример.'].join('\n');
    expect(check(text).map(f => f.line)).toEqual([7]);
  });
  it('does not close a fence on a shorter delimiter or delimiter with trailing code', () => {
    expect(check('````\n```\nТекст , внутри\n```` text\nТекст , внутри\n````\nТекст , снаружи').map(f => f.line)).toEqual([7]);
  });
  it('masks matching backtick runs, including multiline spans, without hiding surrounding punctuation errors', () => {
    expect(check('``код ` внутри ,\nеще ; код`` Текст , пример.').map(f => f.line)).toEqual([2]);
    expect(check('`код`, текст.')).toEqual([]);
  });
  it('preserves links and prose inside tables', () => {
    const parsed = doc('#|\n|| Текст , пример. | [Ссылка](target.md) ||\n|#');
    expect(parsed.links[0]).toMatchObject({line: 2, target: 'target.md'});
    expect(check(parsed.file.content)).toHaveLength(1);
  });
  it.each([
    '- > ```js\n  > SELECT value ;\n  > ```\n\nТекст , пример. [link](missing.md)',
    '> ```js\n> x\n\nТекст , пример. [link](missing.md)',
    '- ```js\n  SELECT value ;\n\nТекст , пример. [link](missing.md)',
  ])('keeps prose and links after a container fence ends: %s', content => {
    const parsed = doc(content);
    expect(parsed.links.map(link => link.target)).toEqual(['missing.md']);
    expect(check(content).map(f => f.source)).toEqual(['Текст , пример. [link](missing.md)']);
  });
  it('ignores indented code while preserving indented prose in list continuations', () => {
    const content = 'Обычный текст.\n\n    SELECT value ;\n\n- Пункт списка\n\n    Текст , продолжение.';
    expect(check(content).map(f => f.line)).toEqual([7]);
  });
});
