'use strict';
/* Frame-by-frame encoding with WebCodecs. encodeMovie() takes pictures and sound as fast as it can make them,
   so nothing depends on real-time playback, and it only returns a file that holds everything it was asked for. */

const FORMATS=[];
const ALL_FORMATS=[
  {l:'MP4 · H.264 + AAC',e:'mp4',video:'avc',v:['avc1.640028','avc1.64002a','avc1.640033','avc1.640034'],a:'mp4a.40.2',audio:'aac'},
  {l:'WebM · VP9 + Opus',e:'webm',video:'vp9',v:['vp09.00.51.08'],a:'opus',audio:'opus'},
  {l:'WebM · VP8 + Opus',e:'webm',video:'vp8',v:['vp8'],a:'opus',audio:'opus'},
  {l:'WebM · AV1 + Opus',e:'webm',video:'av1',v:['av01.0.12M.08'],a:'opus',audio:'opus'}
];
const RATE=48000, CANCELLED='cancelled';

function videoConfig(fmt,codec,w,h,fps,bitrate){
  return {codec,width:w,height:h,framerate:fps,bitrate,...(fmt.video==='avc'?{avc:{format:'avc'}}:{})};
}
const formatsReady=(async()=>{
  if(!window.VideoEncoder||!window.AudioEncoder)return;
  for(const f of ALL_FORMATS){
    try{ if((await VideoEncoder.isConfigSupported(videoConfig(f,f.v[0],640,360,30,2e6))).supported)FORMATS.push(f); }catch(e){}
  }
})();

/* An encoder wrapped so that its output is collected and its errors reject whatever is waiting on it. */
function collector(Kind){
  const out={chunks:[],config:null};
  let fail;
  out.failed=new Promise((_,rej)=>{fail=rej;});
  out.failed.catch(()=>{});
  out.enc=new Kind({
    output:(chunk,meta)=>{
      if(meta&&meta.decoderConfig)out.config=meta.decoderConfig;
      const data=new Uint8Array(chunk.byteLength); chunk.copyTo(data);
      out.chunks.push({data,ts:chunk.timestamp,dur:chunk.duration,key:chunk.type==='key'});
    },
    error:e=>{out.error=e;fail(new Error('the encoder stopped: '+e.message));}
  });
  /* wait until the encoder has room again */
  out.room=async()=>{
    while(!out.error&&out.enc.encodeQueueSize>8)
      await Promise.race([new Promise(r=>out.enc.addEventListener('dequeue',r,{once:true})),out.failed]);
    if(out.error)await out.failed;
  };
  out.done=async()=>{ await Promise.race([out.enc.flush(),out.failed]); if(out.error)await out.failed; };
  out.close=()=>{ if(out.enc.state!=='closed')out.enc.close(); };
  return out;
}
const bytesOf=d=>d?new Uint8Array(d.buffer||d,d.byteOffset||0,d.byteLength):null;

/* job: {fmt, width, height, fps, count, bitrate, draw(k, context2d), sound: [Float32Array per channel] at 48 kHz or null,
   progress(fraction, text), cancelled()} -> Blob */
async function encodeMovie(job){
  const {fmt,width,height,fps,count,sound}=job;
  const stop=()=>{if(job.cancelled&&job.cancelled())throw new Error(CANCELLED);};
  const video=collector(VideoEncoder), audio=sound?collector(AudioEncoder):null;
  const stamp=k=>Math.round(k*1e6/fps);
  try{
    let config=null;
    for(const codec of fmt.v){
      const c=videoConfig(fmt,codec,width,height,fps,job.bitrate);
      if((await VideoEncoder.isConfigSupported(c)).supported){config=c;break;}
    }
    if(!config)throw new Error(fmt.l+' cannot encode '+width+'×'+height+' here; try a smaller size or another format');
    video.enc.configure(config);
    const canvas=document.createElement('canvas'); canvas.width=width; canvas.height=height;
    const g=canvas.getContext('2d',{alpha:false});
    const keyEvery=Math.max(1,Math.round(fps*2)), began=performance.now();
    for(let k=0;k<count;k++){
      stop();
      await job.draw(k,g);
      await video.room();
      const frame=new VideoFrame(canvas,{timestamp:stamp(k),duration:stamp(k+1)-stamp(k)});
      try{ video.enc.encode(frame,{keyFrame:k%keyEvery===0}); }finally{ frame.close(); }
      const left=(performance.now()-began)/(k+1)*(count-k-1)/1000;
      if(job.progress)job.progress((k+1)/count*(sound?.95:.99),'frame '+(k+1)+' of '+count+(k>8&&left>2?' · about '+fmtDur(Math.ceil(left))+' left':''));
    }
    await video.done(); stop();
    // every frame asked for, once, at its own time
    if(video.chunks.length!==count||video.chunks.some((c,i)=>Math.abs(c.ts-stamp(i))>1))
      throw new Error('only '+video.chunks.length+' of '+count+' frames were encoded');
    if(!video.chunks[0].key)throw new Error('the video does not start with a keyframe');
    video.chunks.forEach((c,i)=>{c.dur=stamp(i+1)-stamp(i);});
    const tracks=[{codec:fmt.video,width,height,chunks:video.chunks,color:video.config&&video.config.colorSpace,
      description:bytesOf(video.config&&video.config.description)}];
    if(fmt.video==='avc'&&!tracks[0].description)throw new Error('the H.264 encoder gave no header');

    if(sound){
      if(job.progress)job.progress(.96,'encoding sound…');
      const channels=sound.length, length=sound[0].length, block=4800;
      audio.enc.configure({codec:fmt.a,sampleRate:RATE,numberOfChannels:channels,bitrate:192000});
      for(let at=0;at<length;at+=block){
        stop();
        const n=Math.min(block,length-at), data=new Float32Array(n*channels);
        sound.forEach((ch,i)=>data.set(ch.subarray(at,at+n),i*n));
        const piece=new AudioData({format:'f32-planar',sampleRate:RATE,numberOfFrames:n,numberOfChannels:channels,timestamp:Math.round(at*1e6/RATE),data});
        await audio.room();
        try{ audio.enc.encode(piece); }finally{ piece.close(); }
      }
      await audio.done(); stop();
      const got=audio.chunks.reduce((s,c)=>s+(c.dur||0),0), want=length*1e6/RATE;
      if(got<want-1000)throw new Error('only '+(got/1e6).toFixed(2)+' s of '+(want/1e6).toFixed(2)+' s of sound was encoded');
      const description=bytesOf(audio.config&&audio.config.description);
      if(!description)throw new Error('the sound encoder gave no header');
      tracks.push({codec:fmt.audio,channels,rate:RATE,chunks:audio.chunks,description});
    }
    if(job.progress)job.progress(.99,'checking the file…');
    const blob=(fmt.e==='mp4'?muxMP4:muxWebM)(tracks);
    await checkFile(blob,width,height,count/fps);
    stop();
    return blob;
  }finally{
    video.close(); if(audio)audio.close();
  }
}

/* Open the finished file as a player would: right size, right length, and its last frame decodes. */
async function checkFile(blob,width,height,seconds){
  const v=document.createElement('video'); v.muted=true; v.preload='auto';
  const url=URL.createObjectURL(blob);
  try{
    const loaded=once(v,'loadeddata',30000);
    v.src=url;
    await loaded;
    if(v.videoWidth!==width||v.videoHeight!==height||!(Math.abs(v.duration-seconds)<.15))
      throw new Error('it reads as '+v.videoWidth+'×'+v.videoHeight+', '+v.duration+' s');
    await seekExact(v,Math.max(0,seconds-.001));
  }catch(e){
    throw new Error('the finished file did not read back ('+e.message+')');
  }finally{
    v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url);
  }
}

/* A seek past the end of a damaged or cut-off file "succeeds" and keeps showing the last frame it could decode;
   only that frame's own time gives it away (a long-held frame of a variable-rate recording says how long it
   lasts). Call after the video has been drawn. */
function checkFrame(v,t){
  const f=new VideoFrame(v), end=(f.timestamp+(f.duration||0))/1e6;
  f.close();
  if(end<t-.5)throw new Error('the picture stops at '+end.toFixed(1)+' s — the file may be damaged or cut short. '+
    'Set the out point there to export the part before it');
}

/* seek and wait for the frame; unlike seekTo() it fails loudly */
function seekExact(v,t){
  return new Promise((res,rej)=>{
    const done=ok=>{clearTimeout(timer);v.removeEventListener('seeked',good);v.removeEventListener('error',bad);
      ok&&v.readyState>=2?res():rej(new Error('the video could not be decoded at '+t.toFixed(2)+' s'));};
    const good=()=>done(true), bad=()=>done(false);
    const timer=setTimeout(bad,60000);
    v.addEventListener('seeked',good); v.addEventListener('error',bad);
    if(v.error)return bad();
    v.currentTime=t;
  });
}
