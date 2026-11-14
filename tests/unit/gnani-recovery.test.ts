import {afterEach,expect,it,vi} from 'vitest';
import {GnaniClient} from '../../apps/desktop/src/main/voice/gnani-client';

const key='fixture-gnani-key-never-display';
const input={modelId:'timbre-v3.0' as const,voiceId:'Kalpana',language:'auto' as const,text:'Plants use light energy to make sugars.'};
// Independent SciPy float-WAV fixture: four mono samples at 48 kHz.
const audio=()=>new Response(Buffer.from('UklGRkIAAABXQVZFZm10IBIAAAADAAEAgLsAAADuAgAEACAAAABmYWN0BAAAAAQAAABkYXRhEAAAAAAAAL8AAIA+AAAAAAAAAD8=','base64'),{headers:{'content-type':'audio/wav'}});
afterEach(()=>vi.useRealTimers());

it.each([429,500,502,503,504])('recovers the same narration after a temporary HTTP %s response',async status=>{
  vi.useFakeTimers();
  const request=vi.fn(async()=>request.mock.calls.length===1?Response.json({message:key},{status}):audio());
  const result=new GnaniClient(request as typeof fetch).synthesize(key,input).then(value=>({value}),error=>({error}));
  await vi.advanceTimersByTimeAsync(2000);
  const outcome=await result;
  expect(outcome).toMatchObject({value:{sampleRate:48000}});
  expect('value' in outcome?[...outcome.value.samples]:[]).toEqual([-.5,.25,0,.5]);
  expect(request).toHaveBeenCalledTimes(2);
  const attempts=request.mock.calls as unknown as [string,RequestInit][];
  expect(attempts.map(([,init])=>JSON.parse(String(init.body)).text)).toEqual([input.text,input.text]);
});

it('stops retrying after three failures and reports safe HTTP context',async()=>{
  vi.useFakeTimers();
  const request=vi.fn(async()=>Response.json({message:key},{status:503}));
  const result=new GnaniClient(request as typeof fetch).synthesize(key,input).catch(error=>error as Error);
  await vi.advanceTimersByTimeAsync(5000);
  const error=await result;
  expect(error).toBeInstanceOf(Error);
  expect(String(error)).toMatch(/503/);
  expect(String(error)).not.toContain(key);
  expect(request).toHaveBeenCalledTimes(3);
});

it.each([400,401,402,403,404,422])('does not retry permanent HTTP %s rejections',async status=>{
  vi.useFakeTimers();
  const request=vi.fn(async()=>Response.json({message:key},{status}));
  const result=new GnaniClient(request as typeof fetch).synthesize(key,input).catch(error=>error as Error);
  await vi.advanceTimersByTimeAsync(5000);
  expect(await result).toBeInstanceOf(Error);
  expect(String(await result)).not.toContain(key);
  expect(request).toHaveBeenCalledOnce();
});

it('honors a provider Retry-After before recovering',async()=>{
  vi.useFakeTimers();
  const request=vi.fn(async()=>request.mock.calls.length===1?Response.json({},{status:429,headers:{'retry-after':'2'}}):audio());
  const result=new GnaniClient(request as typeof fetch).synthesize(key,input).then(value=>({value}),error=>({error}));
  await vi.advanceTimersByTimeAsync(1999);
  expect(request).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(1);
  expect(await result).toMatchObject({value:{sampleRate:48000}});
  expect(request).toHaveBeenCalledTimes(2);
});

it('cancels retry backoff without sending stale audio and releases the shared queue',async()=>{
  vi.useFakeTimers();
  const request=vi.fn(async()=>request.mock.calls.length===1?Response.json({},{status:503}):audio());
  const client=new GnaniClient(request as typeof fetch),controller=new AbortController();
  const canceled=client.synthesize(key,input,controller.signal).catch(error=>error as Error);
  await vi.advanceTimersByTimeAsync(100);
  controller.abort();
  expect(String(await canceled)).toMatch(/cancel/i);
  const next=client.synthesize(key,{...input,text:'Fresh narration.'});
  await vi.advanceTimersByTimeAsync(5000);
  expect((await next).sampleRate).toBe(48000);
  expect(request).toHaveBeenCalledTimes(2);
  const attempts=request.mock.calls as unknown as [string,RequestInit][];
  expect(JSON.parse(String(attempts[1][1].body)).text).toBe('Fresh narration.');
});

it('keeps the next narration queued until the current narration recovers',async()=>{
  vi.useFakeTimers();
  const request=vi.fn(async()=>request.mock.calls.length===1?Response.json({},{status:503}):audio());
  const client=new GnaniClient(request as typeof fetch);
  const current=client.synthesize(key,input),queued=client.synthesize(key,{...input,text:'Next narration.'});
  await vi.advanceTimersByTimeAsync(499);
  expect(request).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(1);
  expect((await current).samples.length).toBe(4);
  expect((await queued).samples.length).toBe(4);
  const attempts=request.mock.calls as unknown as [string,RequestInit][];
  expect(attempts.map(([,init])=>JSON.parse(String(init.body)).text)).toEqual([input.text,input.text,'Next narration.']);
});

it('honors an HTTP-date Retry-After before recovering',async()=>{
  vi.useFakeTimers();vi.setSystemTime(new Date('2026-11-14T08:00:00Z'));
  const request=vi.fn(async()=>request.mock.calls.length===1?Response.json({},{status:503,headers:{'retry-after':'Sat, 14 Nov 2026 08:00:02 GMT'}}):audio());
  const result=new GnaniClient(request as typeof fetch).synthesize(key,input);
  await vi.advanceTimersByTimeAsync(1999);
  expect(request).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(1);
  expect((await result).sampleRate).toBe(48000);
  expect(request).toHaveBeenCalledTimes(2);
});
