// Run after reviewer:build. Real main/preload/renderer with isolated temporary userData.
const {app, BrowserWindow, dialog} = require('electron');
const {mkdtemp, mkdir, writeFile, readFile, rm} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const {resolve, join} = require('node:path');
const assert = require('node:assert/strict');
const deadline = setTimeout(() => {console.error('Electron smoke timeout'); app.exit(1);}, 45000);
let temporary;

(async () => {
  temporary = await mkdtemp(join(tmpdir(), 'docreview-dictionaries-smoke-'));
  const userData = join(temporary, 'settings');
  const project = join(temporary, 'project');
  const docs = join(project, 'docs', 'ru');
  await mkdir(userData, {recursive:true});
  await mkdir(docs, {recursive:true});
  const source = '# Проверка\n\nКерберезация.\n\n```text\nкерберезация\n```\n';
  await writeFile(join(docs,'index.md'),source);
  const oldRules = [{id:'smoke-kerberos',term:'Старое название',variant:'керберезация',replacement:'керберизация'}];
  const oldWords = ['оркестратор','шардирование','датакаталог', 'я'.repeat(80), ...[...'абвгдежзиклмнопрстуфхцчшщэюя'].map(c => 'датакаталог'+c)];
  await writeFile(join(userData,'user-terminology.json'),JSON.stringify(oldRules));
  await writeFile(join(userData,'user-dictionary.json'),JSON.stringify(oldWords));
  app.setPath('userData', userData);
  dialog.showOpenDialog = async () => ({canceled:false,filePaths:[project]});

  let primary = true;
  app.on('browser-window-created', (_event, window) => {
    if (!primary) return;
    primary = false;
    window.hide();
    window.webContents.setBackgroundThrottling(false);
    window.webContents.once('did-finish-load', async () => {
      try {
        const run = script => window.webContents.executeJavaScript(script);
        const wait = async script => {
          for (let n=0;n<150;n++) {
            if (await run(script)) return;
            await new Promise(resolve => setTimeout(resolve,30));
          }
          const state = await run(`({width:innerWidth,active:document.activeElement?.tagName,error:document.querySelector('[role="alert"]')?.textContent,input:document.querySelector('[aria-label="Новое слово"]')?.value})`);
          throw new Error('UI condition did not become true: '+script+' '+JSON.stringify(state));
        };
        const api = await run(`(async () => {
          const selection = await window.reviewer.selectProject();
          const result = await window.reviewer.reviewTextProject(selection.projectRoot,selection.suggestedDocsRoot);
          const single = await window.reviewer.reviewTextFile(selection.projectRoot,selection.suggestedDocsRoot,'index.md');
          return {result,single};
        })()`);
        assert.deepEqual(api.result.diagnostics, []);
        assert.deepEqual(api.single.diagnostics, []);
        assert.equal(api.result.findings.filter(f => f.ruleId === 'terminology-variant').length,1);
        assert.equal(api.single.findings.filter(f => f.ruleId === 'terminology-variant').length,1);
        assert.match(api.single.findings[0].recommendation,/керберизация/);

        window.webContents.send('reviewer:navigate','dictionary');
        await wait(`document.querySelector('[aria-label="Слова пользователя"]')?.children.length > 10`);
        await wait(`!!document.querySelector('[aria-label="Редактировать вариант керберезация"]')`);
        assert.deepEqual(await run('window.reviewer.getUserTerminology()'),oldRules);
        // Use the real React form, native text entry and persistence for rule CRUD.
        const enter = async (label, value) => {
          await run(`document.querySelector('[aria-label="${label}"]').focus(); document.querySelector('[aria-label="${label}"]').select()`);
          await window.webContents.insertText(value);
          await wait(`document.querySelector('[aria-label="${label}"]').value === ${JSON.stringify(value)}`);
        };
        const submitRule = () => run(`document.querySelector('.term-rule-form').requestSubmit()`);
        await enter('Нежелательный вариант','дата-каталог');
        await enter('Рекомендуемое написание','датакаталог');
        await submitRule();
        await wait(`!!document.querySelector('[aria-label="Редактировать вариант дата-каталог"]')`);
        await run(`document.querySelector('[aria-label="Редактировать вариант керберезация"]').click()`);
        await enter('Рекомендуемое написание','аутентификация Kerberos');
        await submitRule();
        await wait(`document.querySelector('[aria-label="Рекомендуемое написание"]').value === ''`);
        assert.deepEqual((await run('window.reviewer.getUserTerminology()'))[0],{...oldRules[0],replacement:'аутентификация Kerberos'});
        await run(`document.querySelector('[aria-label="Удалить вариант дата-каталог"]').click()`);
        await wait(`!document.querySelector('[aria-label="Удалить вариант дата-каталог"]')`);
        await enter('Поиск слов','ОРК');
        assert.equal(await run(`document.querySelector('[aria-label="Слова пользователя"]').children.length`),1);
        await enter('Поиск слов','');
        await run(`document.querySelector('[aria-label="Новое слово"]').focus()`);
        await window.webContents.insertText('керберизация');
        await wait(`document.querySelector('[aria-label="Новое слово"]').value === 'керберизация'`);
        window.webContents.focus();
        window.webContents.sendInputEvent({type:'keyDown',keyCode:'Enter'});
        window.webContents.sendInputEvent({type:'char',keyCode:'\r'});
        window.webContents.sendInputEvent({type:'keyUp',keyCode:'Enter'});
        await wait(`!!document.querySelector('[aria-label="Удалить слово керберизация"]')`);
        await run(`document.querySelector('[aria-label="Удалить слово керберизация"]').click()`);
        await wait(`[...document.querySelectorAll('button')].some(b=>b.textContent === 'Отменить удаление' && !b.disabled)`);
        await run(`[...document.querySelectorAll('button')].find(b=>b.textContent === 'Отменить удаление').click()`);
        await wait(`!!document.querySelector('[aria-label="Удалить слово керберизация"]')`);

        const layouts = [];
        window.setMinimumSize(400,480);
        for (const width of [1200,520]) {
          window.setContentSize(width,760);
          await wait(`window.innerWidth === ${width}`);
          const layout = await run(`(() => {
            const list = document.querySelector('.user-dictionary-list');
            const style = getComputedStyle(list);
            const page = document.querySelector('.reference-page');
            const columns = document.querySelector('.dictionary-columns');
            const left = document.querySelector('[aria-label="Слова-исключения"]').getBoundingClientRect();
            const right = document.querySelector('[aria-label="Нежелательные термины"]').getBoundingClientRect();
            const wordInput = document.querySelector('[aria-label="Новое слово"]').getBoundingClientRect();
            const variant = document.querySelector('[aria-label="Нежелательный вариант"]').getBoundingClientRect();
            const replacement = document.querySelector('[aria-label="Рекомендуемое написание"]').getBoundingClientRect();
            const submit = document.querySelector('.term-rule-form button[type="submit"]').getBoundingClientRect();
            const clippedRows = [...list.children].some(row => row.scrollWidth > row.clientWidth);
            return {width:innerWidth,columns:getComputedStyle(columns).gridTemplateColumns.split(' ').length,maxHeight:style.maxHeight,overflowY:style.overflowY,
              leftBeforeRight:left.x < right.x, stacked:left.y < right.y, clippedRows,
              sameInputHeight:variant.height === wordInput.height && replacement.height === wordInput.height,
              compactForm:submit.x > replacement.x && Math.abs(submit.y - replacement.y) < 1,
              horizontalOverflow:page.scrollWidth > page.clientWidth, count:list.children.length};
          })()`);
          assert.equal(layout.maxHeight,'none');
          assert.equal(layout.overflowY,'visible');
          assert.equal(layout.horizontalOverflow,false);
          assert.equal(layout.clippedRows,false);
          assert.equal(layout.columns,width === 520 ? 1 : 2);
          assert.equal(layout.sameInputHeight,true);
          if (width > 720) assert.equal(layout.compactForm,true);
          assert.ok(width === 520 ? layout.stacked : layout.leftBeforeRight);
          layouts.push(layout);
          await run(`document.querySelector('.reference-page').scrollTop = 0`);
          await writeFile(resolve(__dirname, `../../out/qa-dictionary-${width}.png`),(await window.webContents.capturePage()).toPNG());
        }
        window.setContentSize(1200,900);

        // A fresh renderer must read the rules back through the real preload/IPC.
        const fresh = new BrowserWindow({show:false,webPreferences:{preload:resolve(__dirname,'../../out/preload/index.js'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
        await fresh.loadFile(resolve(__dirname,'../../out/renderer/index.html'));
        const restored = await fresh.webContents.executeJavaScript(`window.reviewer.getUserTerminology()`);
        assert.equal(restored[0].variant,'керберезация');
        assert.equal(restored[0].term,'Старое название');
        assert.equal(restored[0].replacement,'аутентификация Kerberos');
        const restoredWords = await fresh.webContents.executeJavaScript(`window.reviewer.getUserWords()`);
        assert.deepEqual(new Set(restoredWords),new Set([...oldWords,'керберизация']));
        assert.equal(await readFile(join(docs,'index.md'),'utf8'),source,'review must not change project files');
        const output = {status:'passed',layouts,checks:['real IPC/preload','whole-project and single-file rules','code exclusions','rule CRUD','legacy metadata','word search','Enter','delete and undo','responsive layout','fresh renderer persistence','read-only project']};
        await writeFile(resolve(__dirname,'../../out/qa-smoke.json'),JSON.stringify(output,null,2));
        console.log(JSON.stringify(output,null,2));
        clearTimeout(deadline);
        BrowserWindow.getAllWindows().forEach(w => w.destroy());
        assert.ok(temporary.startsWith(join(tmpdir(),'docreview-dictionaries-smoke-')));
        await rm(temporary,{recursive:true,force:true});
        app.exit(0);
      } catch (error) {console.error(error); app.exit(1);}
    });
  });
  require('../../out/main/index.js');
})().catch(error => {console.error(error); app.exit(1);});
