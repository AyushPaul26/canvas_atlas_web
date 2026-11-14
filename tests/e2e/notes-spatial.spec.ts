import {test,expect,_electron as electron} from '@playwright/test';
import {mkdir,mkdtemp,rm} from 'node:fs/promises';
import {join,resolve,sep} from 'node:path';
import type {SpatialScene} from '@living-canvas/protocol';

test('printable 3D snapshots use the real model renderer, keep labels and exclude interactive controls',async()=>{
  const root=resolve('.test-tmp/notes-spatial');await mkdir(root,{recursive:true});const directory=await mkdtemp(join(root,'native-'));
  const app=await electron.launch({args:[join(process.cwd(),'tests/fixtures/notes-spatial-shell.mjs')],env:{...process.env,ATLAS_FIXTURE_ROOT:directory}});
  try{
    const page=await app.firstWindow();
    await page.waitForFunction(()=>typeof (window as any).renderNotesSpatial==='function');
    const scene:SpatialScene={nodes:[{id:'chloroplast',kind:'sphere',position:[0,0,0],scale:[4,2,1.8],material:'wireframe',label:'Chloroplast'},...Array.from({length:9},(_,i)=>({id:`thylakoid-${i}`,kind:'cylinder' as const,position:[(Math.floor(i/3)-1)*.9,((i%3)-1)*.28,0] as [number,number,number],scale:[.8,.15,.8] as [number,number,number],material:'green' as const}))],camera:{position:[0,0,7],target:[0,0,0]},fallbackDescription:'Schematic chloroplast with stacked thylakoids.'};
    await page.evaluate(value=>(window as any).renderNotesSpatial({scene:value,assets:{}}),scene);
    await expect(page.getByRole('img',{name:scene.fallbackDescription})).toBeVisible();
    await expect(page.getByRole('button',{name:'Reset 3D view'})).not.toBeVisible();
    await expect(page.locator('.spatial-view-label:not([hidden])')).toHaveCount(1);
    const box=await page.locator('.spatial-view-viewport').boundingBox();expect(box).toMatchObject({x:0,y:0});
    // Windows rounds DIP content sizes at fractional desktop scale factors.
    expect(Math.abs(box!.width-1280)).toBeLessThan(4);expect(Math.abs(box!.height-720)).toBeLessThan(4);
    const proof=await app.evaluate(async({BrowserWindow})=>{const image=await BrowserWindow.getAllWindows()[0].webContents.capturePage(),bitmap=image.toBitmap();let green=0,dark=0;for(let i=0;i<bitmap.length;i+=4){const [b,g,r]=bitmap.subarray(i,i+3);if(g>r*1.1&&g>b*1.05)green++;if(r<100&&g<100&&b<120)dark++;}return {green,dark};});
    expect(proof.green).toBeGreaterThan(2000);expect(proof.dark).toBeGreaterThan(1000);
    await page.screenshot({path:join(root,'chloroplast-print.png')});
  }finally{
    await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0]?.close()).catch(()=>{});await app.close();
    if(resolve(directory).startsWith(root+sep))await rm(directory,{recursive:true,force:true,maxRetries:10,retryDelay:50});
  }
});
