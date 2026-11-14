import {describe,expect,it} from 'vitest';
import type {PlaybackCheckpoint,TeachingBeat,SceneEntity} from '@living-canvas/protocol';
import {SessionRepository} from '../../apps/desktop/src/main/storage/session-repository';
import {buildStudiedContent} from '../../apps/desktop/src/main/notes/studied-content';

const fallback=():SceneEntity[]=>[{id:'mass-fallback',kind:'circle',x:0,y:0,radius:20,label:'Mass'}];
const beat=():TeachingBeat=>({
  id:'spatial-beat',narration:'First. Second.',chunks:[{id:'one',text:'First. '},{id:'two',text:'Second.'}],next:'continue',canvas:{mode:'replace',entities:fallback()},
  spatialScene:{nodes:[
    {id:'mass',kind:'sphere',position:[0,0,0],material:'green',label:'Shown mass'},
    {id:'future',kind:'sphere',position:[2,0,0],material:'blue',label:'Future reveal'},
    {id:'faded',kind:'sphere',position:[-2,0,0],material:'orange',label:'Fading mass'},
  ],camera:{position:[0,0,8],target:[0,0,0]},fallbackDescription:'A three-dimensional mass model.'},
  cues:[
    {id:'move',chunkId:'one',at:'start',action:{type:'tween',targetId:'mass',property:'x',from:0,to:4,durationMs:1000}},
    {id:'fade',chunkId:'one',at:'start',action:{type:'tween',targetId:'faded',property:'opacity',from:1,to:0,durationMs:1000}},
    {id:'zoom',chunkId:'one',at:'start',action:{type:'camera3d',from:{position:[0,0,8],target:[0,0,0]},to:{position:[1,2,5],target:[1,0,0]},durationMs:1000}},
    {id:'reveal',chunkId:'two',at:'start',action:{type:'visibility',targetId:'future',visible:true}},
  ],
});
const checkpoint=():PlaybackCheckpoint=>({cursor:{beatId:'spatial-beat',chunkId:'one',offsetSeconds:2,passId:'pass'},completedChunkIds:[],appliedCueIds:['move','fade','zoom'],baselineScene:fallback(),visibleScene:[],visualTiming:{version:1,elapsedMs:2000,chunkDurationsSeconds:{one:5,two:5},phase:'narration'}});

describe('presented spatial models in saved notes',()=>{
  it('saves the shown camera and moved geometry, excluding future reveals and invisible nodes',()=>{
    const store=new SessionRepository(':memory:');
    try{
      const lesson=store.create('Masses'),accepted=beat();store.commitBeat(lesson.id,accepted);store.savePlayback(lesson.id,checkpoint());
      store.presentProgress(lesson.id,accepted,{epoch:1,scene:[],narration:'First. ',complete:false});
      const saved=store.load(lesson.id),model=buildStudiedContent(saved).visuals[0].spatialScene!;
      expect(model.nodes.map(node=>node.id)).toEqual(['mass']);expect(model.nodes[0].position).toEqual([4,0,0]);
      expect(model.camera).toEqual({position:[1,2,5],target:[1,0,0]});
      expect(saved.messages[0].text).toBe('First. ');
      expect(store.loadAcceptedBeat(lesson.id,accepted.id)?.spatialScene).toEqual(accepted.spatialScene);
      expect(accepted.spatialScene?.nodes[0].position).toEqual([0,0,0]);
    }finally{store.close();}
  });
  it('uses the stored playback cursor when older checkpoints have no visual timing',()=>{
    const store=new SessionRepository(':memory:');
    try{
      const lesson=store.create('Masses'),accepted=beat(),position=checkpoint();delete position.visualTiming;
      position.cursor={...position.cursor,chunkId:'two',offsetSeconds:2};position.completedChunkIds=['one'];position.appliedCueIds.push('reveal');
      store.commitBeat(lesson.id,accepted);store.savePlayback(lesson.id,position);
      store.presentProgress(lesson.id,accepted,{epoch:1,scene:[],narration:accepted.narration,complete:false});
      const model=buildStudiedContent(store.load(lesson.id)).visuals[0].spatialScene!;
      expect(model.nodes.map(node=>node.id)).toEqual(['mass','future']);expect(model.nodes[0].position).toEqual([4,0,0]);
      expect(model.camera.position).toEqual([1,2,5]);
    }finally{store.close();}
  });
  it.each([false,true])('keeps future nodes hidden when a matching checkpoint is unavailable (unrelated=%s)',unrelated=>{
    const store=new SessionRepository(':memory:');
    try{
      const lesson=store.create('Masses'),accepted=beat();store.commitBeat(lesson.id,accepted);
      if(unrelated){const other={...beat(),id:'other-beat'};store.commitBeat(lesson.id,other);const position=checkpoint();position.cursor.beatId=other.id;store.savePlayback(lesson.id,position);}
      store.presentProgress(lesson.id,accepted,{epoch:1,scene:[],narration:'First. ',complete:false});
      const model=buildStudiedContent(store.load(lesson.id)).visuals[0].spatialScene!;
      expect(model.nodes.map(node=>node.id)).toEqual(['mass','faded']);expect(model.nodes[0].position).toEqual([0,0,0]);
      expect(model.camera.position).toEqual([0,0,8]);
    }finally{store.close();}
  });
});
