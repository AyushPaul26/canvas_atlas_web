import {test,expect,_electron as electron,type ElectronApplication} from '@playwright/test';
import {mkdir,mkdtemp,rm} from 'node:fs/promises';
import {join,resolve,sep} from 'node:path';
import {installNativeUniverseHandoff} from './fixtures/native-universe-handoff';

test('native Universe handoff retries, preserves source, and waits for explicit teaching',async()=>{
 test.setTimeout(120000);
 const root=resolve('.test-tmp/universe-learning-handoff');await mkdir(join(root,'evidence'),{recursive:true});const directory=await mkdtemp(join(root,'profile-'));
 let app:ElectronApplication|undefined;const errors:string[]=[];
 const launch=async()=>{const env:Record<string,string>={...Object.fromEntries(Object.entries(process.env).filter((entry):entry is [string,string]=>entry[1]!==undefined)),LIVING_CANVAS_USER_DATA:directory};delete env.ELECTRON_RUN_AS_NODE;const instance=await electron.launch({args:[join(process.cwd(),'apps/desktop/out/main/app.js')],env});await installNativeUniverseHandoff(instance);return instance;};
 const close=async()=>{if(!app)return;await app.evaluate(({BrowserWindow})=>{for(const window of BrowserWindow.getAllWindows())window.close();}).catch(()=>{});await app.close();app=undefined;};
 try{
  app=await launch();let page=await app.firstWindow();page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(message.type()==='error')console.error('Renderer:',message.text());});
  await expect(page.getByRole('button',{name:'Canvas Atlas home'})).toBeVisible();await page.evaluate(async()=>{await (window as any).livingCanvas.connectTeachingKey({providerId:'groq',key:'fixture-groq-key-only'});});
  await page.getByRole('button',{name:'Know Your Universe',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Crab Pulsar',exact:true}).first()).toBeVisible();
  await page.getByRole('textbox',{name:'Ask the guide'}).fill('Hi');await page.getByRole('button',{name:'Ask guide',exact:true}).click();
  await expect(page.getByText('Hi! What would you like to explore?',{exact:true})).toBeVisible();
  await page.setViewportSize({width:900,height:760});const cta=page.getByRole('button',{name:'Learn in Canvas Atlas',exact:true});await expect(cta).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);await cta.scrollIntoViewIfNeeded();await page.screenshot({path:join(root,'evidence','universe-footer.png')});
  await cta.click();await expect(page.getByRole('button',{name:'Retry roadmap',exact:true})).toBeVisible();
  const sessions=await page.evaluate(()=>(window as any).livingCanvas.getSessions());expect(sessions).toHaveLength(1);const id=sessions[0].id;
  const before=await page.evaluate(id=>(window as any).livingCanvas.loadSession(id),id);expect(before.origin).toBeTruthy();expect(before.beats).toHaveLength(0);
  expect(await app.evaluate(()=>(globalThis as any).__universeHandoff)).toMatchObject({planning:1,story:0,teaching:0,guide:1,unexpected:0});
  await page.getByRole('button',{name:'Retry roadmap',exact:true}).click();await expect(page.getByRole('region',{name:'Learning roadmap'})).toBeVisible();await page.getByRole('region',{name:'Learning roadmap'}).screenshot({path:join(root,'evidence','universe-roadmap.png')});
  const planned=await page.evaluate(id=>(window as any).livingCanvas.loadSession(id),id);expect(planned.origin).toEqual(before.origin);expect(planned.plan.sourceDocumentIds).toContain(before.origin.documentId);expect(planned.plan.concepts[0].sourceRefs.length).toBeGreaterThan(0);expect(planned.beats).toHaveLength(0);
  expect(await app.evaluate(()=>(globalThis as any).__universeHandoff)).toMatchObject({planning:2,story:0,teaching:0,unexpected:0});
  await page.getByRole('button',{name:'Start Teaching',exact:true}).first().click();await expect(page.getByText('What does the snapshot tell us?',{exact:true})).toBeVisible({timeout:30000});
  await page.getByRole('button',{name:/View source/}).first().click();await expect(page.getByRole('dialog')).toBeVisible();await page.getByRole('button',{name:'Close source',exact:true}).click();
  expect((await page.evaluate(()=>(window as any).livingCanvas.getSessions()))).toHaveLength(1);expect(await app.evaluate(()=>(globalThis as any).__universeHandoff.unexpected)).toBe(0);
  await close();app=await launch();page=await app.firstWindow();page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(message.type()==='error')console.error('Renderer:',message.text());});const restored=await page.evaluate(id=>(window as any).livingCanvas.loadSession(id),id);expect(restored.origin).toEqual(before.origin);expect(restored.plan).toEqual(planned.plan);expect(restored.beats.length).toBeGreaterThan(0);expect(errors).toEqual([]);expect(await app.evaluate(()=>(globalThis as any).__universeHandoff.unexpected)).toBe(0);
 }catch(error){if(app)console.error('Native fixture diagnostics:',await app.evaluate(()=>(globalThis as any).__universeHandoff));throw error;}
 finally{await close().catch(()=>{});if(directory.startsWith(root+sep))await rm(directory,{recursive:true,force:true,maxRetries:10,retryDelay:200});}
});



