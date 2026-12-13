import {LEARNER_SAFETY_MESSAGE,safetyOutcomeFromError,type UniverseGuideResult} from '@living-canvas/protocol';
import {LearnerSafetyError} from '../../../../../packages/teacher/src/learner-safety';
import {publicPreparationFailure} from '../ai/preparation-errors';
type Code=Extract<UniverseGuideResult,{ok:false}>['code'];
export class UniverseGuideError extends Error {constructor(readonly code:Code,message:string){super(message);this.name='UniverseGuideError';}}
export function toUniverseGuideFailure(error:unknown):Extract<UniverseGuideResult,{ok:false}>{
 const safety=safetyOutcomeFromError(error);
 let code:Code;
 if(error instanceof UniverseGuideError)code=error.code;
 else if(error instanceof LearnerSafetyError||safety)code='safety';
 else {const failure=publicPreparationFailure(error);code=({authentication:'configuration',model_unavailable:'configuration',rate_limited:'rate_limit',quota_exhausted:'quota',provider_unavailable:'transport',cancelled:'cancelled'} as Partial<Record<typeof failure.code,Code>>)[failure.code]??'internal';if(error instanceof Error&&error.name==='TimeoutError')code='timeout';}
 const entries:Record<Code,{message:string;recovery:'settings'|'retry'|'reload'|'none'}>={
  configuration:{message:'Choose a teaching connection and available model in Settings.',recovery:'settings'},format:{message:'The guide returned an invalid answer. Please try again.',recovery:'retry'},provenance:{message:'The guide could not verify its answer against this source snapshot. Please try again.',recovery:'retry'},transport:{message:'The guide connection is unavailable. Please try again.',recovery:'retry'},timeout:{message:'The guide request timed out. Please try again.',recovery:'retry'},rate_limit:{message:'The guide is temporarily rate limited. Please try again later.',recovery:'retry'},internal:{message:'The guide could not answer. Please try again.',recovery:'retry'},snapshot:{message:'This source snapshot is unavailable. Reload it to try again.',recovery:'reload'},quota:{message:'The guide service quota has been exhausted.',recovery:'none'},cancelled:{message:'The guide request was canceled.',recovery:'none'},provider_changed:{message:'The teaching connection changed.',recovery:'none'},safety:{message:safety?.message??LEARNER_SAFETY_MESSAGE,recovery:'none'}
 };return {ok:false,code,...entries[code]};
}

