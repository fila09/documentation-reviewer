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
  const code = '```sql\n' + 'SELECT value ;\n'.repeat(12) + '```';
  const source = '# Проверка\n\nКерберезация.\n\n' + code + '\n\n' + code + '\n';
  await writeFile(join(docs,'index.md'),source);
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
          const words = ['оркестратор','шардирование','датакаталог', ...[...'абвгдежзиклмнопрстуфхцчшщэюя'].map(c => 'датакаталог'+c)];
          await window.reviewer.setUserWords(words);
          const rules = [{id:'smoke-kerberos',term:'Керберизация',variant:'керберезация',replacement:'керберизация'}];
          await window.reviewer.setUserTerminology(rules);
          const selection = await window.reviewer.selectProject();
          const result = await window.reviewer.reviewTextProject(selection.projectRoot,selection.suggestedDocsRoot);
          const single = await window.reviewer.reviewTextFile(selection.projectRoot,selection.suggestedDocsRoot,'index.md');
          const ordinary = await window.reviewer.reviewProject(selection.projectRoot,selection.suggestedDocsRoot);
          return {result,single,ordinary};
        })()`);
        assert.deepEqual(api.result.diagnostics, []);
        assert.deepEqual(api.single.diagnostics, []);
        assert.equal(api.result.findings.filter(f => f.ruleId === 'terminology-variant').length,1);
        assert.equal(api.single.findings.filter(f => f.ruleId === 'terminology-variant').length,1);
        assert.match(api.single.findings[0].recommendation,/керберизация/);
        assert.equal(api.ordinary.findings.filter(f => ['duplicate-content','space-before-punctuation'].includes(f.ruleId)).length,0);

        window.webContents.send('reviewer:navigate','dictionary');
        await wait(`document.querySelector('[aria-label="Слова пользователя"]')?.children.length > 10`);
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
            return {width:innerWidth,columns:style.gridTemplateColumns.split(' ').length,maxHeight:style.maxHeight,overflowY:style.overflowY,
              horizontalOverflow:page.scrollWidth > page.clientWidth, count:list.children.length};
          })()`);
          assert.equal(layout.maxHeight,'none');
          assert.equal(layout.overflowY,'visible');
          assert.equal(layout.horizontalOverflow,false);
          assert.ok(width === 520 ? layout.columns === 1 : layout.columns >= 3);
          layouts.push(layout);
          await writeFile(resolve(__dirname, `../../out/qa-dictionary-${width}.png`),(await window.webContents.capturePage()).toPNG());
        }
        window.setContentSize(1200,900);
        window.webContents.send('reviewer:navigate','terms');
        await wait(`!!document.querySelector('[aria-label="Редактировать вариант керберезация"]')`);
        await run(`document.querySelector('.user-terminology').scrollIntoView()`);
        await writeFile(resolve(__dirname,'../../out/qa-terminology.png'),(await window.webContents.capturePage()).toPNG());

        // A fresh renderer must read the rules back through the real preload/IPC.
        const fresh = new BrowserWindow({show:false,webPreferences:{preload:resolve(__dirname,'../../out/preload/index.js'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
        await fresh.loadFile(resolve(__dirname,'../../out/renderer/index.html'));
        const restored = await fresh.webContents.executeJavaScript(`window.reviewer.getUserTerminology()`);
        assert.equal(restored[0].variant,'керберезация');
        assert.equal(await readFile(join(docs,'index.md'),'utf8'),source,'review must not change project files');
        const output = {status:'passed',layouts,checks:['real IPC/preload','whole-project and single-file rules','code exclusions','Enter','delete and undo','responsive layout','fresh renderer persistence','read-only project']};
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
