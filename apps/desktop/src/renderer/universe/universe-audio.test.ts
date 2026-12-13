import {describe,expect,it,vi} from 'vitest';
import {startSyntheticPulse} from './universe-audio';

describe('explicit synthetic pulse sound',()=>{
  it('starts only when called, schedules quiet pulses, and releases every resource on stop',async()=>{
    const oscillator={type:'sine',frequency:{value:0},connect:vi.fn(),start:vi.fn(),stop:vi.fn(),disconnect:vi.fn()};
    const gain={gain:{value:1,setValueAtTime:vi.fn(),linearRampToValueAtTime:vi.fn()},connect:vi.fn(),disconnect:vi.fn()};
    const context={currentTime:4,destination:{},state:'running',createOscillator:vi.fn(()=>oscillator),createGain:vi.fn(()=>gain),close:vi.fn(async()=>{}),resume:vi.fn(async()=>{})};
    const intervals:{callback:()=>void}[]=[];
    const stop=await startSyntheticPulse(()=>context as unknown as AudioContext,callback=>{intervals.push({callback});return setTimeout(()=>{},0);},vi.fn());
    expect(context.createOscillator).toHaveBeenCalledTimes(1);
    expect(gain.gain.setValueAtTime).toHaveBeenCalledWith(0,4);
    expect(gain.gain.linearRampToValueAtTime).toHaveBeenCalledWith(.065,4.012);
    expect(oscillator.start).toHaveBeenCalledTimes(1);
    await stop();await stop();
    expect(oscillator.stop).toHaveBeenCalledTimes(1);expect(context.close).toHaveBeenCalledTimes(1);expect(gain.disconnect).toHaveBeenCalledTimes(1);
  });
  it('closes a context if user audio permission fails',async()=>{
    const close=vi.fn(async()=>{});
    const context={state:'suspended',resume:vi.fn(async()=>{throw new Error('Audio unavailable');}),close};
    await expect(startSyntheticPulse(()=>context as unknown as AudioContext)).rejects.toThrow('Audio unavailable');
    expect(close).toHaveBeenCalledOnce();
  });
});

