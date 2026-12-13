/** Adapted from Tessa site/src/system.ts and universe.ts, revision
 * 0c5e79ae2145922e3d62223528edfc301feb3488. See docs/universe-upstream-inventory.md.
 * The axis transform and Kepler geometry are retained; display phase is explicitly
 * illustrative, never an extrapolation of current astronomical ephemerides. */
export type Vector3Tuple=[number,number,number];
const TAU=Math.PI*2,DEG=Math.PI/180;
export type OrbitParameters={semiMajorAxisAu?:number|null;eccentricity?:number|null;inclinationDeg?:number|null;periodDays?:number|null;stellarMassSolar?:number|null;argumentPeriastronDeg?:number;ascendingNodeDeg?:number};
export type PreparedOrbit={semiMajorAxisAu:number;eccentricity:number;inclination:number;periodDays:number|null;phase:number;argumentPeriastron:number;ascendingNode:number;assumptions:string[]};

export function keplerEccentricAnomaly(meanAnomaly:number,eccentricity:number):number{
  const e=Math.max(0,Math.min(1-1e-12,eccentricity)),turns=Math.floor((meanAnomaly+Math.PI)/TAU),m=meanAnomaly-turns*TAU;
  let E=e<.8?m:(m<0?-Math.PI:Math.PI);
  for(let k=0;k<40;k++){
    const correction=(E-e*Math.sin(E)-m)/(1-e*Math.cos(E));E-=correction;
    if(Math.abs(correction)<1e-12)break;
  }
  return E+turns*TAU;
}

export function prepareOrbit(input:OrbitParameters,index:number):PreparedOrbit|null{
  const assumptions=['Orbital phase is illustrative; no timing epoch is supplied.','Longitude of ascending node is illustrative.'];
  const period=input.periodDays!=null&&input.periodDays>0?input.periodDays:null;
  let a=input.semiMajorAxisAu;
  if(a==null&&period!=null&&input.stellarMassSolar!=null&&input.stellarMassSolar>0){
    a=Math.cbrt(input.stellarMassSolar*(period/365.25)**2);assumptions.push('Orbital size derived from period and stellar mass using Kepler’s third law.');
  }
  if(a==null||!Number.isFinite(a)||a<=0)return null;
  if(input.eccentricity==null)assumptions.push('Unknown eccentricity is shown as a circle.');
  if(input.inclinationDeg==null)assumptions.push('Unknown inclination is shown at an illustrative 60° tilt.');
  if(period==null)assumptions.push('Unknown orbital period: the planet is held stationary.');
  return {semiMajorAxisAu:a,eccentricity:Math.max(0,Math.min(1-1e-12,input.eccentricity??0)),inclination:(input.inclinationDeg??60)*DEG,periodDays:period,phase:index*2.399963229728653,argumentPeriastron:(input.argumentPeriastronDeg??0)*DEG,ascendingNode:(input.ascendingNodeDeg??0)*DEG,assumptions};
}

export function orbitPosition(orbit:PreparedOrbit,elapsedDays:number):Vector3Tuple{
  const mean=orbit.phase+(orbit.periodDays==null?0:TAU*((elapsedDays%orbit.periodDays)/orbit.periodDays));
  const E=keplerEccentricAnomaly(mean,orbit.eccentricity);
  const x=orbit.semiMajorAxisAu*(Math.cos(E)-orbit.eccentricity),z=orbit.semiMajorAxisAu*Math.sqrt(1-orbit.eccentricity**2)*Math.sin(E);
  const w=orbit.argumentPeriastron,node=orbit.ascendingNode,xx=x*Math.cos(w)-z*Math.sin(w),zz=x*Math.sin(w)+z*Math.cos(w),y=zz*Math.cos(orbit.inclination);
  return [xx*Math.cos(node)-y*Math.sin(node),xx*Math.sin(node)+y*Math.cos(node),zz*Math.sin(orbit.inclination)];
}

/** ICRS → galactic, scene x to galactic centre; y to north pole; z = −galactic y. */
export function catalogPosition(raDeg:number,decDeg:number,distancePc:number):Vector3Tuple{
  const a=raDeg*DEG,b=decDeg*DEG,e0=Math.cos(b)*Math.cos(a),e1=Math.cos(b)*Math.sin(a),e2=Math.sin(b);
  return [distancePc*(-.0548755604*e0-.8734370902*e1-.4838350155*e2),distancePc*(-.867666149*e0-.1980763734*e1+.4559837762*e2),-distancePc*(.4941094279*e0-.44482963*e1+.7469822445*e2)];
}

export function pulsarDirection(phase:number,tilt:number):Vector3Tuple{
  return [Math.sin(tilt)*Math.cos(phase),Math.cos(tilt),Math.sin(tilt)*Math.sin(phase)];
}
/** Smooth schematic intensity from either pole. No strobing or measured flux claim. */
export function pulseStrength(magnetic:Vector3Tuple,lineOfSight:Vector3Tuple,beamHalfAngle=.23):number{
  const norm=Math.hypot(...lineOfSight)*Math.hypot(...magnetic);
  if(!norm)return 0;
  const dot=Math.min(1,Math.abs(magnetic.reduce((sum,value,i)=>sum+value*lineOfSight[i],0)/norm));
  return Math.exp(-((Math.acos(dot)/Math.max(.01,beamHalfAngle))**2));
}
export function visualRotationHz(timeScale:number):number{return Math.max(0,Math.min(.4,.12*timeScale));}
