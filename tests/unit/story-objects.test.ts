import { expect,it } from 'vitest';
import { buildStoryObject } from '../../packages/scene/src/story/objects';
import { parseScene } from '../../packages/protocol/src/core';
import { spatialSceneSchema } from '../../packages/protocol/src/visuals';
it('builds deterministic editable bounded geometry and named anchors',()=>{
  for(const representation of ['plant','leaf','cell','chloroplast'] as const) for(const mode of ['diagram','procedural3d'] as const){
    const input={objectId:'selected',representation,mode}, output=buildStoryObject(input);
    expect(buildStoryObject(input)).toEqual(output); expect(parseScene(output.entities)).toEqual(output.entities);
    expect(spatialSceneSchema.safeParse({nodes:output.spatialNodes,camera:{position:[0,0,8],target:[0,0,0]},fallbackDescription:'Schematic'}).success).toBe(true);
    expect(Object.keys(output.anchors)).toContain(representation); expect(output.entities.length).toBeGreaterThan(0);
  }
  const parts=buildStoryObject({objectId:'c',representation:'chloroplast',mode:'diagram'});
  expect(parts.anchors.thylakoid).toBeDefined(); expect(parts.anchors.stroma).toBeDefined(); expect(parts.anchors['energy-transfer']).not.toEqual(parts.anchors['carbon-transfer']);
});
it('leaves generic geometry to normal generation and explicitly rejects unsupported modes',()=>{
  expect(buildStoryObject({objectId:'generic',representation:'generic',mode:'diagram'})).toEqual({entities:[],spatialNodes:[],anchors:{}});
  expect(()=>buildStoryObject({objectId:'x',representation:'leaf',mode:'curated3d' as 'diagram'})).toThrow(/fallback/i);
});
it('provides spatial part anchors backed by actual leaf cells and cell chloroplast geometry',()=>{
  const leaf=buildStoryObject({objectId:'leaf',representation:'leaf',mode:'procedural3d'});
  expect(leaf.anchors.cell3d).toEqual(['leaf:cell3d']);
  expect(leaf.spatialNodes.find(node=>node.id==='leaf:cell3d')).toMatchObject({kind:'sphere',material:'wireframe'});
  const cell=buildStoryObject({objectId:'cell',representation:'cell',mode:'procedural3d'});
  expect(cell.anchors.chloroplast3d).toEqual(['cell:chloroplast3d']);
});
