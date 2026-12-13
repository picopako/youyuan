import * as T from 'three'
import {wet,ground} from './plan.js'
const clamp=T.MathUtils.clamp, lerp=T.MathUtils.lerp
export function controls(ctx,decks,camera,settings,saveData,active,pause,testing){
 const {blocks,player}=ctx
 const key=new Set(),velocity=new T.Vector3(),arm=new T.Vector3(),ray=new T.Ray(),hit=new T.Vector3()
 const obstacles=blocks.map(b=>new T.Box3(new T.Vector3(b.x1,b.y1,b.z1),new T.Vector3(b.x2,b.y2,b.z2)).expandByScalar(.108))
 for(let d of decks)obstacles.push(new T.Box3(new T.Vector3(d.x1,-1,d.z1),new T.Vector3(d.x2,d.y2+.06,d.z2)))
 const view={yaw:saveData?.yaw??0,pitch:saveData?.pitch??.045,distance:saveData?.distance??4.35}
 let y=player.y,alt=saveData?.alt??null,boom=view.distance,drag=false,locked=false,actualYaw=view.yaw,actualPitch=view.pitch
 function floor(x,z){
  let f=wet(x,z)?0:ground(x,z)
  for(let b of decks)if(x>b.x1-.11&&x<b.x2+.11&&z>b.z1-.11&&z<b.z2+.11)f=Math.max(f,b.y2)
  return f
 }
 function turn(dx,dy){
  view.yaw+=dx;view.pitch=clamp(view.pitch+dy*(settings.invert?-1:1),-1.27,1.295)
 }
 function lock(){
  if(testing||document.pointerLockElement||!active())return
  try{document.body.requestPointerLock?.()?.catch(()=>{})}catch{}
 }
 addEventListener('pointerlockchange',()=>{
  const was=locked;locked=!!document.pointerLockElement
  if(was&&!locked&&active())pause()
 })
 addEventListener('blur',()=>{key.clear();drag=false})
 addEventListener('mousedown',e=>{if(active()&&e.button===0){drag=true;lock()}})
 addEventListener('mouseup',()=>{drag=false})
 addEventListener('mousemove',e=>{
  if(!active()||!(document.pointerLockElement||drag))return
  const s=settings.sense*.00265
  turn(e.movementX*s,e.movementY*s)
 })
 addEventListener('wheel',e=>{
  if(!active())return
  e.preventDefault()
  view.distance=clamp(view.distance*Math.exp(clamp(e.deltaY,-100,100)*.0023),1.85,9.4)
 },{passive:false})
 addEventListener('keyup',e=>key.delete(e.code))
 const collide=(x,h,z,r=.26)=>blocks.some(b=>x>b.x1-r&&x<b.x2+r&&z>b.z1-r&&z<b.z2+r&&h>b.y1-.32&&h<b.y2+.37)
 function move(dt,t,vr,ascend){
  const k=c=>+key.has(c)
  turn((k('ArrowRight')-k('ArrowLeft'))*dt*1.69*settings.sense,(k('ArrowDown')-k('ArrowUp'))*dt*1.33*settings.sense)
  actualYaw=lerp(actualYaw,view.yaw,1-Math.exp(-24*dt));actualPitch=lerp(actualPitch,view.pitch,1-Math.exp(-24*dt))
  const fw=vr?vr.y:k('KeyW')-k('KeyS'),right=vr?vr.x:k('KeyD')-k('KeyA')
  const up=vr?(vr.grip?-1:vr.action?(ascend?1:-1):0):k('Space')-k('KeyC')
  const speed=(key.has('ShiftLeft')||key.has('ShiftRight'))?8.05:3.65
  const a=speed/Math.max(1,Math.hypot(fw,right)),s=Math.sin(actualYaw),c=Math.cos(actualYaw),u=1-Math.exp(-11*dt)
  velocity.x=lerp(velocity.x,(fw*s+right*c)*a,u)
  velocity.z=lerp(velocity.z,(-fw*c+right*s)*a,u)
  const steps=Math.ceil(dt/.02)
  for(let i=0;i<steps;i++){
   let x=clamp(player.x+velocity.x*dt/steps,-55.5,55.5),z=clamp(player.z+velocity.z*dt/steps,-45.5,45.5)
   if(!collide(x,y,player.z))player.x=x
   if(!collide(player.x,y,z))player.z=z
   let f=floor(player.x,player.z)
   if(up){
    alt=clamp(y+up*dt/steps*speed*.93,f+.57,15)
    if(up<0&&alt<=f+.58)alt=f+.57
   }
   const target=alt==null?f+(f===0?1.1:1.38):Math.max(alt,f+.57)
   let next=up?target:lerp(y,target,1-Math.exp(-8*dt/steps))
   if(!collide(player.x,next,player.z))y=Math.max(next,f+.48)
   if(alt!==null&&alt<1.05&&f>0&&fw&&!up)alt=null
  }
  player.y=y+Math.sin(t*1.84)*.041+Math.sin(t*2.7)*.014
 }
 function cameraFollow(dt){
  const pitch=actualPitch+.125,a=Math.cos(pitch)
  arm.set(-Math.sin(actualYaw)*a,Math.sin(pitch),Math.cos(actualYaw)*a)
  let limit=view.distance
  ray.set(player,arm)
  for(let b of obstacles)if(ray.intersectBox(b,hit))limit=Math.min(limit,hit.distanceTo(player)-.1)
  for(let l=.14;l<=limit;l+=.14){
   let x=player.x+arm.x*l,z=player.z+arm.z*l
   if(player.y+arm.y*l<=floor(x,z)+.15){limit=l-.09;break}
  }
  boom=clamp(lerp(boom,limit,1-Math.exp(-8*dt)),.09,Math.max(.09,limit))
  camera.position.copy(player).addScaledVector(arm,boom)
  camera.rotation.order='YXZ';camera.rotation.set(-actualPitch,-actualYaw,0,'YXZ')
  return clamp((boom-.43)/2.25,0,1)
 }
 return {get height(){return y},get altitude(){return alt},move,cameraFollow,view,key,lock,floor,clear(){key.clear();drag=false;velocity.setScalar(0)},
  place(x,h,z,reset=false){
   player.set(x,h,z);y=h;alt=reset?null:saveData?.alt??null;velocity.setScalar(0)
   if(reset){actualYaw=view.yaw=0;actualPitch=view.pitch=.045;boom=view.distance=4.35}
  }}
}
