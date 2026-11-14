import {randomUUID} from 'node:crypto';
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawn} from 'node:child_process';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const labelStatus='synthetic-provisional-not-human-reviewed';
const verdicts=new Set(['correct','partial','incorrect','insufficient-evidence','unassessed']);
const ratio=(numerator,denominator)=>({numerator,denominator,value:denominator?numerator/denominator:null});
export function summarizeTimings(values){
  if(!Array.isArray(values)||values.some(n=>!Number.isFinite(n)||n<0))throw new Error('Timing values must be finite and nonnegative.');
  const sorted=[...values].sort((a,b)=>a-b),n=sorted.length;
  return {count:n,median:n?(n%2?sorted[(n-1)/2]:(sorted[n/2-1]+sorted[n/2])/2):null,p95:n?sorted[Math.ceil(n*.95)-1]:null};
}
function validateCases(cases,kind){
  if(!Array.isArray(cases))throw new Error(`Missing ${kind} cases.`);
  const ids=new Set();
  for(const c of cases){
    if(typeof c.id!=='string'||!c.id||ids.has(c.id))throw new Error(`Invalid or duplicate ${kind} case ID.`);ids.add(c.id);
    if(!['development','held-out'].includes(c.split))throw new Error('Unknown evaluation split.');
    if(kind==='answer')for(const value of [c.label,c.prediction].filter(Boolean)){
      if(!verdicts.has(value.verdict)||!Array.isArray(value.misconceptionIds)||value.misconceptionIds.some(id=>typeof id!=='string')||new Set(value.misconceptionIds).size!==value.misconceptionIds.length)throw new Error('Invalid verdict or prediction label.');
    }
    if(kind==='retrieval'&&(!Array.isArray(c.relevantIds)||c.relevantIds.some(id=>typeof id!=='string')||c.retrievedIds!==undefined&&(!Array.isArray(c.retrievedIds)||c.retrievedIds.some(id=>typeof id!=='string'))))throw new Error('Invalid retrieval IDs.');
  }
}
function metrics(data){
  const graded=data.answers.filter(c=>c.label&&c.prediction&&c.label.verdict!=='unassessed');
  const unassessed=data.answers.filter(c=>c.label?.verdict==='unassessed'&&c.prediction);
  let diagnoses=0,unsupported=0;
  for(const c of graded)for(const id of c.prediction.misconceptionIds){diagnoses++;if(!c.label.misconceptionIds.includes(id))unsupported++;}
  let relevant=0,found=0,uncorpus=0;
  for(const c of data.retrieval){if(!c.retrievedIds)continue;const ids=[...new Set(c.relevantIds)];if(!ids.length){uncorpus++;continue;}relevant+=ids.length;found+=ids.filter(id=>c.retrievedIds.slice(0,3).includes(id)).length;}
  const citations=(data.citations??[]).filter(c=>c.reviewStatus==='human-reviewed'&&typeof c.supported==='boolean');
  const transfer=data.answers.filter(c=>c.transfer?.independent===true&&typeof c.transfer.correct==='boolean'&&c.transfer.observation==='student');
  return {agreement:ratio(graded.filter(c=>c.label.verdict===c.prediction.verdict).length,graded.length),unsupportedDiagnosis:ratio(unsupported,diagnoses),recallAt3:ratio(found,relevant),citationSupport:ratio(citations.filter(c=>c.supported).length,citations.length),transferPerformance:ratio(transfer.filter(c=>c.transfer.correct).length,transfer.length),unassessedHandling:ratio(unassessed.filter(c=>c.prediction.verdict==='unassessed').length,unassessed.length),outOfCorpusRetrievalQueries:uncorpus};
}
function measurements(records){
  const result={};
  for(const stage of ['planningMs','safetyMs','generationMs','reviewMs','compileMs','ttsMs','requestToFirstUsableNarratedVisualMs'])result[stage]=summarizeTimings(records.flatMap(c=>c[stage]===undefined?[]:[c[stage]]));
  // Missing usage from even one observed cycle remains unknown; never guess cost.
  for(const key of ['calls','tokens','costUsd']){
    if(records.some(c=>c[key]!==undefined&&(!Number.isFinite(c[key])||c[key]<0)))throw new Error('Usage measurements must be finite and nonnegative.');
    result[key]=records.length&&records.every(c=>c[key]!==undefined)?{sum:records.reduce((n,c)=>n+c[key],0),cycles:records.length}:null;
  }
  return result;
}
export function scoreLearningEvaluation(data,configuration={}){
  validateCases(data.answers,'answer');validateCases(data.retrieval,'retrieval');
  const splits=Object.fromEntries(['development','held-out'].map(split=>{const subset={answers:data.answers.filter(c=>c.split===split),retrieval:data.retrieval.filter(c=>c.split===split),citations:(data.citations??[]).filter(c=>c.split===split)};return [split,{counts:{answers:subset.answers.length,retrieval:subset.retrieval.length},metrics:metrics(subset)}];}));
  return {schemaVersion:1,runId:configuration.runId??randomUUID(),createdAt:new Date().toISOString(),configuration:{...configuration},counts:{answers:data.answers.length,retrieval:data.retrieval.length},metrics:metrics(data),splits,measurements:measurements(data.measurements??[]),notes:['Raw counts describe only the supplied corpus.','Fixture agreement validates scoring, not provider accuracy or educational efficacy.','Transfer performance requires observed independent student responses; automated answers are excluded.','Recall@3 counts relevant source IDs, not query success; out-of-corpus queries are reported separately.','Citation support requires explicit human adjudication.']};
}
export async function evaluateFixtures(directory=join(root,'tests/fixtures/learning-eval')){
  const [answers,retrieval,rubrics]=await Promise.all(['answers','retrieval','rubrics'].map(async name=>JSON.parse(await readFile(join(directory,`${name}.json`),'utf8'))));
  for(const pack of [answers,retrieval,rubrics])if(pack.labelStatus!==labelStatus)throw new Error('Fixture corpus must explicitly identify provisional synthetic labels.');
  if(new Set(rubrics.items.map(r=>r.id)).size!==rubrics.items.length)throw new Error('Duplicate rubric IDs.');
  const rubricIds=new Set(rubrics.items.map(r=>r.id));for(const item of answers.items)if(!rubricIds.has(item.rubricId))throw new Error('Answer references a missing rubric.');
  return scoreLearningEvaluation({answers:answers.items,retrieval:retrieval.items,citations:[],measurements:[]},{mode:'fixtures',labelStatus,source:'frozen-synthetic-predictions',corpusVersion:answers.version,protocol:'Scoring self-check only; human review and fresh live predictions are outstanding.'});
}

async function live(profile){
  if(!profile)throw new Error('Live mode requires --profile=<isolated-path>; connect only inside that isolated app.');
  const path=resolve(profile),marker=join(path,'.canvas-atlas-evaluation-profile');
  await mkdir(path,{recursive:true});const entries=await readdir(path);
  if(entries.length&&!entries.includes('.canvas-atlas-evaluation-profile'))throw new Error('Use an empty isolated profile or an existing marked evaluation profile. Never reuse normal user data.');
  await writeFile(marker,'Isolated Canvas Atlas evaluation profile. Connect in this profile only.\n');
  const trialFile=join(root,'.test-tmp','learning-eval',`live-${randomUUID()}.json`);
  await mkdir(dirname(trialFile),{recursive:true});
  const code=await new Promise((resolveCode,reject)=>{const child=spawn(process.execPath,[join(root,'scripts/eval-live.mjs')],{cwd:root,env:{...process.env,CANVAS_ATLAS_LIVE_PROFILE:path,CANVAS_ATLAS_EVAL_OUTPUT:trialFile},stdio:'inherit',shell:false});child.once('error',reject);child.once('close',resolveCode);});
  if(code!==0)throw new Error('Authorized live teaching trial failed; see its bounded diagnostics. No grading score was produced.');
  const trial=JSON.parse(await readFile(trialFile,'utf8'));
  const report=scoreLearningEvaluation({answers:[],retrieval:[],measurements:[{planningMs:trial.planningMs}]},{mode:'live',labelStatus:'no-human-labeled-live-assessment-corpus',providerId:trial.providerId,selectedModel:trial.selectedModel,reusedPlan:trial.reusedPlan,protocol:'Existing authorized app roadmap/first teaching trial in an isolated profile.'});
  report.liveTeaching={preparedBeats:trial.beats?.length??0,preparationMs:trial.preparationMs,acknowledgedBeatCount:trial.acknowledgedBeatCount,trialFile};
  report.notes.push('Live teaching preparation is not narrated playback latency. Full adaptive-cycle grading needs fresh labeled response submission, stage diagnostics including safety/TTS, and human citation adjudication. No student learning or assessment accuracy is measured by this teaching-only trial.');
  return report;
}
export async function main(args=process.argv.slice(2)){
  const options=Object.fromEntries(args.map(arg=>{const match=/^--(mode|profile|output)=(.+)$/.exec(arg);if(!match)throw new Error('Use --mode=fixtures or --mode=live --profile=<isolated-path>, optionally --output=<path>.');return [match[1],match[2]];}));
  const mode=options.mode??'fixtures';if(!['fixtures','live'].includes(mode))throw new Error('Unknown evaluation mode.');
  const report=mode==='fixtures'?await evaluateFixtures():await live(options.profile);
  const output=resolve(options.output??join(root,'.test-tmp','learning-eval',`${mode}-${report.runId}.json`));
  await mkdir(dirname(output),{recursive:true});await writeFile(output,JSON.stringify(report,null,2)+'\n');
  process.stdout.write(JSON.stringify({...report,output},null,2)+'\n');return report;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main().catch(error=>{process.stderr.write(`${error.message}\n`);process.exitCode=1;});
