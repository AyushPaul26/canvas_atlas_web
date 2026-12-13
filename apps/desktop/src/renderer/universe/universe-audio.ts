/** A quiet, slowed explanatory pulse, never an observation or a physical spin rate. */
export async function startSyntheticPulse(
  createContext:()=>AudioContext=()=>new AudioContext(),
  schedule:(callback:()=>void)=>ReturnType<typeof setInterval>=callback=>setInterval(callback,800),
  unschedule:(id:ReturnType<typeof setInterval>)=>void=clearInterval,
):Promise<()=>Promise<void>>{
  const context=createContext();
  try{
    if(context.state==='suspended')await context.resume();
    const oscillator=context.createOscillator(),gain=context.createGain();
    oscillator.type='sine';oscillator.frequency.value=180;gain.gain.value=0;
    oscillator.connect(gain);gain.connect(context.destination);
    const pulse=()=>{const now=context.currentTime;gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(.065,now+.012);gain.gain.linearRampToValueAtTime(0,now+.12);};
    oscillator.start();pulse();const interval=schedule(pulse);let stopped=false;
    return async()=>{if(stopped)return;stopped=true;unschedule(interval);oscillator.stop();oscillator.disconnect();gain.disconnect();await context.close();};
  }catch(error){await context.close();throw error;}
}
