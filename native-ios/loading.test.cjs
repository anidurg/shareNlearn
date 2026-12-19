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

test("Native sharing saves the original attachment once in the selected folder", async t => {
  const routing = component('src/share-destinations.ts', {})
  const alerts = []
  const previous = globalThis.window
  globalThis.window = {alert: message => alerts.push(message)}
  t.after(() => {globalThis.window = previous})
  for (const [ext,type,kind] of [
    ['mp3','audio/mpeg','audio'], ['m4a','audio/mp4','audio'],
    ['mp4','video/mp4','video'], ['pdf','application/pdf','document']
  ]) {
    const file = new File(['data'], 'example.'+ext, {type})
    const field = {id:4, kind:'file', uploadKind:kind, fileTypes:['pdf'], maxBytes:null}
    const categories = [{id:1,itemType:'song',fields:[]},{id:2,itemType:null,fields:[field]}]
    const saved = [], completed = [], states = []
    let index = 0, reads = 0
    const fake = {
      ...routing, useEffect(){}, useMemo:f=>f(), useRef:v=>({current:v}),
      useState(value){
        const i = index++
        if (!(i in states)) states[i] = typeof value === 'function' ? value() : value
        return [states[i], v => states[i] = v]
      },
      visibleFolders:f=>f, folderTrail:()=>['Lessons'], folderOptions:f=>f,
      hasContent:()=>false, isWebAddress:()=>false, categoryFor:()=>null,
      prefillOf:()=>({title:'Shloka',url:'',note:''}), formatBytes:String,
      pathText:p=>p.join(' / '), fieldFileTypeOf:()=>ext==='pdf'?'pdf':null,
      readAudioDuration:async()=>1, uploadSongInParts:async input=>input,
      uploadFieldVideo:async f=>f, uploadFieldFile:async f=>f, fieldFilesValue:files=>files[0]
    }
    const store = {
      circles:[{id:7,name:'Austin'}], circleCategories:{7:categories},
      circleFolders:{7:[{id:8,path:['Lessons'],depth:1}]},
      addSong:s=>saved.push(s), addPost:async p=>saved.push(p)
    }
    const {IncomingShareScreen} = component('src/components/IncomingShareScreen.tsx',fake)
    function render(){
      index = 0
      const root = IncomingShareScreen({user:{id:'test'}, ready:true, store, images:[], share:{},
        files:[{file,name:file.name,loadFile:async()=>{reads++;return file}}],
        onSaved:id=>completed.push(id)})
      function nodes(n){return n?.children ? [n,...n.children.flatMap(nodes)] : [n]}
      return nodes(root)
    }
    render().filter(n=>n?.type==='select')[1].props.onChange({target:{value:'8'}})
    const view = render()
    assert.equal(reads,0)
    assert.doesNotMatch(view.filter(n=>typeof n==='string').join(' '),/song|upload/i)
    assert.ok(!view.some(n=>n?.props?.type==='file'))
    const button = view.find(n=>n?.children?.includes('Share to Austin'))
    assert.ok(!button.props.disabled)
    await Promise.all([button.props.onClick(),button.props.onClick()])
    assert.equal(reads,1)
    assert.deepEqual(completed,[7])
    assert.equal(saved.length,1)
    assert.equal(saved[0].folderIdsByCircle[7],8)
    assert.equal(saved[0].songName ?? saved[0].title,'Shloka')
    assert.equal(saved[0].file ?? saved[0].fieldValues[4],file)
    assert.match(alerts.pop(),/Austin.*Lessons/)
  }
})
