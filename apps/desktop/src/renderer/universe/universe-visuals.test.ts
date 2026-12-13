import {describe,expect,it,vi} from 'vitest';
import * as THREE from 'three';
import type {UniverseCatalogObject,UniverseObject} from '@living-canvas/protocol';
import {createInitialUniverseView,createUniverseVisual,visibleMapObjects} from './universe-visuals';

export const pulsar={id:'crab-pulsar',name:'Crab Pulsar',snapshotId:'crab-v1',kind:'pulsar',aliases:[],relatedObjectIds:[],measurements:[],claims:[],sources:[],media:[],assumptions:[],visual:{preset:'pulsar',rotationPeriodSeconds:.033,magneticAxisDegrees:35,beamHalfAngleDegrees:15,planets:[],positionParsec:[10,2,4]}} as UniverseObject;
describe('bounded source-backed visual scenes',()=>{
  it('keeps a selected object beyond the first page visible within the map budget',()=>{
    const catalog=Array.from({length:125},(_,i)=>({id:`object-${i}`,name:`Object ${i}`,kind:'system',positionParsec:[i,0,0]})) as UniverseCatalogObject[];
    const visible=visibleMapObjects(catalog,'object-124');
    expect(visible).toHaveLength(100);expect(visible.at(-1)?.id).toBe('object-124');
    expect(catalog).toHaveLength(125);expect(catalog[99].id).toBe('object-99');
  });
  it('starts reduced-motion exploration paused without changing source rotation',()=>{
    const view=createInitialUniverseView(pulsar,true);
    expect(view.paused).toBe(true);expect(view.mode).toBe('pulsar');expect(view.timeScale).toBe(1);
    expect(pulsar.visual.rotationPeriodSeconds).toBe(.033);
  });
  it('keeps decorative backdrop distinct from pickable catalog objects and omits unknown positions',()=>{
    const catalog=[{id:'known',name:'Known',kind:'system',positionParsec:[10,0,0]},{id:'unknown',name:'Unknown',kind:'system',positionParsec:null}] as UniverseCatalogObject[];
    const scene=createUniverseVisual('map',pulsar,catalog,['labels']);
    expect(scene.pickables.map(item=>item.userData.objectId)).toEqual(['known']);
    expect(scene.notes.join(' ')).toMatch(/illustration/i);
    expect(scene.notes.join(' ')).toMatch(/unknown/i);
    scene.dispose();
  });
  it('rotates two opposed constant-brightness beams and disposes geometry/materials once',()=>{
    const scene=createUniverseVisual('pulsar',pulsar,[],['axes','beams','observer','nebula']);
    const north=scene.group.getObjectByName('north-emission-beam') as THREE.Mesh;
    const south=scene.group.getObjectByName('south-emission-beam') as THREE.Mesh;
    expect(north).toBeTruthy();expect(south).toBeTruthy();
    scene.update(0,1,new THREE.Vector3(7,4,9));const before=north.getWorldPosition(new THREE.Vector3());
    scene.update(2000,1,new THREE.Vector3(7,4,9));
    expect(north.getWorldPosition(new THREE.Vector3()).distanceTo(before)).toBeGreaterThan(.1);
    expect(north.getWorldPosition(new THREE.Vector3()).add(south.getWorldPosition(new THREE.Vector3())).length()).toBeCloseTo(0);
    const geometry=vi.spyOn(north.geometry,'dispose'),material=vi.spyOn(north.material as THREE.Material,'dispose');
    scene.dispose();scene.dispose();expect(geometry).toHaveBeenCalledTimes(1);expect(material).toHaveBeenCalledTimes(1);
  });
});
