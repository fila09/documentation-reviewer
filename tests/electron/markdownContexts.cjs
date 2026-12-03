// Run after reviewer:build: real main/preload/IPC, isolated settings and project.
const {app, BrowserWindow, dialog} = require('electron');
const {mkdtemp, mkdir, writeFile, readFile, rm} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const {resolve, join} = require('node:path');
const assert = require('node:assert/strict');
const deadline = setTimeout(() => {console.error('Markdown contexts smoke timeout'); app.exit(1);}, 45000);

(async () => {
  const temporary = await mkdtemp(join(tmpdir(), 'docreview-issue6-smoke-'));
  const userData = join(temporary, 'settings');
  const project = join(temporary, 'project');
  const docs = join(project, 'docs', 'ru');
  await mkdir(userData, {recursive:true});
  await mkdir(docs, {recursive:true});
  const paragraph = 'Эта подробная инструкция объясняет, как выполнить настройку `SELECT value ;` и проверить состояние компонента после сохранения всех необходимых параметров.';
  const code = '```sql\n' + 'SELECT value ;\n'.repeat(12) + '[hidden](code-only.md)\n```';
  const table = '#|\n|| Параметр | Описание ||\n|| Пример | ' + 'Подробное описание параметра. '.repeat(8) + ' ||\n|#';
  const source = ['# Проверка', paragraph, paragraph, code, code, table, table,
    '- ```sql\n  SELECT value ;\n  ```',
    '    ```\n    SELECT value ;',
    'Текст , пример. [link](missing.md)'].join('\n\n');
  await writeFile(join(docs, 'index.md'), source);
  app.setPath('userData', userData);
  dialog.showOpenDialog = async () => ({canceled:false, filePaths:[project]});
  app.once('browser-window-created', (_event, window) => {
    window.hide();
    window.webContents.once('did-finish-load', async () => {
      try {
        const results = await window.webContents.executeJavaScript(`(async () => {
          const selection = await window.reviewer.selectProject();
          return [await window.reviewer.reviewProject(selection.projectRoot, selection.suggestedDocsRoot),
            await window.reviewer.reviewFile(selection.projectRoot, selection.suggestedDocsRoot, 'index.md')];
        })()`);
        for (const result of results) {
          assert.deepEqual(result.diagnostics, []);
          const repeats = result.findings.filter(f => f.ruleId === 'duplicate-content');
          assert.equal(repeats.length, 2, 'only real prose is duplicated');
          assert.ok(repeats.every(f => f.source === paragraph), 'source snippets must keep inline code');
          const punctuation = result.findings.filter(f => f.ruleId === 'space-before-punctuation');
          assert.equal(punctuation.length, 1);
          assert.equal(punctuation[0].line, source.split('\n').length);
          const links = result.findings.filter(f => f.ruleId === 'broken-local-link');
          assert.equal(links.length, 1);
          assert.equal(links[0].target, 'missing.md');
        }
        assert.equal(await readFile(join(docs, 'index.md'), 'utf8'), source);
        console.log(JSON.stringify({status:'passed', checks:['project and selected-file IPC', 'no code/table duplicate warnings', 'no punctuation warnings inside code', 'prose warnings and original source preserved', 'real links checked after code', 'read-only project']}));
        clearTimeout(deadline);
        BrowserWindow.getAllWindows().forEach(w => w.destroy());
        const root = resolve(temporary);
        assert.ok(root.startsWith(resolve(tmpdir()) + require('node:path').sep));
        assert.ok(root.includes('docreview-issue6-smoke-'));
        await rm(root, {recursive:true, force:true});
        app.exit(0);
      } catch (error) {console.error(error); app.exit(1);}
    });
  });
  require('../../out/main/index.js');
})().catch(error => {console.error(error); app.exit(1);});
