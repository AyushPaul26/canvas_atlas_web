import { expect, it } from 'vitest';
import { fitStoryFocus, fitStoryFocus3D, logicalStoryCamera, storyEntityBounds } from '../../packages/scene/src/story/focus';
it('fits only selected geometry around a forty pixel minimum extent',()=>{
  expect(fitStoryFocus([{id:'leaf',kind:'circle',x:100,y:80,radius:0}],{width:960,height:540},.12)).toEqual({x:-546,y:-550.8,zoom:10.26});
  expect(()=>fitStoryFocus([],{width:960,height:540},.12)).toThrow();
});
it('letterboxes logical cameras for wide and narrow viewports without changing world points',()=>{
  const camera={x:80,y:40,zoom:2};
  expect(logicalStoryCamera(camera,{width:1920,height:540})).toEqual({x:560,y:40,zoom:2});
  expect(logicalStoryCamera(camera,{width:480,height:540})).toEqual({x:40,y:155,zoom:1});
});
it('fits the bounds of trusted spatial nodes',()=>{
  const fit=fitStoryFocus3D([{id:'leaf',kind:'box',position:[3,4,5],scale:[2,4,2],material:'green'}],{width:960,height:540},.12);
  expect(fit.target).toEqual([3,4,5]); expect(fit.position[2]).toBeGreaterThan(7);
});
it('fits wrapped text even when the author supplied a shorter ignored height',()=>{
  const camera=fitStoryFocus([{id:'text',kind:'text',x:100,y:100,width:120,height:5,fontSize:24,text:'A long explanation that wraps onto multiple lines.'}],{width:960,height:540},.12);
  // At least four lines are visible with Konva's 1.35 line height.
  expect(camera.zoom).toBeLessThanOrEqual(410.4/(4*24*1.35));
});
it('preserves authored equation bounds because KaTeX does not wrap like canvas text',()=>{
  expect(storyEntityBounds({id:'equation',kind:'equation',x:100,y:80,width:120,height:48,fontSize:24,text:'E = mc^2 + \\frac{1}{2}mv^2 + \\int_0^t P(s)\\,ds'})).toEqual([100,80,220,128]);
});
