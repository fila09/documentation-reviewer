import {readUserTerminology, updateUserTerminology} from './userTerminology';
import {dialog, ipcMain} from 'electron';
import {readUserWords, updateUserWords} from './userDictionary';
import {resolveProjectPaths, suggestDefaultDocsRoot} from '../engine/projectPaths';
import {reviewFile, reviewProject} from '../engine/reviewProject';
import {reviewTextFile, reviewTextProject} from '../engine/textReviewProject';
import type {ProjectSelection} from '../shared/reviewer-api';

export function registerReviewerIpc(): void {
  ipcMain.handle('reviewer:user-terminology:get', () => readUserTerminology());
  ipcMain.handle('reviewer:user-terminology:set', (_event, rules: unknown) => updateUserTerminology(rules));
  ipcMain.handle('reviewer:user-words:get', () => readUserWords());
  ipcMain.handle('reviewer:user-words:set', (_event, words: unknown) => updateUserWords(words));
  ipcMain.handle('reviewer:select-project', async (): Promise<ProjectSelection | null> => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory'],
      title: 'Выберите папку проекта',
    });

    if (result.canceled) return null;

    const projectRoot = result.filePaths[0];
    return {
      projectRoot,
      suggestedDocsRoot: await suggestDefaultDocsRoot(projectRoot),
    };
  });

  ipcMain.handle('reviewer:select-docs-root', async (_event, projectRoot: string) => {
    if (typeof projectRoot !== 'string' || projectRoot.trim() === '') {
      throw new Error('Сначала выберите проект.');
    }

    const result = await dialog.showOpenDialog({
      properties: ['openDirectory'],
      title: 'Выберите папку документации',
      defaultPath: projectRoot,
    });

    if (result.canceled) return null;

    const docsRoot = result.filePaths[0];
    const resolved = await resolveProjectPaths(projectRoot, docsRoot);
    return resolved.docsRoot;
  });

  ipcMain.handle('reviewer:run', async (_event, projectRoot: string, docsRoot: string) => {
    if (typeof projectRoot !== 'string' || projectRoot.trim() === '') {
      throw new Error('Не выбрана папка проекта.');
    }
    if (typeof docsRoot !== 'string' || docsRoot.trim() === '') {
      throw new Error('Не выбрана папка документации.');
    }

    return reviewProject(projectRoot, docsRoot);
  });


  ipcMain.handle('reviewer:run-file', async (
    _event,
    projectRoot: string,
    docsRoot: string,
    relativePath: string,
  ) => {
    if (typeof projectRoot !== 'string' || projectRoot.trim() === '') {
      throw new Error('Не выбрана папка проекта.');
    }
    if (typeof docsRoot !== 'string' || docsRoot.trim() === '') {
      throw new Error('Не выбрана папка документации.');
    }
    if (typeof relativePath !== 'string' || relativePath.trim() === '') {
      throw new Error('Не выбран файл документации.');
    }

    return reviewFile(projectRoot, docsRoot, relativePath);
  });

  ipcMain.handle('reviewer:run-text', async (_event, projectRoot: string, docsRoot: string) => {
    if (typeof projectRoot !== 'string' || projectRoot.trim() === '') {
      throw new Error('Не выбрана папка проекта.');
    }
    if (typeof docsRoot !== 'string' || docsRoot.trim() === '') {
      throw new Error('Не выбрана папка документации.');
    }

    return reviewTextProject(projectRoot, docsRoot, await readUserWords(), await readUserTerminology());
  });

  ipcMain.handle('reviewer:run-text-file', async (
    _event,
    projectRoot: string,
    docsRoot: string,
    relativePath: string,
  ) => {
    if (typeof projectRoot !== 'string' || projectRoot.trim() === '') {
      throw new Error('Не выбрана папка проекта.');
    }
    if (typeof docsRoot !== 'string' || docsRoot.trim() === '') {
      throw new Error('Не выбрана папка документации.');
    }
    if (typeof relativePath !== 'string' || relativePath.trim() === '') {
      throw new Error('Не выбран файл документации.');
    }

    return reviewTextFile(projectRoot, docsRoot, relativePath, await readUserWords(), await readUserTerminology());
  });

}
