import {randomUUID} from 'node:crypto';
import type {LessonSession,SourceExcerpt,TeachingBeat} from '@living-canvas/protocol';
import {visualStoryPlanSchema,storyShotDraftSchema,type VisualStoryPlan,type CompiledStoryShot} from '../../../../../packages/protocol/src/visual-story';
import {compileStoryShot} from '../../../../../packages/scene/src/story/compiler';
import {buildStoryPlanningInstructions,getStoryPlanningParameters,getStoryShotParameters} from '../../../../../packages/teacher/src/story-planner';
import {parseToolInput} from '../../../../../packages/teacher/src/tool-schema';
import {assertSuppliedSourceRefs,requiredUniverseOrientation} from '../../../../../packages/teacher/src/index';
import type {SessionRepository} from '../storage/session-repository';
import type {StoryRepository} from '../storage/story-repository';
import {completeTeaching,type TeachingProvider} from './provider-contract';
import {admitSafetyTask,type SafetyGate,type SafetyTask} from '../safety/contracts';

type Options={store:SessionRepository;stories:StoryRepository;provider:TeachingProvider;model():string|undefined;safety?:SafetyGate;evidence?:(lesson:LessonSession,request:string)=>Promise<SourceExcerpt[]>};
export class VisualStoryPlanner{
  constructor(private readonly options:Options){}
  async plan(input:{sessionId:string;conceptId:string},signal:AbortSignal):Promise<VisualStoryPlan>{
    signal.throwIfAborted();
    const lesson=this.options.store.load(input.sessionId),plan=lesson.plan,concept=plan?.concepts.find(item=>item.id===input.conceptId);
    if(!plan||!concept)throw new Error('Choose an active concept before planning a visual story.');
    const previous=this.options.stories.latest(lesson.id,concept.id);
    if(previous?.planId===plan.id&&previous.planVersion===plan.version){await this.options.safety?.inspect(previous,'saved-content',signal);signal.throwIfAborted();return previous;}
    const model=this.options.model();if(!model)throw new Error('Choose a teaching model.');
    const scope=this.options.provider.scope?.(),identity=this.options.provider.identity?.(),snapshot=JSON.stringify(lesson);
    const current=()=>{signal.throwIfAborted();if(model!==this.options.model()||identity!==this.options.provider.identity?.()||JSON.stringify(scope)!==JSON.stringify(this.options.provider.scope?.())||JSON.stringify(this.options.store.load(lesson.id))!==snapshot)throw new Error('The story request changed while preparing.');};
    const evidence=await this.options.evidence?.(lesson,lesson.topic)??[];current();
    requiredUniverseOrientation(lesson,evidence);
    const context={topic:lesson.topic,request:lesson.messages.filter(m=>m.role==='student').at(-1)?.text,planId:plan.id,planVersion:plan.version,concept,learningPreferences:lesson.learningPreferences,evidence,curatedAssets:[]};
    if(Buffer.byteLength(JSON.stringify(context))>64*1024)throw new Error('Story source context is too large; narrow the selected material.');
    const task:SafetyTask={operation:'lesson',originalRequest:lesson.topic,subjectId:lesson.id,context};
    const permit=this.options.safety?await admitSafetyTask(this.options.safety,task,signal):undefined;current();
    const items:unknown[]=[{role:'user',content:JSON.stringify(context)}];
    const tools=[{type:'namespace',name:'story',description:'Plan a narrated semantic visual journey.',tools:[{type:'function',name:'plan_story',description:'Plan connected explanatory views for this learner.',strict:true,parameters:getStoryPlanningParameters()}]}];
    for(let attempt=0;attempt<=2;attempt++){
      const response=await completeTeaching(this.options.provider,{model,instructions:buildStoryPlanningInstructions(),input:items,tools,scope,safetyPermit:permit,safetyTask:task},signal);current();
      await this.options.safety?.inspect(response,'model-output',signal,task);current();
      let diagnostic='Return exactly one story.plan_story call.';
      try{
        const call=response.calls[0];if(response.calls.length!==1||call.namespace!=='story'||call.name!=='plan_story')throw new Error(diagnostic);
        const value=parseToolInput(visualStoryPlanSchema,{...JSON.parse(call.arguments),id:randomUUID(),version:1,revision:1,planId:plan.id,planVersion:plan.version,conceptId:concept.id});
        if(value.shots.some(shot=>shot.representation==='curated3d'))throw new Error('No approved realistic assets are installed. Choose diagram or procedural3d.');
        for(const claim of value.claims){assertSuppliedSourceRefs(claim.sourceRefs,evidence.map(item=>item.ref));if(plan.sourceDocumentIds.length&&!claim.sourceRefs.length)throw new Error('Ground each scientific claim in the supplied sources.');}
        this.options.safety?.derive(value,[response],'model-output');current();this.options.stories.save(lesson.id,value);return value;
      }catch(error){diagnostic=error instanceof Error?error.message:diagnostic;}
      if(attempt===2)throw new Error(`A connected visual story could not be prepared. ${diagnostic}`);
      items.push(...response.output,...response.calls.map(call=>({type:'function_call_output',call_id:call.call_id,output:JSON.stringify({ok:false,diagnostic})})),{role:'developer',content:diagnostic.slice(0,2000)});
    }
    throw new Error('Visual story preparation failed.');
  }
  shotTool(){return {type:'function',name:'present_story_shot',description:'Present a generated narrated shot with semantic object bindings and narration-anchored focus.',strict:true,parameters:getStoryShotParameters()};}
  nextShot(plan:VisualStoryPlan,beats:TeachingBeat[]){
    const last=[...beats].reverse().find(beat=>beat.story?.storyId===plan.id&&beat.story.storyRevision===plan.revision)?.story;
    if(!last)return plan.shots[0];
    const previous=plan.shots.find(shot=>shot.id===last.shotId);
    return plan.shots.find(shot=>shot.id===previous?.nextShotIds[0]);
  }
  compile(plan:VisualStoryPlan,value:unknown,baseline:TeachingBeat['canvas']['entities'],previousBeats?:TeachingBeat[]):CompiledStoryShot{
    if(!value||typeof value!=='object')throw new Error('Return a complete story shot.');
    const raw=value as Record<string,unknown>,shot=plan.shots.find(item=>item.id===raw.shotId);
    if(!shot)throw new Error('Choose a shot from the actual story plan.');
    if(previousBeats){
      const expected=this.nextShot(plan,previousBeats);
      if(!expected)throw new Error('This story is complete. Use a clarification or understanding check instead of repeating its last shot.');
      if(shot.id!==expected.id)throw new Error(`Present the next expected story shot: ${expected.id}.`);
    }
    const sourceRefs=plan.claims.filter(claim=>shot.claimIds.includes(claim.id)).flatMap(claim=>claim.sourceRefs);
    const draft=parseToolInput(storyShotDraftSchema,{...raw,storyId:plan.id,storyRevision:plan.revision,beat:{...(raw.beat as object),sourceRefs,conceptId:plan.conceptId}});
    if(draft.beat.next==='finish'&&shot.nextShotIds.length)throw new Error('Do not finish while planned story shots remain. Use next=continue or a purposeful next=ask check.');
    return compileStoryShot(plan,{...draft,beat:{...draft.beat,id:randomUUID()}},{viewport:{width:960,height:540},baseline});
  }
  guidance(plan:VisualStoryPlan,lesson:LessonSession):string{
    const next=this.nextShot(plan,lesson.beats);
    if(!next)return 'VISUAL STORY COMPLETE. The planned journey has reached its final shot. Do not repeat it automatically. Respond to a learner follow-up or provide a purposeful understanding check with teaching.present_beat.';
    const relevantIds=new Set(next.claimIds),claims=plan.claims.filter(claim=>relevantIds.has(claim.id));
    return `VISUAL STORY: ${JSON.stringify({id:plan.id,revision:plan.revision,objects:plan.objects,shot:next,claims})}\nUse teaching.present_story_shot for the specified next connected view. Return one story shot per tool round; do not repeat that shot or skip ahead. Set next=continue while nextShotIds remain; finish is only for a terminal shot. Its beat contains newly generated substantive personalized narration, chunks and synchronized visuals. Bind semantic object IDs to exact entities/nodes and provide focus at the appropriate chunk. A parent and child may share geometry only along the plan's part-of chain; unrelated objects and siblings cannot share members. For plant, leaf, cell and chloroplast semantic representations, the app can supply editable schematic geometry: leave bindings empty to request it and retain your own narration and explanatory labels. In automatic-builder mode, use the 960 by 540 logical board: keep concise labels above y=150 or below y=420, keep their complete boxes inside x=24..936 and y=24..516, and leave a clear central horizontal band for anatomy. The app places geometry behind your labels and frames the whole explanation. Do not aim authored connectors at guessed builder coordinates; author a full layout with exact bindings when connector attachment matters. The scale label already appears in the story breadcrumb, so do not duplicate it below the board. For procedural3d, provide a real spatialScene and focused spatial binding or use one of those supported semantic builders; generic objects require authored spatial nodes. Do not label a flat-only shot procedural3d. The app supplies an initial narration-anchored focus if omitted. Explain why a scale changes; an overview inset followed by a larger schematic is an explanatory enlargement, not continuous travel at physical scale. You may return teaching.present_beat for a short clarification or an explicit unsupported-view fallback. Keep the existing two-beat queue and narration rules. After a diagnostic intervention, change the representation purposefully and ask a fresh application question.`;
  }
}
