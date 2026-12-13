import {test,expect,_electron as electron,type ElectronApplication} from '@playwright/test';
import {mkdirSync,mkdtempSync} from 'node:fs';
import {join} from 'node:path';

test('signed-out universe exploration loads genuine media and preserves a saved snapshot across restart',async()=>{
 test.setTimeout(90000);
 const root=join(process.cwd(),'.test-tmp','know-your-universe');mkdirSync(root,{recursive:true});
 const directory=mkdtempSync(join(root,'e2e-profile-'));
 const launch=()=>electron.launch({...process.env.LIVING_CANVAS_E2E_EXE?{executablePath:process.env.LIVING_CANVAS_E2E_EXE,args:[]}:{args:[join(process.cwd(),'apps/desktop/out/main/app.js')]},env:{...process.env,LIVING_CANVAS_USER_DATA:directory}});
 let app:ElectronApplication|undefined;
 try{
  app=await launch();let page=await app.firstWindow();const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  await expect(page.getByRole('button',{name:'Know Your Universe',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Know Your Universe',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Crab Pulsar',exact:true}).first()).toBeVisible();
  await expect(page.locator('.uy-viewport-surface canvas')).toBeVisible();
  await page.screenshot({path:join(root,'universe-desktop.png'),fullPage:true});
  await page.getByRole('button',{name:'Vela Pulsar pulsar',exact:true}).click();
  await page.getByRole('button',{name:'Observations',exact:true}).click();
  await page.getByRole('button',{name:'Load observation image',exact:true}).click();
  await expect(page.locator('.uy-media img')).toBeVisible();
  expect(await page.locator('.uy-media img').evaluate((image:HTMLImageElement)=>image.naturalWidth)).toBeGreaterThan(100);
  await page.getByRole('button',{name:'Sound',exact:true}).click();
  await page.getByRole('button',{name:'Load verified audio',exact:true}).click();
  await expect(page.locator('.uy-media audio')).toBeVisible();
  await page.locator('.uy-media audio').evaluate(async(audio:HTMLAudioElement)=>{audio.volume=0;await audio.play();});
  await expect.poll(()=>page.locator('.uy-media audio').evaluate((audio:HTMLAudioElement)=>audio.currentTime)).toBeGreaterThan(0);
  await page.getByRole('button',{name:'Overview',exact:true}).click();
  await page.getByLabel('Personal note',{exact:true}).fill('Return to the dated Vela evidence.');
  await page.getByRole('button',{name:'Zoom universe in',exact:true}).click();
  await page.getByRole('button',{name:'Save view',exact:true}).click();
  await expect(page.getByText('View and personal note saved on this device.',{exact:true})).toBeVisible();
  const saved=await page.evaluate(async()=>{const bridge=(window as any).livingCanvas;return {views:await bridge.listUniverseExplorations(),lessons:await bridge.getSessions()};});
  expect(saved.views).toHaveLength(1);expect(saved.lessons).toHaveLength(0);const original=saved.views[0];expect(original.view.paused).toBe(true);
  await page.setViewportSize({width:900,height:760});
  await page.screenshot({path:join(root,'universe-compact.png'),fullPage:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
  await page.getByRole('button',{name:'My space',exact:true}).click();
  await expect(page.locator('.uy-workspace')).toHaveCount(0);
  expect(errors).toEqual([]);
  await app.close();app=await launch();page=await app.firstWindow();
  await page.getByRole('button',{name:'Know Your Universe',exact:true}).click();
  await page.getByRole('button',{name:'Saved',exact:true}).click();
  await page.getByRole('button',{name:'Reopen Vela Pulsar exploration',exact:true}).click();
  await expect(page.getByLabel('Personal note',{exact:true})).toHaveValue('Return to the dated Vela evidence.');
  const reopened=await page.evaluate(async()=>(window as any).livingCanvas.listUniverseExplorations());
  expect(reopened[0].view).toEqual(original.view);
 }finally{await app?.close().catch(()=>{});}
});
