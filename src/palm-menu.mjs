// WebXR reference-space palm geometry; no eye data and no identity/pose logging.
export const PALM_HOLD_MS=1000
const UP=.73, MOVE=.075
const JOINTS=['wrist','middle-finger-phalanx-proximal','index-finger-phalanx-proximal','pinky-finger-phalanx-proximal','middle-finger-tip','index-finger-tip']
const coords=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z)
export function palmSample(frame,source,ref){
  if(!source.hand||(source.handedness!=='left'&&source.handedness!=='right'))return null
  let joints
  try{joints=JOINTS.map(name=>{
    const space=source.hand.get(name)
    return space?frame.getJointPose?.(space,ref)?.transform.position:null
  })}catch{return null}
  if(!joints.every(coords))return null
  const [w,m,i,p,mt,it]=joints
  const ax=i.x-p.x,ay=i.y-p.y,az=i.z-p.z,bx=m.x-w.x,by=m.y-w.y,bz=m.z-w.z
  const width=Math.hypot(ax,ay,az),length=Math.hypot(bx,by,bz)
  if(width<.025||width>.16||length<.025||length>.19)return null
  const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx
  const size=Math.hypot(nx,ny,nz)
  if(size<width*length*.45)return null
  const normalY=ny/size*(source.handedness==='left'?-1:1)
  const extended=(tip,base)=>{
    const x=tip.x-base.x,y=tip.y-base.y,z=tip.z-base.z
    return (x*bx+y*by+z*bz)/length>=length*.37
  }
  return {normalY,openFingers:extended(mt,m)&&extended(it,i),point:{x:(w.x+m.x)/2,y:(w.y+m.y)/2,z:(w.z+m.z)/2}}
}
export function createPalmMenu(){
  let owner=null,origin=null,since=0,latched=null
  const reset=()=>{owner=null;origin=null;latched=null;since=0}
  function sample(now,frame,ref,sources,viewer){
    let hand=null,chosen=null,tracked=false
    const eye=viewer.position,mat=viewer.matrix
    const fx=-(mat?.[8]??0),fz=-(mat?.[10]??1),flen=Math.hypot(fx,fz)
    for(const source of sources){
      const palm=palmSample(frame,source,ref)
      if(!palm)continue
      tracked=true
      const {point,normalY,openFingers}=palm
      const side=point.x-eye.x,ahead=point.z-eye.z,height=point.y-eye.y
      const inFront=flen<.20||((side*fx+ahead*fz)/flen)>.10
      const eligible=openFingers&&normalY>=UP&&height>=-.67&&height<=.24&&inFront&&Math.hypot(side,ahead)<1.05
      if(source.handedness===latched&&!eligible)latched=null
      if(source.handedness===latched||!eligible)continue
      if(!hand||source===owner){hand=source;chosen=point}
    }
    if(!hand){owner=null;origin=null;return {tracked,progress:0,anchor:null,open:false}}
    if(owner!==hand||!origin||now<since||Math.hypot(chosen.x-origin.x,chosen.y-origin.y,chosen.z-origin.z)>MOVE){
      owner=hand;origin=chosen;since=now
    }
    const progress=Math.max(0,Math.min(1,(now-since)/PALM_HOLD_MS))
    if(progress===1){
      latched=hand.handedness;owner=null;origin=null
      return {tracked,progress,anchor:chosen,open:true}
    }
    return {tracked,progress,anchor:chosen,open:false}
  }
  return {reset,sample}
}
