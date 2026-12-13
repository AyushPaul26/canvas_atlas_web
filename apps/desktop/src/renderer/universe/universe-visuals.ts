import * as THREE from 'three';
import type {UniverseCatalogObject,UniverseObject,UniverseView} from '@living-canvas/protocol';
import {orbitPosition,prepareOrbit,pulsarDirection,pulseStrength,visualRotationHz,type Vector3Tuple} from './universe-orbits';

/** Native lifecycle adaptation of Tessa's catalog/system visual language.
 * Upstream: Know your universe/site/src/{universe,system}.ts at 0c5e79ae2145922e3d62223528edfc301feb3488.
 * Pulsar geometry is new explanatory artwork. No renderer network or lesson clock. */
export type UniverseMark={id:string;label:string;at:THREE.Vector3;color:string};
export type UniverseVisual={group:THREE.Group;marks:UniverseMark[];pickables:THREE.Object3D[];notes:string[];caption:string;extent:number;update:(elapsedMs:number,timeScale:number,camera:THREE.Vector3)=>{phase:number;strength:number};dispose:()=>void};
export const UNIVERSE_CAMERA={position:[7,11,9] as Vector3Tuple,target:[0,0,0] as Vector3Tuple};
export function visibleMapObjects(catalog:UniverseCatalogObject[],selectedId?:string):UniverseCatalogObject[]{
  const located=catalog.filter(item=>item.positionParsec!==null),visible=located.slice(0,100),selected=located.find(item=>item.id===selectedId);
  if(selected&&!visible.some(item=>item.id===selected.id))visible[visible.length-1]=selected;
  return visible;
}
export function createInitialUniverseView(object:UniverseObject,reducedMotion=typeof window!=='undefined'&&Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)):UniverseView{
  return {objectId:object.id,snapshotId:object.snapshotId,mode:object.visual.preset==='pulsar'?'pulsar':'system',camera:{position:[...UNIVERSE_CAMERA.position],target:[0,0,0]},elapsedMs:0,timeScale:1,paused:reducedMotion,layers:['axes','beams','observer','orbits','labels','nebula']};
}

export function createUniverseVisual(mode:UniverseView['mode'],object:UniverseObject|null,catalog:UniverseCatalogObject[],layers:UniverseView['layers']):UniverseVisual{
  const group=new THREE.Group(),marks:UniverseMark[]=[],pickables:THREE.Object3D[]=[],notes:string[]=[];
  const resources=new Set<{dispose:()=>void}>(),has=(name:UniverseView['layers'][number])=>layers.includes(name);
  const keep=<T extends {dispose:()=>void}>(resource:T)=>{resources.add(resource);return resource;};
  const material=(color:string,opacity=1)=>keep(new THREE.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:opacity===1,blending:opacity<1?THREE.AdditiveBlending:THREE.NormalBlending,side:THREE.DoubleSide}));
  const sphere=(radius:number,color:string,opacity=1,parent:THREE.Object3D=group)=>{const mesh=new THREE.Mesh(keep(new THREE.SphereGeometry(radius,24,16)),material(color,opacity));parent.add(mesh);return mesh;};
  const line=(points:THREE.Vector3[],color:string,opacity=.4,dashed=false,parent:THREE.Object3D=group)=>{
    const mat=keep(dashed?new THREE.LineDashedMaterial({color,transparent:true,opacity,dashSize:.16,gapSize:.12}):new THREE.LineBasicMaterial({color,transparent:true,opacity}));
    const mesh=new THREE.Line(keep(new THREE.BufferGeometry().setFromPoints(points)),mat);if(dashed)mesh.computeLineDistances();parent.add(mesh);return mesh;
  };
  const mark=(id:string,label:string,at:THREE.Vector3,color='#cdd9ef')=>{marks.push({id,label,at,color});};
  let extent=7,caption:string,update:UniverseVisual['update']=()=>({phase:0,strength:0});

  // A fixed, deterministic artistic backdrop. These points never enter the catalog or picking registry.
  let seed=20260;
  const random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
  const starPositions=new Float32Array(1400*3),starColors=new Float32Array(1400*3);
  for(let i=0;i<1400;i++){
    const theta=random()*Math.PI*2,y=random()*2-1,r=50+random()*20,s=Math.sqrt(1-y*y);
    starPositions.set([r*s*Math.cos(theta),r*y,r*s*Math.sin(theta)],i*3);
    const bright=.16+random()*.4;starColors.set([bright*.8,bright*.88,bright],i*3);
  }
  const starGeometry=keep(new THREE.BufferGeometry());starGeometry.setAttribute('position',new THREE.BufferAttribute(starPositions,3));starGeometry.setAttribute('color',new THREE.BufferAttribute(starColors,3));
  const background=new THREE.Points(starGeometry,keep(new THREE.PointsMaterial({size:.075,vertexColors:true,transparent:true,opacity:.8,sizeAttenuation:true,depthWrite:false})));background.name='artistic-star-backdrop';group.add(background);

  if(mode==='map'){
    caption='Catalog positions · source coordinate frame';
    notes.push('Catalog points use source coordinates and distances; spacing is uniformly scaled around the Sun. Background stars are an artistic illustration.','Objects with unknown positions remain available in the searchable list.');
    const known=visibleMapObjects(catalog,object?.id),max=Math.max(1,...known.map(item=>Math.hypot(...item.positionParsec!))),scale=7.5/max;
    if(catalog.filter(item=>item.positionParsec!==null).length>known.length)notes.push('The map shows up to 100 located objects, including the selected object. All loaded objects remain searchable.');
    for(const item of known){
      const at=new THREE.Vector3().fromArray(item.positionParsec!).multiplyScalar(scale),selected=object?.id===item.id,color=item.kind==='pulsar'?'#92e7ee':item.investigationStatus==='candidate'?'#c8b0ee':'#f6dba0';
      const dot=sphere(selected?.095:.065,color);dot.position.copy(at);dot.userData.objectId=item.id;dot.name=`catalog-${item.id}`;pickables.push(dot);
      const glow=sphere(selected?.24:.14,color,.09);glow.position.copy(at);
      if(selected){const ring=new THREE.Mesh(keep(new THREE.TorusGeometry(.23,.012,8,64)),material('#bce9d9',.9));ring.position.copy(at);group.add(ring);}
      if(has('labels')&&(selected||known.length<=18))mark(item.id,item.name,at.clone().add(new THREE.Vector3(0,.18,0)),color);
    }
    const sun=sphere(.045,'#f7e4b9');sun.name='solar-position';mark('sun','Sun · map origin',new THREE.Vector3(0,-.25,0),'#8d9bae');
    if(has('orbits'))for(const radius of [2.5,5,7.5])line(Array.from({length:129},(_,i)=>new THREE.Vector3(radius*Math.cos(i/128*Math.PI*2),0,radius*Math.sin(i/128*Math.PI*2))),'#5d7292',.16,true);
    if(has('axes')){
      line([new THREE.Vector3(-8.5,0,0),new THREE.Vector3(8.5,0,0)],'#52647c',.25,true);
      line([new THREE.Vector3(0,-5,0),new THREE.Vector3(0,5,0)],'#52647c',.25,true);
      if(has('labels'))mark('coordinate-north','Source-coordinate north',new THREE.Vector3(0,5,0),'#6e829f');
    }
    notes.push(`Outer reference ring: ${(7.5/scale).toLocaleString(undefined,{maximumFractionDigits:0})} pc from the Sun.`);
  }else if(mode==='pulsar'&&object?.visual.preset==='pulsar'){
    caption='Scientific illustration · slowed pulsar rotation';
    notes.push('The star, nebula, magnetic tilt, beam opening and observer geometry are illustrative, not a telescope image or a constrained reconstruction.','The schematic pulse trace follows your viewing angle. Brightness stays steady; the model never flashes at the physical spin frequency.');
    const core=sphere(.62,'#e5f5ff');core.name='neutron-star';sphere(.67,'#8fc9ff',.12);sphere(.83,'#9ec8ff',.055);
    const rotation=new THREE.Group();group.add(rotation);
    const magnetic=new THREE.Group();rotation.add(magnetic);magnetic.rotation.z=-(object.visual.magneticAxisDegrees*Math.PI/180);
    const beamLength=4.4,beamRadius=Math.tan(object.visual.beamHalfAngleDegrees*Math.PI/180)*beamLength;
    if(has('beams'))for(const pole of [1,-1]){
      const beam=new THREE.Mesh(keep(new THREE.ConeGeometry(beamRadius,beamLength,40,1,true)),material('#8bd7ee',.075));
      beam.position.y=pole*(beamLength/2+.45);beam.rotation.z=pole===1?Math.PI:0;beam.name=pole===1?'north-emission-beam':'south-emission-beam';magnetic.add(beam);
      const inner=new THREE.Mesh(keep(new THREE.ConeGeometry(beamRadius*.34,beamLength*.93,32,1,true)),material('#bef4ff',.09));inner.position.y=pole*(beamLength*.465+.45);inner.rotation.z=beam.rotation.z;magnetic.add(inner);
    }
    if(has('axes')){
      line([new THREE.Vector3(0,-4.9,0),new THREE.Vector3(0,4.9,0)],'#b6a5ed',.7,true);
      line([new THREE.Vector3(0,-5,0),new THREE.Vector3(0,5,0)],'#a9edf1',.5,true,magnetic);
      const spinRing=new THREE.Mesh(keep(new THREE.TorusGeometry(1.02,.009,6,100)),material('#baa6ef',.7));spinRing.rotation.x=Math.PI/2;group.add(spinRing);
      if(has('labels')){mark('spin','Spin axis',new THREE.Vector3(0,4.7,0),'#c5b7f3');mark('magnetic','Magnetic axis',new THREE.Vector3(0,4,0),'#a9edf1');}
    }
    const observerLine=has('observer')?line([new THREE.Vector3(),new THREE.Vector3(0,0,5)],'#f0d6a4',.65,true):null;
    if(has('observer')&&has('labels'))mark('observer','Your line of sight',new THREE.Vector3(0,0,5),'#f0d6a4');
    if(has('nebula')){
      // Tessa's procedural-sketch principle, applied to an explicitly artistic pulsar wind structure.
      const haze=new THREE.Group();haze.rotation.set(.28,.18,-.48);group.add(haze);
      for(let k=0;k<14;k++){
        const radius=1.5+k*.115;
        line(Array.from({length:161},(_,i)=>{const t=i/160*Math.PI*2;return new THREE.Vector3(Math.cos(t)*radius,Math.sin(t*3+k)*.05,Math.sin(t)*radius*.75);}),k%3===0?'#ecb2c0':'#748fbe',.06+(k%3)*.02,false,haze);
      }
      for(const sign of [-1,1])line(Array.from({length:90},(_,i)=>{const y=i/89*4;return new THREE.Vector3(Math.sin(y*2.5)*.13,sign*y,Math.cos(y*2.5)*.13);}),'#87b6df',.2,false,haze);
    }
    update=(elapsed,timeScale,camera)=>{
      const phase=elapsed/1000*visualRotationHz(timeScale)*Math.PI*2;rotation.rotation.y=-phase;
      // The group's z tilt starts its north pole at positive x and rotates toward +z.
      const direction=pulsarDirection(phase,object.visual.magneticAxisDegrees*Math.PI/180),los=camera.clone().normalize();
      const magnetMark=marks.find(item=>item.id==='magnetic');magnetMark?.at.fromArray(direction).multiplyScalar(4.1);
      if(observerLine){observerLine.geometry.setFromPoints([new THREE.Vector3(),los.clone().multiplyScalar(5)]);observerLine.computeLineDistances();}
      marks.find(item=>item.id==='observer')?.at.copy(los).multiplyScalar(4.9);
      group.updateMatrixWorld(true);return {phase,strength:pulseStrength(direction,los.toArray(),object.visual.beamHalfAngleDegrees*Math.PI/180)};
    };
  }else{
    caption='Orbital system · AU distances, enlarged bodies';
    const planets=object?.visual.planets??[],orbits=planets.map((planet,index)=>({planet,orbit:prepareOrbit({semiMajorAxisAu:planet.semiMajorAxisAU,eccentricity:planet.eccentricity,inclinationDeg:planet.inclinationDegrees,periodDays:planet.periodDays,argumentPeriastronDeg:planet.argumentPeriastronDegrees,ascendingNodeDeg:planet.ascendingNodeDegrees},index)!}));
    const outer=Math.max(.1,...orbits.map(({orbit})=>orbit.semiMajorAxisAu*(1+orbit.eccentricity))),scale=5/outer,starColor='#ffdeb0';
    sphere(.21,starColor);sphere(.28,starColor,.08);sphere(.4,starColor,.04);
    if(has('labels'))mark('host',object?.name??'Select a catalog object',new THREE.Vector3(0,.4,0),starColor);
    const colors=['#91d8d2','#b1b6f0','#e8b98b','#9ec3ed','#e5aebd','#d6dfb5'];
    const bodies=orbits.map(({planet,orbit},index)=>{
      const color=colors[index%colors.length],mesh=sphere(.065+Math.min(.065,(planet.radiusEarth??1)*.008),color);
      if(has('orbits'))line(Array.from({length:193},(_,k)=>new THREE.Vector3().fromArray(orbitPosition({...orbit,phase:0},k/192*(orbit.periodDays??1))).multiplyScalar(scale)),color,.36,planet.basis!=='measured');
      if(has('labels'))mark(planet.id,planet.name,new THREE.Vector3(),color);
      return {mesh,orbit,id:planet.id};
    });
    notes.push('Orbital distance ratios and supplied eccentricities are retained. Stars and planets are enlarged for visibility.','Motion illustrates relative orbital periods, using one display second per day at 1×. Phases and unknown orientations are illustrative, not positions at the current date.');
    if(!bodies.length)notes.push('No source-backed orbital model is available for this object.');
    else notes.push(`Outer orbit extent: ${outer.toLocaleString(undefined,{maximumSignificantDigits:3})} AU. Dashed orbits include derived or illustrative parameters.`);
    notes.push(...new Set(planets.flatMap(planet=>planet.assumptions)));
    update=(elapsed,timeScale)=>{for(const {mesh,orbit,id} of bodies){mesh.position.fromArray(orbitPosition(orbit,elapsed/1000*timeScale)).multiplyScalar(scale);marks.find(mark=>mark.id===id)?.at.copy(mesh.position).add(new THREE.Vector3(0,.17,0));}return {phase:0,strength:0};};
    extent=6;
  }
  let disposed=false;
  return {group,marks,pickables,notes,caption,extent,update,dispose:()=>{if(disposed)return;disposed=true;for(const resource of resources)resource.dispose();resources.clear();group.clear();}};
}
