import {app} from 'electron';
import {readFile, writeFile, mkdir, rename, rm} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {validateUserTerminology, type UserTermRule} from '../shared/userTerminology';

const rulesPath = () => join(app.getPath('userData'), 'user-terminology.json');
let pending: Promise<unknown> = Promise.resolve();

export async function readUserTerminology(): Promise<UserTermRule[]> {
  await pending;
  try {
    return validateUserTerminology(JSON.parse(await readFile(rulesPath(), 'utf8')));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw new Error(`Не удалось прочитать пользовательские правила: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export async function updateUserTerminology(value: unknown): Promise<UserTermRule[]> {
  const rules = validateUserTerminology(value);
  const root = app.getPath('userData');
  const target = rulesPath();
  const operation = pending.then(async () => {
    await mkdir(root, {recursive: true});
    const temporary = `${target}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporary, JSON.stringify(rules, null, 2) + '\n', {encoding: 'utf8', flag: 'wx'});
      await rename(temporary, target);
    } finally {
      await rm(temporary, {force: true});
    }
    return rules;
  });
  pending = operation.catch(() => undefined);
  return operation;
}
