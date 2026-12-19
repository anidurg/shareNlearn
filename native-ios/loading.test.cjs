const assert=require("node:assert/strict")
const es=require('esbuild')
function component(path,stubs){
 const code=es.transformSync(require('fs').readFileSync(path,'utf8'),{loader:'tsx',format:'cjs',jsxFactory:'h',jsxFragment:'Frag'}).code
 const m={exports:{}}
 const h=(type,props,...children)=>({type,props,children:children.flat(Infinity)})
 new Function('require','module','h','Frag',code)(()=>stubs,m,h,'fragment')
 return m.exports
}
const {test}=require('node:test')
test("Circles and folders bypass a slow feed and share concurrent reads only within a session", async()=>{
 const urls=[]
 let release
 const gate=new Promise(resolve=>release=resolve)
 const mock={Capacitor:{isNativePlatform:()=>true,getPlatform:()=>'ios'},registerPlugin:()=>({save:async()=>{},clear:async()=>{}}),CapacitorHttp:{request:async()=>({status:200,data:{access_token:'fake',refresh_token:'fake',expires_in:3600}})},nativeApiRequest:async(_,o,path)=>{urls.push(path);if(path==='/api/songs')await gate;return new Response('[]')}}
 const api=component('native-ios/native-http.ts',mock)
 await api.signInFromIOS("example@example.invalid","test")
 const feed=api.authenticatedIOSRequest('/api/songs')
 await new Promise(r=>setImmediate(r))
 const paths=['/api/circles','/api/circles/42/folders','/api/circles/42/categories']
 const pending=[...paths,paths[1]].map(k=>api.authenticatedIOSRequest(k))
 await new Promise(r=>setImmediate(r))
 assert.deepEqual(urls,['/api/songs',...paths])
 for(const result of await Promise.all(pending))assert.deepEqual(await result.json(),[])
 release();await feed
 await api.authenticatedIOSRequest(paths[1])
 assert.equal(urls.length,5)
})
test("Join a circle only appears for a confirmed empty list",()=>{
 const fake={useState:i=>[typeof i==='function'?i():i,()=>{}],useRef:i=>({current:i}),useEffect(){},useMemo:fn=>fn(),isWebAddress:()=>false,hasContent:()=>false,prefillOf:()=>({title:'',url:'',note:''}),folderTrail:()=>[],categoryFor:()=>null}
 const {IncomingShareScreen}=component('src/components/IncomingShareScreen.tsx',fake)
 function screen(circleStatus){
   const root=IncomingShareScreen({user:{id:'test'},ready:true,images:[],files:[],share:{},store:{circles:[],circleStatus}})
   return JSON.stringify(root)
 }
 assert.match(screen('loading'),/Loading your circles/)
 assert.doesNotMatch(screen('loading'),/Join a circle/)
 assert.match(screen('error'),/Retry/)
 assert.doesNotMatch(screen('error'),/Join a circle/)
 assert.match(screen('ready'),/Join a circle/)
})

test("recordings pass only a validated production path and current token to the native player",async()=>{
 const played=[]
 const mock={Capacitor:{isNativePlatform:()=>true,getPlatform:()=>'ios'},
   registerPlugin:()=>({save:async()=>{},clear:async()=>{},load:async()=>({}),openAttachment:async input=>played.push(input)}),
   CapacitorHttp:{request:async()=>({status:200,data:{access_token:'example',refresh_token:'fake',expires_in:3600}})}}
 const api=component('native-ios/native-http.ts',mock)
 await assert.rejects(api.playRecording('/api/audio/7'))
 await api.signInFromIOS("example@example.invalid","test")
 await api.playRecording('/api/audio/7')
 for(const path of ['https://example.invalid/api/audio/7','/api/audio/../files','/api/audio/7?token=x','/api/files/test'])
   await assert.rejects(api.playRecording(path))
 assert.deepEqual(played,[{recordingPath:'/api/audio/7',token:'example'}])
})
