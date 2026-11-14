import {test,expect,_electron as electron,type ElectronApplication} from '@playwright/test';
import {createHash} from 'node:crypto';
import {mkdir,mkdtemp,readFile,rm} from 'node:fs/promises';
import {basename,dirname,join,resolve} from 'node:path';
import {VOICE_PREVIEW_TEXT} from '@living-canvas/protocol';

test('Gnani preview recovers a temporary failure and retains its connection after retry exhaustion',async()=>{
  test.setTimeout(120000);
  const root=resolve('.test-tmp','gnani-recovery');await mkdir(root,{recursive:true});
  const directory=await mkdtemp(join(root,'native-profile-'));
  const target=resolve(directory);
  if(dirname(target)!==root||!basename(target).startsWith('native-profile-'))throw new Error('Recovery profile cleanup target is outside the isolated test root');
  const fixtures=JSON.parse(await readFile(join(process.cwd(),'tests/fixtures/gnani-float-wav.json'),'utf8')) as {dtype:string;base64:string;rate:number;samples:number[]}[];
  const fixture=fixtures.find(value=>value.dtype==='float32')!;
  const key='fixture-gnani-key-for-recovery-test',executablePath=process.env.LIVING_CANVAS_PACKAGED_EXE;
  let app:ElectronApplication|undefined;
  const keyHash=async()=>createHash('sha256').update(await readFile(join(directory,'gnani-key.enc'))).digest('hex');
  try{
    app=await electron.launch({executablePath,args:executablePath?[]:[join(process.cwd(),'apps/desktop/out/main/app.js')],env:{...process.env,LIVING_CANVAS_USER_DATA:directory}});
    await app.evaluate(({session},{key,audio})=>{
      const state={mode:'success' as 'success'|'recover'|'exhaust',requests:[] as {body:string;text:string;status:number}[]};
      (globalThis as any).__gnaniRecoveryFixture=state;
      const network=session.fromPartition('living-canvas-network',{cache:false});
      network.fetch=(async(input:RequestInfo|URL,init?:RequestInit)=>{
        if(String(input)!=='https://api.vachana.ai/api/v1/tts/inference')throw new Error('Unexpected recovery fixture endpoint');
        if(new Headers(init?.headers).get('X-API-Key-ID')!==key)throw new Error('Missing fixture Gnani authentication');
        const body=String(init?.body),payload=JSON.parse(body);
        const status=state.mode==='exhaust'||state.mode==='recover'&&state.requests.length===0?503:200;
        state.requests.push({body,text:payload.text,status});
        return status===503?Response.json({message:'fixture-private-provider-detail'},{status}):new Response(Buffer.from(audio,'base64'),{headers:{'Content-Type':'audio/wav'}});
      }) as typeof network.fetch;
    },{key,audio:fixture.base64});
    const page=await app.firstWindow();
    await expect(page.getByRole('button',{name:'Canvas Atlas home'})).toBeVisible();
    await page.getByRole('button',{name:'Open settings',exact:true}).click();
    await page.getByLabel('Gnani voice',{exact:true}).selectOption('Kalpana');
    await page.getByLabel('Gnani AI API key').fill(key);
    await page.getByRole('button',{name:'Connect Gnani AI',exact:true}).click();
    await expect(page.getByRole('button',{name:'Use Gnani voice',exact:true})).toBeEnabled();
    await page.getByRole('button',{name:'Use Gnani voice',exact:true}).click();
    await expect.poll(()=>page.evaluate(()=>(window as any).livingCanvas.getVoiceConfiguration())).toMatchObject({provider:'gnani',hasGnaniKey:true,gnani:{modelId:'timbre-v3.0',voiceId:'Kalpana',language:'auto'}});
    const connectedHash=await keyHash();
    expect((await readFile(join(directory,'gnani-key.enc'))).toString()).not.toContain(key);
    await page.evaluate(()=>{
      (window as any).__gnaniRecoveryStarts=[];
      const Native=window.AudioContext;
      window.AudioContext=class extends Native{
        createBufferSource(){
          const source=super.createBufferSource(),start=source.start.bind(source);
          source.start=(when=0,offset=0,duration?:number)=>{
            if(duration===undefined)start(when,offset);else start(when,offset,duration);
            (window as any).__gnaniRecoveryStarts.push({native:source.buffer instanceof AudioBuffer,sampleRate:source.buffer?.sampleRate,duration:source.buffer?.duration,samples:Array.from(source.buffer!.getChannelData(0))});
          };
          return source;
        }
      };
    });
    await app.evaluate(()=>{const state=(globalThis as any).__gnaniRecoveryFixture;state.mode='recover';state.requests=[];});
    const preview=page.getByRole('button',{name:'Preview Gnani voice',exact:true});
    await preview.click();
    await expect.poll(()=>page.evaluate(()=>(window as any).__gnaniRecoveryStarts.length),{timeout:15000}).toBe(1);
    await expect(preview).toBeEnabled();
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(await page.evaluate(()=>(window as any).__gnaniRecoveryStarts)).toEqual([{native:true,sampleRate:fixture.rate,duration:fixture.samples.length/fixture.rate,samples:fixture.samples}]);
    const recovered=await app.evaluate(()=>(globalThis as any).__gnaniRecoveryFixture.requests as {body:string;text:string;status:number}[]);
    expect(recovered.map(value=>value.status)).toEqual([503,200]);
    expect(recovered.map(value=>value.text)).toEqual([VOICE_PREVIEW_TEXT,VOICE_PREVIEW_TEXT]);
    expect(recovered[1].body).toBe(recovered[0].body);

    await app.evaluate(()=>{const state=(globalThis as any).__gnaniRecoveryFixture;state.mode='exhaust';state.requests=[];});
    await preview.click();
    const alert=page.getByRole('alert');
    await expect(alert).toHaveText('Voice playback stopped: Gnani is temporarily unavailable. Retry or select another saved voice provider. (HTTP 503; 3 attempts)',{timeout:15000});
    await expect(alert).not.toContainText(/Error invoking remote method|lc:synthesizeSpeech|fixture-private-provider-detail/);
    await expect(preview).toBeEnabled();
    expect(await page.evaluate(()=>(window as any).__gnaniRecoveryStarts.length)).toBe(1);
    const exhausted=await app.evaluate(()=>(globalThis as any).__gnaniRecoveryFixture.requests as {body:string;text:string;status:number}[]);
    expect(exhausted.map(value=>value.status)).toEqual([503,503,503]);
    expect(exhausted.map(value=>value.body)).toEqual([recovered[0].body,recovered[0].body,recovered[0].body]);
    expect(await keyHash()).toBe(connectedHash);
    expect(await page.evaluate(()=>(window as any).livingCanvas.getVoiceConfiguration())).toMatchObject({provider:'gnani',hasGnaniKey:true,gnani:{modelId:'timbre-v3.0',voiceId:'Kalpana',language:'auto'}});
    await expect(page.getByLabel('Gnani voice',{exact:true})).toHaveValue('Kalpana');
    await expect(page.getByLabel('Gnani model')).toHaveValue('timbre-v3.0');
    await expect(page.getByLabel('Gnani language')).toHaveValue('auto');
  }finally{
    if(app){await app.evaluate(({BrowserWindow})=>{for(const window of BrowserWindow.getAllWindows())window.close();}).catch(()=>{});await app.close().catch(()=>{});}
    await rm(target,{recursive:true,force:true,maxRetries:10,retryDelay:200});
  }
});
