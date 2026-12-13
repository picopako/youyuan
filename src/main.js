import { installXR } from './pico.mjs';
import * as T from 'three'
import {diagnostics} from './diagnostics.js'
import {views,ground,wet} from './plan.js'
import {makeRenderer} from './render.js'
import {makeLamps,festival} from './lantern.js'
import {atmosphere} from './world.js'
import {buildTerrain} from './terrain.js'
import {buildArchitecture} from './architecture.js'
import {buildNature} from './nature.js'
import {buildLife} from './life.js'
import {createAudio} from './audio.js'
import {controls} from './controls.js'
import {chart} from './map.js'

const $=id=>document.getElementById(id)
const query=new URLSearchParams(location.search)
const flag=k=>query.get(k)==='1'
const vec=(k,b)=>new T.Vector3(...(query.get(k)?.split(',').map(Number)||b))
const allow=k=>!query.has('only')||query.get('only').split(',').includes(k)
const testing=flag('test')||flag('probe'),silent=flag('mute')||testing
const noUI=flag('hide'),fixed=query.has('cam')
const numerals='零 一 二 三 四 五 六 七 八 九 十 十一 十二 十三 十四'.split(' ')
const key=testing?'youyuan-test':'youyuan-v1'
let stored=null
if(!query.has('pos')&&!flag('all')&&!query.has('only')){
 try{stored=JSON.parse(localStorage.getItem(key))}catch{}
}
const settings={volume:.55,muted:false,quality:0,peak:4,hdr:true,sense:1,invert:false,...stored?.settings}
if(query.has('q'))settings.quality=Math.max(.3,Math.min(1,Number(query.get('q'))))
if(query.has('hdr'))settings.hdr=flag('hdr')
let mode='title',t=0,last=performance.now(),guide=null,audio=null,poemEnd=0,hintEnd=0,nextSave=1,released=false,confirmUntil=0
const scene=new T.Scene(),camera=new T.PerspectiveCamera(56,innerWidth/innerHeight,.045,440)
camera.layers.enable(1)
const spawn=vec('pos',stored?.pos||[0,1.85,40])
const player=new T.Vector3(0,1.85,40)
const blocks=[],decks=[],spots=[],friends=new Set(stored?.friends||[]),lit=new Set(stored?.lit||[])
const rect=(x,z,w,d,y1,y2)=>({x1:x-w/2,z1:z-d/2,x2:x+w/2,z2:z+d/2,y1,y2})
const active=()=>mode==='play'
const ctx={scene,player,blocks,friends,epoch:0,block(...args){blocks.push(rect(...args))},deck(x,z,w,d,y){decks.push(rect(x,z,w,d,0,y))},
 lamp(i,x,y,z,s=1,type='hang'){spots.push({i,p:new T.Vector3(x,y,z),s,type})},
 friend(k){
  if(friends.has(k)||!active())return false
  friends.add(k);audio?.note('friend',friends.size)
  hint({koi:'锦鲤认得这盏灯了，沿水而行，它们会跟来。',egret:'白鹭不再怕你了。',fly:'有几只流萤，愿与你同游。'}[k],5)
  save();return true
 }}
function showHDR(state){
 $('hdrState').textContent=!state.available||state.reason?'此设备使用 SDR':state.active?'已启用':'SDR'
 $('extended').disabled=!state.available||!!state.reason
 $('peak').disabled=!settings.hdr||$('extended').disabled
}
const render=makeRenderer(scene,camera,settings,showHDR,flag('probe'))
const sky=atmosphere(ctx,render)
buildTerrain(ctx)
if(allow('architecture'))buildArchitecture(ctx)
const plants=allow('nature')&&buildNature(ctx)
const lights=makeLamps(ctx,spots)
const life=allow('life')&&buildLife(ctx)
const finish=festival(scene)
const control=controls(ctx,decks,camera,settings,stored?.view,active,pause,testing)
const map=chart($('paper'),player,lit)
const marker=(i)=>{const [,x,z]=views[i];return new T.Vector3(x,control.floor(x,z)+1.32,z)}
if(flag('all'))views.forEach((_,i)=>lit.add(i))
const ready=flag('skip')||fixed
function save(){
 if(mode==='title'||flag('probe')||query.has('only')||(!testing&&(query.has('cam')||query.has('pos')||flag('all'))))return
 try{
  const snapshot={settings,pos:[player.x,control.height,player.z],lit:[...lit],friends:[...friends],view:{...control.view,alt:control.altitude}}
  localStorage.setItem(key,JSON.stringify(snapshot))
 }catch{}
}
function counter(){
 $('counter').textContent='点灯　'+numerals[lit.size]+' / 十四'
 $('counter').hidden=mode==='title'||noUI
}
function hint(str,seconds=3){
 if(noUI)return
 $('hint').textContent=str;$('hint').classList.add('show');hintEnd=t+seconds
}
function light(i){
 lit.add(i);lights.ignite(i,t,player);counter()
 if(guide?.index===i)guide=null
 const [name,,,line,english]=views[i]
 if(!noUI){
  $('name').textContent=name;$('verse').textContent=line;$('english').textContent=english
  $('poem').classList.add('show');poemEnd=t+5.4
 }
 audio?.note('light',i)
 if(lit.size===14){
  released=true;finish.start(t+.75);audio?.note('finish',0)
  hint('满园灯火，随风入夜。',6)
 }
 save()
}
function explore(){
 for(let i=0;i<views.length;i++){
  if(lit.has(i))continue
  let [,x,z]=views[i]
  const radius=[4,3.3,5.7,4.4,4.55,4.7,5.8,5.7,5.2,6.5,4.2,5.1,4.5,4.3][i]
  if(Math.hypot(player.x-x,player.z-z)<radius&&Math.abs(player.y-control.floor(x,z))<5.7)light(i)
 }
}
function releaseGuide(){
 let nearest=-1,dist=Infinity
 views.forEach(([,x,z],i)=>{
  if(lit.has(i))return
  const d=Math.hypot(x-player.x,z-player.z)
  if(d<dist){dist=d;nearest=i}
 })
 if(nearest<0){hint('十四景，灯火皆明。');return}
 guide={point:marker(nearest),age:0,index:nearest}
 audio?.note('guide',nearest)
}
function sound(){
 if(silent)return
 if(!audio)try{audio=createAudio()}catch{}
 volume()
}
function volume(){audio?.volume(!active()||settings.muted?0:settings.volume)}
function enter(gesture){
 mode='play';$('title').hidden=true
 control.place(...spawn.toArray())
 lights.reset()
 for(let i of lit)lights.ignite(i,t,player,true)
 if(gesture){sound();control.lock()}
 if(fixed){camera.position.copy(vec('cam',[0,2,44]));camera.lookAt(vec('look',[0,2,29]))}
 if(flag('release')){released=true;finish.start(t-12)}
 counter();explore()
}
function pause(){
 if(!active())return
 mode='paused';control.clear();$('atlas').hidden=true;$('pause').hidden=false
 $('reset').textContent='重新开始';confirmUntil=0
 document.exitPointerLock?.();volume();save();syncPanel()
}
function resume(){
 mode='play';$('pause').hidden=true;volume();control.lock()
}
function reset(){
 if(performance.now()>confirmUntil){
  confirmUntil=performance.now()+3600;$('reset').textContent='确认清空进度？';return
 }
 lit.clear();friends.clear();ctx.epoch++;guide=null;finish.stop();released=false;lights.reset()
 control.place(0,1.85,40,true);$('poem').classList.remove('show');$('hint').classList.remove('show')
 resume();explore();save()
}
function syncPanel(){
 for(const k of ['sense','volume','quality','peak']){
  const input=$(k)
  if(k==='quality')for(let opt of input.options)opt.selected=Number(opt.value)===settings.quality
  else input.value=settings[k]
 }
 for(const k of ['invert','muted'])$(k).checked=settings[k]
 $('extended').checked=settings.hdr;$('power').textContent=Number(settings.peak.toFixed(2))+' ×'
 showHDR(render.hdr.state)
}
for(let id of ['sense','volume','quality','peak','invert','muted','extended']){
 const el=$(id)
 el.oninput=()=>{
  settings[id==='extended'?'hdr':id]=el.type==='checkbox'?el.checked:+el.value
  if(id==='extended')render.hdr.set(settings.hdr)
  if(id==='quality'||id==='extended')render.resize()
  syncPanel();save()
 }
}
$('enter').onclick=()=>enter(true);$('resume').onclick=resume;$('reset').onclick=reset
addEventListener('keydown',e=>{
 if(e.metaKey||e.altKey||e.ctrlKey)return
 const code=e.code
 if(mode==='title'){if(code==='Enter'&&!e.repeat)enter(true);return}
 if(code==='Escape'){
  e.preventDefault()
  if(!e.repeat)active()?pause():resume()
  return
 }
 if(!active())return
 if(code==='Tab'||code==='Space'||code.startsWith('Arrow'))e.preventDefault()
 if(e.repeat)return
 if(code==='Tab'){map(control.view.yaw);$('atlas').hidden=false;control.clear();return}
 if(code==='KeyM'){settings.muted=!settings.muted;volume();hint(settings.muted?'静音':'声音已开启',1.8);save()}
 if(code==='KeyE')releaseGuide()
 control.key.add(code)
})
addEventListener('keyup',e=>{if(e.code==='Tab')$('atlas').hidden=true})
addEventListener('blur',()=>{$('atlas').hidden=true;save()})
addEventListener('pagehide',save)
document.addEventListener('visibilitychange',()=>{if(document.hidden&&active()&&!testing)pause()})
if(ready)enter(false)
else{
 // A brief glimpse of the lit courtyard before the walk starts.
 for(let i of new Set([0,1,4,...lit]))lights.ignite(i,0,player,true)
 camera.position.set(0,2.68,44.2);camera.lookAt(0,2.59,29)
}
let frames=0,fps=0,since=0,windowStart=0,lastPausePaint=0
const monitor=flag('probe')&&diagnostics(render,settings,query)
if(testing)window.garden={
 get frames(){return frames},
 status:()=>({mode,frames,fps,position:player.toArray(),camera:camera.position.toArray(),view:control.view,lit:[...lit],friends:[...friends],guide:guide?.index,release:released,map:!$('atlas').hidden,silent,hdr:render.hdr.state,calls:render.renderer.info.render.calls,triangles:render.renderer.info.render.triangles,lamps:spots.length}),
 teleport(...p){control.clear();control.place(...p,true)},views:views.map((_,i)=>marker(i).toArray())}
let stopIndex=-1,ascend=true
const vr=installXR(T,render.renderer,scene,camera,{
  title: '游园 · 灯影|Lantern garden', sides: 6, colors: ['#311e29', '#e7a057', '#ffe7b2'],
    icon: 'M-14 -33 H14 M-14 24 H14 M0 -33 C-43 -29 -43 20 0 24 C43 20 43 -29 0 -33 M0 -33 Q-23 -8 0 24 Q23 -8 0 -33 M0 24 V40',
  hint:'右捏漫游 · 左捏升降 · 握把下降|Pinch R to roam · L change height · Grip to descend',
  enter(){if(mode==='title')enter(false);mode='play';$('pause').hidden=$('atlas').hidden=true;control.clear();sound()},
  release:()=>control.clear(),
  actions:[['下一景|Next stop',()=>{stopIndex=(stopIndex+1)%views.length;control.place(...marker(stopIndex).toArray(),true)}],
    ['升降换向|Up / down',()=>{ascend=!ascend}],['引路|Guide',()=>releaseGuide()]],
})
function tick(now){
 if(vr.active&&!vr.begin(now))return
 const dt=Math.max(0,Math.min(.08,(now-last)*.001));last=now
 if(mode==='paused'&&now-lastPausePaint<150){
  return
 }
 lastPausePaint=now
 let scale=1
 if(mode!=='paused'){
  t+=dt
  if(active()){
   if(!fixed){
    if($('atlas').hidden)control.move(dt,t,vr.active?vr:null,ascend)
    scale=control.cameraFollow(dt)
   }
   if(guide){guide.age+=dt;if(guide.age>75)guide=null}
   explore();audio?.update(dt,t,player)
   if(t>nextSave){save();nextSave=t+1.2}
  }else player.y=1.76+.047*Math.sin(t*1.7)
  if(testing&&flag('tour')){
   const a=Math.sin(t*.39),b=Math.cos(t*.39)
   camera.position.set(11+3.8*a,3.3+.58*b,12-2.7*a)
   camera.lookAt(-3+7*b,3.6,-10)
  }
  sky(t);if(plants)plants(dt,t)
  if(life)life(dt,t,guide)
  finish.update(t)
  lights.update(t,dt,noUI?0:scale)
  if(poemEnd&&t>poemEnd){$('poem').classList.remove('show');poemEnd=0}
  if(hintEnd&&t>hintEnd){$('hint').classList.remove('show');hintEnd=0}
 }else if(confirmUntil&&now>confirmUntil){
  $('reset').textContent='重新开始';confirmUntil=0
 }
 if(vr.active)vr.draw();else render.render(t);if(monitor)monitor(now)
 if(!frames){$('loading').style.opacity='0';setTimeout(()=>$('loading').hidden=true,850);windowStart=now}
 frames++;since++
 if(now-windowStart>500){fps=+(1000*since/(now-windowStart)).toFixed(1);since=0;windowStart=now}
}
render.renderer.setAnimationLoop(tick)
