import {mkdtemp, mkdir, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {expect, it} from 'vitest';
import {parseMarkdown} from '../../src/engine/parser';
import {reviewRussianSpelling} from '../../src/engine/textReview';
import {reviewTextFile, reviewTextProject} from '../../src/engine/textReviewProject';
const additions = [
  {id:'1',term:'Керберизация',variant:'керберезация',replacement:'керберизация'},
  {id:'2',term:'Платформа',variant:'Data WareHouse',replacement:'Data Warehouse'},
];
it('detects user variants and phrases, preserving boundaries, line numbers and highlights', async () => {
  const source = 'Керберезация и Data WareHouse. Некерберезация.';
  const document = parseMarkdown({absolutePath:'/a.md', relativePath:'a.md', content:'`керберезация`\n'+source});
  const findings = await reviewRussianSpelling([document], ['керберезация'], additions);
  const terms = findings.filter(f => f.ruleId === 'terminology-variant');
  expect(terms).toHaveLength(2);
  expect(terms.map(f => f.line)).toEqual([2,2]);
  expect(terms.map(f => f.recommendation)).toEqual(['Используйте «керберизация».','Используйте «Data Warehouse».']);
  expect(terms.map(f => source.slice(f.highlights![0].start,f.highlights![0].end))).toEqual(['Керберезация','Data WareHouse']);
  expect(findings.filter(f => f.ruleId === 'russian-spelling' && f.message.includes('Керберезация'))).toEqual([]);
});
it('applies the same rules in selected-file and whole-project checks and removes them on the next run', async () => {
  const root = await mkdtemp(join(tmpdir(),'docreview-term-integration-'));
  try {
    const docs = join(root,'docs'); await mkdir(docs);
    await writeFile(join(docs,'a.md'),'Керберезация.');
    for (const result of [await reviewTextFile(root,docs,'a.md',[],additions), await reviewTextProject(root,docs,[],additions)]) {
      expect(result.diagnostics).toEqual([]);
      expect(result.findings.filter(f => f.category === 'terminology')).toHaveLength(1);
    }
    expect((await reviewTextFile(root,docs,'a.md',[],[])).findings.filter(f => f.category === 'terminology')).toEqual([]);
  } finally {await rm(root,{recursive:true,force:true});}
});

it('accepts a user-recommended Russian spelling without mutating the shared spell checker', async () => {
  const document = parseMarkdown({absolutePath:'/a.md',relativePath:'a.md',content:'Датакаталог.'});
  const rules = [{id:'3',term:'Каталог',variant:'дата-каталог',replacement:'датакаталог'}];
  expect(await reviewRussianSpelling([document], [], rules)).toEqual([]);
  expect((await reviewRussianSpelling([document])).some(f => f.ruleId === 'russian-spelling')).toBe(true);
});

it('does not report corrected casing or match a phrase across inline code', async () => {
  const document = parseMarkdown({absolutePath:'/a.md',relativePath:'a.md',content:'Data Warehouse. Data `код` WareHouse.'});
  expect((await reviewRussianSpelling([document], [], additions)).filter(f => f.category === 'terminology')).toEqual([]);
});
