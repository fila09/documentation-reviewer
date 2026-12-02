import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
const state = vi.hoisted(() => ({root: ''}));
vi.mock('electron', () => ({app: {getPath: () => state.root}}));
import {readUserTerminology, updateUserTerminology} from '../../src/main/userTerminology';
import {terminology, termVariants} from '../../src/shared/terminology';
const rule = {id: 'kerberos-1', term: 'Керберизация', variant: 'керберезация', replacement: 'керберизация'};
beforeEach(async () => {state.root = await mkdtemp(join(tmpdir(), 'docreview-user-terms-'));});
afterEach(async () => {await rm(state.root, {recursive:true, force:true});});

it('persists user rules separately across module reloads and preserves both base and personal spelling dictionary', async () => {
  const base = JSON.stringify({terminology, termVariants});
  await writeFile(join(state.root,'user-dictionary.json'), '["датакаталог"]');
  expect(await readUserTerminology()).toEqual([]);
  await updateUserTerminology([rule]);
  vi.resetModules();
  const reloaded = await import('../../src/main/userTerminology');
  expect(await reloaded.readUserTerminology()).toEqual([rule]);
  expect(JSON.stringify({terminology,termVariants})).toBe(base);
  expect(await readFile(join(state.root,'user-dictionary.json'),'utf8')).toBe('["датакаталог"]');
  await updateUserTerminology([{...rule,replacement:'аутентификация Kerberos'}]);
  expect((await readUserTerminology())[0].replacement).toBe('аутентификация Kerberos');
  await updateUserTerminology([]);
  expect(await readUserTerminology()).toEqual([]);
});
it.each([
  [{...rule,variant:'кеберизация'}],
  [rule,{...rule,id:'other',variant:'КЕРБЕРЕЗАЦИЯ'}],
  [rule,{...rule,variant:'другая ошибка'}],
  [{...rule,replacement:'керберезация'}],
  [{...rule,variant:''}],
  [{...rule,variant:'x'.repeat(161)}],
  [{...rule,replacement:42}],
  null,
])('rejects invalid or conflicting rules without overwriting existing data: %j', async invalid => {
  await updateUserTerminology([rule]);
  await expect(updateUserTerminology(invalid)).rejects.toThrow();
  expect(await readUserTerminology()).toEqual([rule]);
});
it('reports corrupt stored rules rather than silently resetting them', async () => {
  await writeFile(join(state.root,'user-terminology.json'),'{broken');
  await expect(readUserTerminology()).rejects.toThrow();
  expect(await readFile(join(state.root,'user-terminology.json'),'utf8')).toBe('{broken');
});
it('allows the canonical recommendation when the base unwanted spelling differs only in casing', async () => {
  const entry = {id:'product',term:'RT.Warehouse',variant:'RTWarehouse',replacement:'RT.Warehouse'};
  await updateUserTerminology([entry]);
  expect(await readUserTerminology()).toEqual([entry]);
});
