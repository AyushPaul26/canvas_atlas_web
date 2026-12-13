import {describe,expect,it,vi} from 'vitest';
import {createUniverseCompletion} from '../../apps/desktop/src/main/universe-provider';
import type {ProviderRequest} from '../../apps/desktop/src/main/ai/provider-contract';
import type {SafetyTask} from '../../apps/desktop/src/main/safety/contracts';
import type {UniverseObject} from '@living-canvas/protocol';

const object={id:'crab',snapshotId:'crab-v1'} as UniverseObject;
function setup(){
  const scope={providerId:'gemini' as const,modelId:'chosen',credentialRevision:'one'};
  const provider={ensureReady:vi.fn(async()=>scope),scope:vi.fn(()=>scope),complete:vi.fn(async(_request:ProviderRequest,_signal:AbortSignal)=>({calls:[],output:[],text:JSON.stringify({answer:'A rotating beam crosses our line of sight.',sourceIds:['nasa-crab'],directives:[]})}))};
  const safety={admit:vi.fn(async(_task:SafetyTask,_signal?:AbortSignal)=>({token:'permit',policyVersion:'1',binding:'scope'})),assertCurrent:vi.fn(),derive:vi.fn()};
  return {provider,safety,complete:createUniverseCompletion({provider,safety} as any)};
}
const input={question:'Why does it pulse?',object,context:'Evidence only: rotating neutron star [nasa-crab].',instructions:'Answer only using the evidence.'};
describe('universe provider connection',()=>{
  it('uses the selected provider and binds the real question/evidence to safety admission',async()=>{
    const {complete,provider,safety}=setup();const answer=await complete(input,new AbortController().signal);
    expect(answer.sourceIds).toEqual(['nasa-crab']);
    expect(safety.admit.mock.calls[0][0]).toMatchObject({operation:'universe-guide',originalRequest:input.question,subjectId:'universe:crab'});
    expect(provider.complete.mock.calls[0][0]).toMatchObject({model:'chosen',scope:{credentialRevision:'one'},tools:[],safetyPermit:{token:'permit'}});
    expect(safety.derive).toHaveBeenCalledWith(answer.answer,[expect.any(Object)],'narration');
  });
  it('rejects executable tool output and malformed replies',async()=>{
    const {complete,provider}=setup();provider.complete.mockResolvedValueOnce({calls:[{name:'eval'}],output:[],text:'{}'} as any);
    await expect(complete(input,new AbortController().signal)).rejects.toThrow(/valid|tool/i);
    provider.complete.mockResolvedValueOnce({calls:[],output:[],text:'not a report'});
    await expect(complete(input,new AbortController().signal)).rejects.toThrow(/valid/i);
  });
  it('does not request an answer after provider scope changes during admission',async()=>{
    const {complete,provider,safety}=setup();safety.admit.mockImplementationOnce(async()=>{provider.scope.mockReturnValue({providerId:'gemini',modelId:'other',credentialRevision:'two'});return {token:'permit',policyVersion:'1',binding:'scope'};});
    await expect(complete(input,new AbortController().signal)).rejects.toThrow(/changed/i);expect(provider.complete).not.toHaveBeenCalled();
  });
  it('honors cancellation before provider work',async()=>{
    const {complete,provider}=setup();const controller=new AbortController();controller.abort();
    await expect(complete(input,controller.signal)).rejects.toThrow();expect(provider.ensureReady).not.toHaveBeenCalled();
  });
});

it('reports a changed provider when its in-flight call rejects after a scope change',async()=>{
 const {complete,provider}=setup();let reject!:(error:Error)=>void;
 provider.complete.mockImplementationOnce(()=>new Promise((_,fail)=>{reject=fail;}));
 const pending=complete(input,new AbortController().signal);await vi.waitFor(()=>expect(provider.complete).toHaveBeenCalledOnce());
 provider.scope.mockReturnValue({providerId:'gemini',modelId:'other',credentialRevision:'two'});reject(new Error('The teaching connection changed. This operation was canceled.'));
 await expect(pending).rejects.toMatchObject({code:'provider_changed'});
});
it('preserves the original provider rejection when the scope remains current',async()=>{
 const {complete,provider}=setup();const failure=new Error('provider failed');provider.complete.mockRejectedValueOnce(failure);
 await expect(complete(input,new AbortController().signal)).rejects.toBe(failure);
});
