import {_electron as electron,expect} from '@playwright/test';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';

// Opt-in native verification. The profile must already hold authorized protected
// connections. This script never reads credentials or supplies simulated output.
const profile=process.env.CANVAS_ATLAS_LIVE_PROFILE;
const executable=process.env.LIVING_CANVAS_PACKAGED_EXE;
if(!profile)throw Error('An isolated authorized CANVAS_ATLAS_LIVE_PROFILE is required.');
const output=resolve(process.env.CANVAS_ATLAS_EVAL_OUTPUT??'.test-tmp/lesson-reliability-live');
await mkdir(output,{recursive:true});
const report={stage:'startup',startedAt:new Date().toISOString(),checkAnswers:[],pauseTests:[]};
const checkpoints=new Map();
function evidence(sessionId){
  const db=new DatabaseSync(join(resolve(profile),'lessons.sqlite'),{readOnly:true});
  try{
    const raw=db.prepare('SELECT payload FROM playback_checkpoints WHERE session_id=?').get(sessionId)?.payload;
    const checkpoint=raw?JSON.parse(raw):undefined;
    if(checkpoint)checkpoints.set(`${checkpoint.cursor.beatId}:${checkpoint.completedChunkIds.length}:${checkpoint.receipt?.audioResult??''}`,checkpoint);
    return {checkpoint,stories:db.prepare('SELECT payload FROM visual_story_plans WHERE session_id=?').all(sessionId).map(row=>JSON.parse(row.payload)),completed:db.prepare("SELECT payload FROM events WHERE session_id=? AND json_extract(payload,'$.type')='presentation-progress' AND json_extract(payload,'$.complete')=1 ORDER BY seq").all(sessionId).map(row=>JSON.parse(row.payload))};
  }finally{db.close();}
}
let desktop,page;
const publish=async()=>{await writeFile(join(output,'progress.json'),JSON.stringify(report,null,2));};
const pauseProof=async(label)=>{
  await page.getByRole('button',{name:'Pause teaching',exact:true}).click();
  await expect(page.getByRole('button',{name:'Resume teaching',exact:true})).toBeEnabled();
  await page.waitForTimeout(200);
  const pausedCheckpoint=report.sessionId?evidence(report.sessionId).checkpoint:undefined;
  const before=await page.evaluate(()=>({starts:window.__liveProof.audio.length,beats:window.__liveProof.beats.length}));
  await page.waitForTimeout(1600);
  const after=await page.evaluate(()=>({starts:window.__liveProof.audio.length,beats:window.__liveProof.beats.length}));
  assert.equal(after.starts,before.starts,'Audio must not start while paused');
  const stillPaused=report.sessionId?evidence(report.sessionId).checkpoint:undefined;
  assert.deepEqual(stillPaused?.cursor,pausedCheckpoint?.cursor,'Paused narration position must remain stable');
  assert.deepEqual(stillPaused?.visualTiming,pausedCheckpoint?.visualTiming,'Paused camera timeline must remain stable');
  await page.screenshot({path:join(output,`${label}-paused.png`)});
  await page.getByRole('button',{name:'Resume teaching',exact:true}).click();
  report.pauseTests.push({label,before,after,pausedCursor:pausedCheckpoint?.cursor,pausedVisualTiming:pausedCheckpoint?.visualTiming,resumeEnabled:true});await publish();
};
try{
  desktop=await electron.launch({...(executable?{executablePath:resolve(executable),args:[]}:{args:[resolve('apps/desktop/out/main/app.js')]}),env:{...process.env,LIVING_CANVAS_USER_DATA:resolve(profile)},timeout:30000});
  page=await desktop.firstWindow();await expect(page.getByRole('button',{name:'Canvas Atlas home'})).toBeVisible();
  await page.evaluate(()=>{
    window.__liveProof={audio:[],ended:0,beats:[],events:[],runtimeErrors:[]};
    const proof=window.__liveProof;
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      proof.audio.push({at:Date.now(),offset:args[1]??0,duration:this.buffer?.duration,sampleRate:this.buffer?.sampleRate,hasSignal:this.buffer?.getChannelData(0).some(value=>Math.abs(value)>.00001)});
      this.addEventListener('ended',()=>{proof.ended++;},{once:true});return Reflect.apply(start,this,args);
    };
    window.livingCanvas.onEvent(event=>{
      if(event.type==='beat')proof.beats.push(event.beat);
      if(proof.events.length<1000)proof.events.push(event.type==='beat'?{type:event.type,beatId:event.beat.id,story:event.beat.story}:event);
    });
    window.addEventListener('error',event=>proof.runtimeErrors.push(event.message));
    window.addEventListener('unhandledrejection',()=>proof.runtimeErrors.push('Unhandled rejection'));
  });
  report.version=await desktop.evaluate(({app})=>app.getVersion());
  await page.evaluate(()=>window.livingCanvas.getModels());
  const status=await page.evaluate(()=>window.livingCanvas.getStatus());
  assert.equal(status.teachingReady,true,'Real teaching connection must be ready');
  report.model={provider:status.teachingProvider,model:status.model};
  const voice=await page.evaluate(()=>window.livingCanvas.getVoiceConfiguration());
  report.voice={provider:voice.provider};
  assert.ok(voice.provider==='gnani'?voice.hasGnaniKey:voice.provider==='elevenlabs'?voice.hasKey:true);
  await page.evaluate(()=>window.livingCanvas.setLearningPreferences({level:'beginner',pace:'steady',depth:'detailed'}));
  report.stage='planning';await publish();
  await page.getByRole('button',{name:/Start learning/}).click();
  await page.getByLabel('What would you like to learn today?').fill('Teach me photosynthesis in one compact complete beginner lesson, with a single roadmap concept and a connected three-shot visual story: the whole plant, a leaf, then a chloroplast. Visually zoom plant to leaf to chloroplast with a short narrated explanation at each view. Explain sunlight, water, carbon dioxide, sugar and oxygen, then the light reactions and Calvin cycle at beginner level. Ask an understanding check and a fresh application question; after correct answers finish the lesson. Show schematic enlargements honestly, not literal physical scale.');
  await page.getByRole('button',{name:'Create roadmap',exact:true}).click();
  await expect(page.getByRole('button',{name:'Start Teaching',exact:true}).first()).toBeVisible({timeout:300000});
  report.stage='teaching';await publish();
  await page.getByRole('button',{name:'Start Teaching',exact:true}).first().click();
  // Reproduce the reported boundary: pause while the first beat is generating.
  await expect(page.getByRole('button',{name:'Pause teaching',exact:true})).toBeEnabled({timeout:15000});
  await page.getByRole('button',{name:'Pause teaching',exact:true}).click();
  const deadline=Date.now()+40*60*1000;
  let firstResumed=false,midPaused=false,lastBeats=0,lastLog=0,pendingQuestion;const focusedScreenshots=new Set(),answeredQuestions=new Set();
  while(Date.now()<deadline){
    const proof=await page.evaluate(()=>window.__liveProof);
    const summaries=await page.evaluate(()=>window.livingCanvas.getSessions());
    const summary=summaries[0];
    const saved=summary?await page.evaluate(id=>window.livingCanvas.loadSession(id),summary.id):undefined;
    if(saved){report.sessionId=saved.id;report.progress=saved.learningProgress;report.acceptedBeats=saved.beats.length;report.understanding=saved.understanding;report.modelRuns=saved.modelRuns;}
    const durable=saved?evidence(saved.id):undefined;
    if(durable?.checkpoint){
      const checkpoint=durable.checkpoint,beat=proof.beats.find(item=>item.id===checkpoint.cursor.beatId);
      const cameraIds=beat?.cues?.filter(cue=>cue.action.type==='camera'||cue.action.type==='camera3d').map(cue=>cue.id)??[];
      if(cameraIds.length&&cameraIds.every(id=>checkpoint.appliedCueIds.includes(id))&&!focusedScreenshots.has(beat.id)&&checkpoint.completedChunkIds.length){
        focusedScreenshots.add(beat.id);await page.screenshot({path:join(output,`focused-${beat.story?.focusObjectId??focusedScreenshots.size}.png`)});
      }
    }
    report.audio={starts:proof.audio.length,ended:proof.ended,signalBuffers:proof.audio.filter(item=>item.hasSignal).length};
    report.preparedBeats=proof.beats.map(beat=>({id:beat.id,next:beat.next,story:beat.story,spatialNodes:beat.spatialScene?.nodes?.length??0,cues:beat.cues?.map(cue=>({id:cue.id,action:cue.action.type}))}));
    const alerts=await page.getByRole('alert').allTextContents();
    if(alerts.length){report.alerts=alerts;throw Error('LIVE_APP_ALERT');}
    if(proof.runtimeErrors.length){report.runtimeErrors=proof.runtimeErrors;throw Error('LIVE_RUNTIME_ERROR');}
    if(!firstResumed&&proof.beats.length){
      assert.equal(proof.audio.length,0,'Queued first beat must stay silent while paused');
      await expect(page.getByRole('button',{name:'Resume teaching',exact:true})).toBeEnabled();
      await page.screenshot({path:join(output,'first-beat-queued-paused.png')});
      await page.getByRole('button',{name:'Resume teaching',exact:true}).click();
      report.pauseTests.push({label:'generation-pause-before-first-beat',queuedBeats:proof.beats.length,audioStartsBeforeResume:0,resumeEnabled:true});firstResumed=true;
    }
    if(firstResumed&&!midPaused&&proof.audio.length>0&&await page.getByRole('button',{name:'Pause teaching',exact:true}).isEnabled()){
      await page.waitForTimeout(1200);await pauseProof('narration');midPaused=true;
    }
    if(proof.beats.length>lastBeats){
      lastBeats=proof.beats.length;await writeFile(join(output,'prepared-beats.json'),JSON.stringify(proof.beats,null,2));
      await page.screenshot({path:join(output,`shot-${String(lastBeats).padStart(2,'0')}.png`)});
    }
    const check=saved?.learningProgress?.pendingCheck;
    if(check&&!check.evidence&&await page.getByRole('region',{name:'Understanding check'}).isVisible()){
      const key=`${check.beatId??saved.beats.at(-1)?.id}:${check.question}`;
      if(!answeredQuestions.has(key)&&pendingQuestion!==key){pendingQuestion=key;report.stage='awaiting-test-answer';report.pendingQuestion={key,question:check.question};await publish();console.log(JSON.stringify({stage:report.stage,question:check.question}));}
      let response;try{response=JSON.parse(await readFile(join(output,'answer.json'),'utf8'));}catch{/* No answer yet. */}
      if(!answeredQuestions.has(key)&&response?.key===key&&typeof response.answer==='string'){
        await page.getByLabel('Your answer',{exact:true}).fill(response.answer);
        await page.getByRole('button',{name:'Share answer',exact:true}).click();
        answeredQuestions.add(key);report.checkAnswers.push({question:check.question,answer:response.answer});delete report.pendingQuestion;report.stage='teaching';pendingQuestion=undefined;
      }
    }
    if(saved?.learningProgress?.status==='completed'){
      assert.ok(firstResumed&&midPaused);assert.ok(report.audio.signalBuffers>0);
      assert.ok(report.checkAnswers.length>=2,'The lesson must exercise a diagnostic and a fresh application question');
      assert.ok(saved.understanding?.length>=2,'Actual assessments must be recorded');
      assert.ok(proof.ended>=proof.beats.length,'Real audio buffers must finish');
      const completedIds=new Set(durable.completed.map(item=>item.beatId));
      for(const beat of proof.beats)assert.ok(completedIds.has(beat.id),`Prepared beat ${beat.id} was never completely heard and presented`);
      const focus=proof.beats.flatMap(beat=>{
        if(!beat.story)return [];
        const story=durable.stories.find(item=>item.id===beat.story.storyId&&item.revision===beat.story.storyRevision);
        const object=story?.objects.find(item=>item.id===beat.story.focusObjectId);
        return [{beatId:beat.id,representation:object?.representation,name:object?.name,cameraCueIds:beat.cues.filter(cue=>cue.action.type==='camera'||cue.action.type==='camera3d').map(cue=>cue.id),spatialNodes:beat.spatialScene?.nodes?.length??0}];
      });
      let previous=-1;
      for(const representation of ['plant','leaf','chloroplast']){
        const index=focus.findIndex((item,i)=>i>previous&&item.representation===representation);
        assert.ok(index>previous,`Missing ordered ${representation} focus`);previous=index;
        const item=focus[index];assert.ok(item.cameraCueIds.length>0,`Missing ${representation} camera cue`);
        assert.ok([...checkpoints.values()].some(checkpoint=>checkpoint.cursor.beatId===item.beatId&&item.cameraCueIds.every(id=>checkpoint.appliedCueIds.includes(id))),`Missing applied ${representation} camera evidence`);
      }
      assert.ok(durable.checkpoint.receipt?.audioResult==='completed'&&durable.checkpoint.receipt.visualComplete,'Last step needs a successful audio and visual receipt');
      report.focus=focus;report.presentationCompletions=durable.completed.length;report.stage='complete';report.completedAt=new Date().toISOString();
      await writeFile(join(output,'playback-evidence.json'),JSON.stringify({checkpoints:[...checkpoints.values()],completed:durable.completed,stories:durable.stories},null,2));
      await writeFile(join(output,'complete-session.json'),JSON.stringify(saved,null,2));
      await page.screenshot({path:join(output,'complete-lesson.png')});break;
    }
    if(Date.now()-lastLog>15000){await publish();console.log(JSON.stringify({stage:report.stage,beats:report.acceptedBeats,audio:report.audio,status:report.progress?.status,concept:report.progress?.activeConceptId}));lastLog=Date.now();}
    await page.waitForTimeout(1500);
  }
  assert.equal(report.stage,'complete','Complete lesson must finish within live verification budget');
}catch(error){report.failed=true;report.failure=error instanceof Error?error.message.slice(0,1600):'LIVE_FAILED';process.exitCode=1;await page?.screenshot({path:join(output,'failure.png')}).catch(()=>{});}
finally{
  await publish();
  if(desktop){await desktop.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0]?.close()).catch(()=>{});await desktop.close().catch(()=>{});}
  console.log(JSON.stringify({stage:report.stage,failed:report.failed??false,output}));
}
