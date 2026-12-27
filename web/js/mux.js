'use strict';
/* Small MP4 and WebM writers for export: one video track and at most one audio track, everything in memory.
   A track is {codec, description, chunks:[{data,ts,dur,key}]} with times in microseconds, in encode order;
   video adds width, height, color; audio adds channels, rate. */

function bytes(...parts){
  const list=parts.flat(Infinity).map(p=>typeof p==='number'?Uint8Array.of(p):typeof p==='string'?new TextEncoder().encode(p):p);
  const out=new Uint8Array(list.reduce((n,p)=>n+p.length,0));
  let at=0; for(const p of list){out.set(p,at);at+=p.length;}
  return out;
}
/* big-endian unsigned integer of n bytes (n up to 8, value up to 2^53) */
function uint(v,n){
  const out=new Uint8Array(n);
  for(let i=n-1;i>=0;i--){out[i]=v%256;v=Math.floor(v/256);}
  return out;
}
const u16=v=>uint(v,2), u32=v=>uint(v,4), u64=v=>uint(v,8);
/* colour names WebCodecs reports -> the standard code numbers both containers use */
const PRIMARIES={bt709:1,bt470bg:5,smpte170m:6}, TRANSFER={bt709:1,smpte170m:6,'iec61966-2-1':13}, MATRIX={rgb:0,bt709:1,bt470bg:5,smpte170m:6};
function colorCodes(c){
  if(!c||PRIMARIES[c.primaries]==null||TRANSFER[c.transfer]==null||MATRIX[c.matrix]==null)return null;
  return [PRIMARIES[c.primaries],TRANSFER[c.transfer],MATRIX[c.matrix],!!c.fullRange];
}

/* ---------------- MP4 ---------------- */
const box=(type,...body)=>{const b=bytes(body);return bytes(u32(b.length+8),type,b);};
const full=(type,flags,...body)=>box(type,u32(flags),body);
const MATRIX_BOX=bytes(u32(0x10000),u32(0),u32(0),u32(0),u32(0x10000),u32(0),u32(0),u32(0),u32(0x40000000));

/* the codec's own box inside stsd */
function sampleEntry(t){
  if(t.codec==='avc'){
    const col=colorCodes(t.color);
    return box('avc1',u32(0),u16(0),u16(1),new Uint8Array(16),u16(t.width),u16(t.height),u32(0x480000),u32(0x480000),u32(0),u16(1),
      new Uint8Array(32),u16(24),u16(0xffff),box('avcC',t.description),
      col?box('colr','nclx',u16(col[0]),u16(col[1]),u16(col[2]),col[3]?0x80:0):[]);
  }
  const d=t.description, esds=bytes(3,23+d.length,u16(1),0, 4,15+d.length,0x40,0x15,uint(0,3),u32(192000),u32(192000), 5,d.length,d, 6,1,2);
  return box('mp4a',u32(0),u16(0),u16(1),u32(0),u32(0),u16(t.channels),u16(16),u32(0),u32(t.rate*65536),full('esds',0,esds));
}
function mp4Track(t,id,offsets){
  const video=!!t.width, scale=video?90000:t.rate;
  const at=us=>Math.round(us*scale/1e6);
  const c=t.chunks;
  const deltas=c.map((s,i)=>i+1<c.length?at(c[i+1].ts)-at(s.ts):at(s.dur));
  if(deltas.some(d=>d<0))throw new Error('the encoder returned frames out of order');
  const duration=deltas.reduce((a,b)=>a+b,0);
  const runs=[]; for(const d of deltas){const r=runs[runs.length-1]; if(r&&r[1]===d)r[0]++; else runs.push([1,d]);}
  const stbl=box('stbl',
    full('stsd',0,u32(1),sampleEntry(t)),
    full('stts',0,u32(runs.length),runs.map(r=>[u32(r[0]),u32(r[1])])),
    video?full('stss',0,u32(c.filter(s=>s.key).length),c.map((s,i)=>s.key?u32(i+1):[])):[],
    full('stsc',0,u32(1),u32(1),u32(1),u32(1)),
    full('stsz',0,u32(0),u32(c.length),c.map(s=>u32(s.data.length))),
    full('co64',0,u32(c.length),offsets.map(u64)));
  const ms=Math.round(duration*1000/scale);
  return {ms,box:box('trak',
    full('tkhd',3,u32(0),u32(0),u32(id),u32(0),u32(ms),u32(0),u32(0),u16(0),u16(0),u16(video?0:0x100),u16(0),MATRIX_BOX,
      u32((t.width||0)*65536),u32((t.height||0)*65536)),
    box('mdia',
      full('mdhd',0,u32(0),u32(0),u32(scale),u32(duration),u16(0x55c4),u16(0)),
      full('hdlr',0,u32(0),video?'vide':'soun',new Uint8Array(13)),
      box('minf', video?full('vmhd',1,u32(0),u32(0)):full('smhd',0,u32(0)),
        box('dinf',full('dref',0,u32(1),full('url ',1))), stbl)))};
}
function muxMP4(tracks){
  const ftyp=box('ftyp','isom',u32(512),'isomiso2avc1mp41');
  // samples of both tracks, interleaved by time
  const order=tracks.flatMap((t,ti)=>t.chunks.map((s,i)=>({s,ti,i}))).sort((a,b)=>a.s.ts-b.s.ts||a.ti-b.ti);
  const size=order.reduce((n,o)=>n+o.s.data.length,0);
  const moov=base=>{
    const offsets=tracks.map(t=>new Array(t.chunks.length));
    let at=base; for(const o of order){offsets[o.ti][o.i]=at;at+=o.s.data.length;}
    const made=tracks.map((t,i)=>mp4Track(t,i+1,offsets[i]));
    return box('moov',full('mvhd',0,u32(0),u32(0),u32(1000),u32(Math.max(...made.map(m=>m.ms))),u32(0x10000),u16(0x100),u16(0),u32(0),u32(0),
      MATRIX_BOX,new Uint8Array(24),u32(tracks.length+1)), made.map(m=>m.box));
  };
  // offsets are 64-bit, so moov is the same size whatever they are; it goes before the data
  const head=moov(ftyp.length+moov(0).length+16);
  return new Blob([ftyp,head,u32(1),bytes('mdat'),u64(size+16),...order.map(o=>o.s.data)],{type:'video/mp4'});
}

/* ---------------- WebM ---------------- */
function ebml(id,...body){
  const b=bytes(body);
  return bytes(uint(id,id>0xffffff?4:id>0xffff?3:id>0xff?2:1), 1,uint(b.length,7), b);
}
const num=(id,v)=>ebml(id,uint(v,8));
const float=(id,v)=>{const a=new Uint8Array(8);new DataView(a.buffer).setFloat64(0,v);return ebml(id,a);};
const WEBM_CODEC={vp9:'V_VP9',vp8:'V_VP8',av1:'V_AV1',opus:'A_OPUS'};

function webmTrack(t,n){
  const col=colorCodes(t.color);
  return ebml(0xAE, num(0xD7,n), num(0x73C5,n), num(0x83,t.width?1:2), num(0x9C,0), ebml(0x86,WEBM_CODEC[t.codec]),
    t.description?ebml(0x63A2,t.description):[],
    t.width
      ? ebml(0xE0, num(0xB0,t.width), num(0xBA,t.height),
          col?ebml(0x55B0, num(0x55B1,col[2]), num(0x55B9,col[3]?2:1), num(0x55BA,col[1]), num(0x55BB,col[0])):[])
      : [num(0x56BB,80000000), ebml(0xE1, float(0xB5,t.rate), num(0x9F,t.channels))]);
}
function muxWebM(tracks){
  const ms=us=>Math.round(us/1000);
  const blocks=tracks.flatMap((t,ti)=>t.chunks.map(s=>({s,n:ti+1,video:!!t.width,t:ms(s.ts)}))).sort((a,b)=>a.t-b.t||a.n-b.n);
  // a new cluster at every video keyframe
  const clusters=[];
  for(const b of blocks){
    let c=clusters[clusters.length-1];
    if(!c||(b.video&&b.s.key)||b.t-c.t>30000)clusters.push(c={t:b.t,parts:[]});
    c.parts.push(ebml(0xA3, 0x80|b.n, u16((b.t-c.t)&0xffff), b.s.key?0x80:0, b.s.data));
  }
  const built=clusters.map(c=>ebml(0x1F43B675, num(0xE7,c.t), c.parts));
  const end=Math.max(...tracks.map(t=>{const l=t.chunks[t.chunks.length-1];return (l.ts+l.dur)/1000;}));
  const info=ebml(0x1549A966, num(0x2AD7B1,1000000), ebml(0x4D80,'Splice Bench'), ebml(0x5741,'Splice Bench'), float(0x4489,end));
  const trackBox=ebml(0x1654AE6B, tracks.map((t,i)=>webmTrack(t,i+1)));
  // cue positions are fixed width, so the cues' size does not depend on them
  const cues=base=>{
    let at=base;
    return ebml(0x1C53BB6B, clusters.map((c,i)=>{const cue=ebml(0xBB, num(0xB3,c.t), ebml(0xB7, num(0xF7,1), num(0xF1,at)));at+=built[i].length;return cue;}));
  };
  const index=cues(info.length+trackBox.length+cues(0).length);
  const header=ebml(0x1A45DFA3, num(0x4286,1), num(0x42F7,1), num(0x42F2,4), num(0x42F3,8), ebml(0x4282,'webm'), num(0x4287,4), num(0x4285,2));
  const parts=[info,trackBox,index,...built];
  return new Blob([header, bytes(uint(0x18538067,4),1,uint(parts.reduce((n,p)=>n+p.length,0),7)), ...parts],{type:'video/webm'});
}
