import {describe, expect, it} from 'vitest';
import {parseMarkdown} from '../../src/engine/parser';
import {spaceBeforePunctuationRule} from '../../src/engine/rules/spaceBeforePunctuation';
import {mixedAlphabetRule} from '../../src/engine/rules/mixedAlphabet';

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
  it('does not open a fence from a delimiter inside indented code (#6)', () => {
    const parsed = doc('Paragraph\n\n    ```\n    SELECT value ;\n\nТекст , пример. [link](missing.md) {#real-anchor}');
    expect(parsed.links.map(link => link.target)).toEqual(['missing.md']);
    expect(parsed.anchors.map(anchor => anchor.id)).toEqual(['real-anchor']);
    expect(check(parsed.file.content).map(f => f.line)).toEqual([6]);
  });
  it.each([
    '`unclosed\n# [link](missing.md) `literal {#real-anchor}',
    '> first `unclosed\n>\n> [link](missing.md) `literal {#real-anchor}',
  ])('does not match inline code across a Markdown block boundary: %s', content => {
    const parsed = doc(content);
    expect(parsed.links.map(link => link.target)).toEqual(['missing.md']);
    expect(parsed.anchors.map(anchor => anchor.id)).toEqual(['real-anchor']);
  });
  it.each(['\n', '\r\n'])('preserves prose highlights, links and anchors after masked code with %j endings', newline => {
    const source = '  `SELECT value ;` Используйте dс01. [link](target.md) {#real-anchor}';
    const parsed = doc(['```text', '[hidden](hidden.md) {#hidden}', '```', source].join(newline));
    expect(parsed.links).toMatchObject([{target:'target.md', line:4}]);
    expect(parsed.anchors).toMatchObject([{id:'real-anchor', line:4}]);
    const findings = mixedAlphabetRule.run({documents:[parsed], config:{undesirablePhrases:[]}});
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({line:4, source:source.trim(), highlights:[{start:source.trim().indexOf('с01'), end:source.trim().indexOf('с01') + 1}]});
  });
});
