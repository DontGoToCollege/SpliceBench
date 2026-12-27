'use strict';
/* The sound of an export: decoded from the file itself, then trimmed, sped up and turned up or down, so it is
   exactly as long as the picture and does not depend on playing anything. */

/* shortcut: the whole sound track is decoded into memory; hours-long or multi-gigabyte files fail with a message.
   Decode in pieces if that is ever needed. */
async function renderSound(t0,t1,speed,seconds){
  let source;
  try{ source=await new OfflineAudioContext(2,1,RATE).decodeAudioData(await S.file.arrayBuffer()); }
  catch(e){ throw new Error('the sound could not be read — untick "Include audio" to export without it'); }
  const channels=Math.min(2,source.numberOfChannels), length=Math.max(1,Math.round(seconds*RATE));
  const stretch=P.preservePitch&&speed!==1;
  const ac=new OfflineAudioContext(channels, stretch?Math.ceil((t1-t0)*RATE):length, RATE);
  const node=ac.createBufferSource(), gain=ac.createGain();
  node.buffer=source; node.playbackRate.value=stretch?1:speed;
  gain.gain.value=P.muteSource?0:P.volume;
  node.connect(gain).connect(ac.destination);   // also mixes surround down to stereo
  node.start(0,t0,t1-t0);
  const mixed=await ac.startRendering();
  let out=Array.from({length:channels},(_,i)=>mixed.getChannelData(i));
  if(stretch)out=timeStretch(out,speed,length);
  for(const ch of out)for(let i=0;i<ch.length;i++)ch[i]=clamp(ch[i],-1,1);
  return out;
}

/* Change speed without changing pitch (WSOLA): overlapping 43 ms pieces, each taken near where the speed says,
   at the offset that best continues the piece before it. */
function timeStretch(input,speed,length){
  const size=2048, hop=size/2, reach=600;
  const n=input[0].length, pad=n+size+reach+hop;
  const src=input.map(c=>{const a=new Float32Array(pad);a.set(c);return a;});
  const mono=src.length>1?src[0].map((v,i)=>v+src[1][i]):src[0];
  const out=input.map(()=>new Float32Array(length));
  const win=Float32Array.from({length:size},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/size));
  let prev=0;
  for(let o=0;o<length;o+=hop){
    const ideal=clamp(Math.round((o+hop)*speed-hop),0,n);
    let best=ideal;
    if(o){
      const want=prev+hop;
      let top=-Infinity;
      for(let p=Math.max(0,ideal-reach);p<=ideal+reach;p++){
        let sum=0, power=1e-9;
        for(let i=0;i<hop;i+=4){const v=mono[p+i]||0;sum+=v*(mono[want+i]||0);power+=v*v;}
        const score=sum/Math.sqrt(power);
        if(score>top){top=score;best=p;}
      }
    }
    src.forEach((c,ch)=>{
      for(let i=0;i<size&&o+i<length;i++)out[ch][o+i]+=(c[best+i]||0)*(o||i>=hop?win[i]:1);
    });
    prev=best;
  }
  return out;
}
