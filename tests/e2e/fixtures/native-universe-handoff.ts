import type {ElectronApplication} from '@playwright/test';
import {safetyClassifierResponse} from '../../fixtures/safety-classifier';

/** Installed in Electron main before credentials are connected; all network is synthetic. */
export async function installNativeUniverseHandoff(app:ElectronApplication){
 await app.evaluate(({session,net},classifierSource)=>{
  const classifier=new Function(`return (${classifierSource})`)() as (provider:string,verdict?:unknown,model?:string,request?:unknown)=>{body:string;contentType:string};
  const state={planning:0,story:0,teaching:0,guide:0,unexpected:0,unexpectedUrls:[] as string[],diagnostics:[] as string[]};(globalThis as any).__universeHandoff=state;
  const deny=(async(input:RequestInfo|URL)=>{state.unexpected++;state.unexpectedUrls.push(String(input));throw new Error('Unexpected network request in native Universe fixture.');}) as typeof fetch;
  const network=session.fromPartition('living-canvas-network',{cache:false});
  network.fetch=(async(input:RequestInfo|URL,init?:RequestInit)=>{
   const url=String(input),body=init?.body?JSON.parse(String(init.body)):undefined;
   if(url==='https://api.groq.com/openai/v1/models')return Response.json({data:[{id:'openai/gpt-oss-20b',active:true}]});
   if(url!=='https://api.groq.com/openai/v1/chat/completions')return deny(input,init);
   if(JSON.stringify(body).includes('CANVAS ATLAS SAFETY CLASSIFIER')){const reply=classifier('groq',undefined,body.model,body);return new Response(reply.body,{headers:{'Content-Type':reply.contentType}});}
   const tool=body.tools?.[0]?.function?.name;
   if(!tool){state.guide++;return new Response(`data: ${JSON.stringify({id:'guide',model:body.model,choices:[{index:0,delta:{content:JSON.stringify({answer:'Hi! What would you like to explore?',sourceIds:[],directives:[]})},finish_reason:'stop'}]})}\n\ndata: [DONE]\n\n`,{headers:{'Content-Type':'text/event-stream'}});}
   const texts:string[]=body.messages.map((item:any)=>item.content??'');let context:any={};
   for(const text of texts.reverse())try{const parsed=JSON.parse(text);if(parsed.sourceEvidence){context=parsed;break;}}catch{/* Skip non-context messages. */}
   for(const item of body.messages)if(item.role==='tool')try{const feedback=JSON.parse(item.content);if(feedback.diagnostics)state.diagnostics.push(feedback.diagnostics);}catch{/* Ignore non-JSON feedback. */}
   let value:any;
   if(tool.endsWith('propose_plan')){
    state.planning++;if(state.planning===1)return Response.json({error:{code:'service_unavailable',message:'Synthetic outage'}},{status:503});
    value={title:'Crab Pulsar roadmap',sourceDocumentIds:context.sourceDocumentIds,concepts:[{id:'pulsar',title:'The source snapshot',objectives:['Explore the supplied observation'],prerequisiteIds:[],sourceRefs:context.sourceEvidence.map((item:any)=>item.ref)}]};
   }else if(tool.endsWith('plan_story')){state.story++;value={};}
   else if(tool.endsWith('present_beat')){
    state.teaching++;const narration='The source snapshot describes the Crab Pulsar. Its evidence has limits, so we should distinguish observations from an illustration.';
    value={conceptId:'pulsar',title:'Reading the snapshot',narration,chunks:[{id:'intro',text:narration}],cues:[],canvas:{mode:'replace',entities:[{id:'pulsar',kind:'circle',x:300,y:260,radius:30,fill:'#7775E7',label:'Pulsar'}]},sourceRefs:context.sourceEvidence.map((item:any)=>item.ref),question:'What does the snapshot tell us?',next:'ask'};
   }else if(tool.endsWith('prepare_rubric'))return Response.json({error:{code:'service_unavailable',message:'Synthetic assessment outage'}},{status:503});
   else {state.unexpectedUrls.push("tool:"+tool);return deny(input,init);}
   const id=`fixture-${tool}-${state.planning+state.story+state.teaching}`;
   return new Response(`data: ${JSON.stringify({id,model:body.model,choices:[{index:0,delta:{tool_calls:[{index:0,id,type:'function',function:{name:tool,arguments:JSON.stringify(value)}}]},finish_reason:'tool_calls'}]})}\n\ndata: [DONE]\n\n`,{headers:{'Content-Type':'text/event-stream'}});
  }) as typeof network.fetch;
  net.fetch=deny;globalThis.fetch=deny;
 },safetyClassifierResponse.toString());
}





