import {test,expect,_electron as electron} from '@playwright/test';
import {existsSync} from 'node:fs';
import {mkdir,mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';

test('the packaged personalized build opens with an isolated profile and optional sources',async()=>{
  test.setTimeout(60000);
  const executable=join(process.cwd(),'release/personalized/win-unpacked/Canvas Atlas.exe');
  test.skip(!existsSync(executable),'Create the personalized local package first.');
  const root=join(process.cwd(),'.test-tmp');await mkdir(root,{recursive:true});const directory=await mkdtemp(join(root,'personalized-package-'));
  const app=await electron.launch({executablePath:executable,args:[],env:{...process.env,LIVING_CANVAS_USER_DATA:directory}});
  try{
    const page=await app.firstWindow(),errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
    await expect(page.getByRole('button',{name:'Canvas Atlas home'})).toBeVisible();
    const status=await page.evaluate(()=>window.livingCanvas!.getStatus());expect(status.desktop).toBe(true);
    await page.getByRole('button',{name:'New lesson',exact:true}).click();
    await expect(page.getByRole('region',{name:'Optional online study sources'})).toBeVisible();
    await page.getByRole('button',{name:'Find online sources',exact:true}).click();
    await expect(page.getByLabel('Study topic',{exact:true})).toBeVisible();
    expect(errors).toEqual([]);
    await page.screenshot({path:join(root,'personalized-packaged-topic.png'),fullPage:true});
  }finally{
    await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0]?.close()).catch(()=>{});
    await app.close().catch(()=>{});
    await rm(directory,{recursive:true,force:true,maxRetries:10,retryDelay:200});
  }
});
