import {build} from 'vite'
import {writeFile,readFile,rename,mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
const project=fileURLToPath(new URL('../',import.meta.url))
process.chdir(project)
const film=process.argv.includes('--film')
const pq=process.argv.includes('--pq')
if(film)await mkdir('work',{recursive:true})
const director={name:'film',transform(code,id){
 if(pq&&id.endsWith('/src/render.js'))return code
  .replaceAll('6500000','8294400')
  .replace('1344/w','2048/w')
  .replace('t-lastReflection>.021','t-lastReflection>.015')
  .replace('draw(post,null)','')
  .replace('return {render,hdr,resize,','return {colorFrame:post.uniforms.image,glowFrame:post.uniforms.soft,render,hdr,resize,')
 if(id.endsWith('/src/main.js'))return code.slice(0,code.lastIndexOf('render.renderer.setAnimationLoop(tick)'))+`
import {direct} from '../tools/film.js'
direct({scene,player,render,camera,life,sky,plants,lights,lit,friends,finish,map,createAudio,views,ctx})
`
}}
const [bundle]=await build({logLevel:'error',define:{__PQ__:JSON.stringify(pq)},plugins:film?[director]:[],configFile:false,build:{write:false,target:'safari17',lib:{entry:'src/main.js',name:'Garden',formats:['iife']},minify:true,rolldownOptions:{output:{codeSplitting:false}}}})
const js=bundle.output.find(f=>f.type==='chunk').code
const html=(await readFile('src/index.html','utf8'))
const css=await readFile('src/style.css','utf8')
const license=(await readFile('LICENSE','utf8'))+'\nThree.js\n'+(await readFile('node_modules/three/LICENSE','utf8'))
const dest=fileURLToPath(new URL(film?'../work/film.html':'../index.html',import.meta.url))
const tmp=dest+'.'+process.pid
await writeFile(tmp,html.replace('/*STYLE*/',()=>css).replace('<!--GAME-->',()=>'<script>/*\n'+license+'\n*/\n'+js.replace(/<\/script/gi,'<\\/script')+'</script>'))
await rename(tmp,dest)
console.log(dest, Math.round(js.length/1024),'KiB JS')
