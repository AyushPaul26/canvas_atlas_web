import {describe,expect,it} from 'vitest';
import {catalogPosition,keplerEccentricAnomaly,orbitPosition,prepareOrbit,pulsarDirection,pulseStrength,visualRotationHz} from './universe-orbits';

describe('Tessa-adapted orbit geometry',()=>{
  it('solves Kepler’s equation for high eccentricity, including negative and multiple revolutions',()=>{
    for(const e of [0,.3,.95,.9999])for(const m of [-15,-.01,0,.1,Math.PI,25]){
      const E=keplerEccentricAnomaly(m,e);
      expect(E-e*Math.sin(E)).toBeCloseTo(m,9);
    }
  });
  it('keeps periapsis/apoapsis at the measured radii and repeats after one period',()=>{
    const orbit=prepareOrbit({semiMajorAxisAu:2,eccentricity:.4,inclinationDeg:0,periodDays:12},0)!;
    const start=orbitPosition(orbit,0),half=orbitPosition(orbit,6),full=orbitPosition(orbit,12);
    expect(Math.hypot(...start)).toBeCloseTo(1.2,8);
    expect(Math.hypot(...half)).toBeCloseTo(2.8,8);
    expect(full).toEqual(expect.arrayContaining(start.map(value=>expect.closeTo(value,8))));
    expect(orbit.assumptions).toContain('Orbital phase is illustrative; no timing epoch is supplied.');
  });
  it('derives missing orbital size only with both period and stellar mass and labels assumptions',()=>{
    expect(prepareOrbit({periodDays:365.25,stellarMassSolar:1},0)?.semiMajorAxisAu).toBeCloseTo(1);
    expect(prepareOrbit({periodDays:365.25},0)).toBeNull();
    expect(prepareOrbit({semiMajorAxisAu:1},0)?.assumptions.length).toBeGreaterThan(0);
    expect(prepareOrbit({semiMajorAxisAu:-1},0)).toBeNull();
    expect(prepareOrbit({semiMajorAxisAu:1,eccentricity:.98},0)?.eccentricity).toBe(.98);
  });
  it('maps measured sky coordinates to a right-handed galactic scene without changing distance',()=>{
    expect(Math.hypot(...catalogPosition(83.633,22.0145,2000))).toBeCloseTo(2000,5);
    expect(catalogPosition(0,0,1)).toEqual([-.0548755604,-.867666149,-.4941094279]);
  });
});

describe('illustrative pulsar geometry',()=>{
  it('rotates the tilted magnetic axis around the fixed spin axis',()=>{
    expect(pulsarDirection(0,Math.PI/2)[0]).toBeCloseTo(1);
    expect(pulsarDirection(Math.PI/2,Math.PI/2)[2]).toBeCloseTo(1);
    pulsarDirection(3,0).forEach((value,i)=>expect(value).toBeCloseTo([0,1,0][i]));
    expect(Math.hypot(...pulsarDirection(1,.7))).toBeCloseTo(1);
  });
  it('models both opposed beams with a smooth line-of-sight envelope',()=>{
    expect(pulseStrength([1,0,0],[1,0,0])).toBeCloseTo(1);
    expect(pulseStrength([-1,0,0],[1,0,0])).toBeCloseTo(1);
    expect(pulseStrength([0,1,0],[1,0,0])).toBeLessThan(.01);
    expect(pulseStrength([1,0,0],[1,.5,0],.5)).toBeGreaterThan(pulseStrength([1,0,0],[1,.5,0],.1));
  });
  it('caps display rotation below one rotation per second regardless of physical period or requested scaling',()=>{
    expect(visualRotationHz(1)).toBe(.12);
    expect(visualRotationHz(100)).toBe(.4);
    expect(visualRotationHz(0)).toBe(0);
  });
});
