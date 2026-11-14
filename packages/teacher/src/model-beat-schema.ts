import {teachingBeatDraftSchema} from '../../protocol/src/core';
import {toolParameters} from './tool-schema';

/** App-owned provenance and compiled camera cues never belong to the model wire schema. */
export function modelBeatParameters():Record<string,any>{
  const schema=toolParameters(teachingBeatDraftSchema) as Record<string,any>;
  for(const name of ['story','check']){delete schema.properties[name];schema.required=schema.required.filter((key:string)=>key!==name);}
  const actions=schema.properties.cues.anyOf[0].items.properties.action.anyOf;
  schema.properties.cues.anyOf[0].items.properties.action.anyOf=actions.filter((item:any)=>item.properties?.type?.const!=='camera3d');
  const nodes=schema.properties.spatialScene.anyOf[0].properties.nodes;
  if(nodes.items.anyOf)nodes.items=nodes.items.anyOf.find((item:any)=>item.properties?.kind?.enum?.includes('sphere'));
  return schema;
}
