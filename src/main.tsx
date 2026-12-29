import {lazy,Suspense,useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import './base.css'
import Landing from './Landing'
import {demoKey,readStorage,readWorkspace,roleIds,seed,writeStorage} from './demo'
import Shell from './Shell'
import type {Session} from './live'
import {applyLocal} from './workflow'
import type {Role,Workspace} from './model'
const Live=lazy(()=>import('./live'))
type Theme='system'|'light'|'dark'
export type Appearance={theme:Theme; choose:(theme:Theme)=>void}
function Demo({hash,appearance}:{hash:string;appearance:Appearance}){
  const [workspace,setWorkspace]=useState(readWorkspace)
  const [role,setRole]=useState<Role>(()=>Object.hasOwn(roleIds,readStorage(demoKey+'-role')||'')?readStorage(demoKey+'-role') as Role:'Owner')
  const [saved,setSaved]=useState(true)
  const [epoch,setEpoch]=useState(0)
  const switchRole=(r:Role)=>{setRole(r);writeStorage(demoKey+'-role',r)}
  useEffect(()=>{setSaved(writeStorage(demoKey,JSON.stringify(workspace)))},[workspace])
  useEffect(()=>{
    function onStorage(event:StorageEvent){if(event.key===demoKey&&event.newValue)setWorkspace(readWorkspace())}
    window.addEventListener('storage',onStorage)
    return ()=>window.removeEventListener('storage',onStorage)
  },[])
  function reset(){
    if(!confirm('Replace all demo projects, tasks, and comments on this device with the original sample? Live workspaces will not change.'))return
    setWorkspace(seed());switchRole('Owner');location.hash='/demo';setEpoch(n=>n+1)
  }
  const local=(fn:(ws:Workspace)=>Workspace)=>setWorkspace(fn)
  const session:Session={
    workspace,me:workspace.people.find(p=>p.id===roleIds[role])!,
    signOut:()=>{location.hash='/'},switchWorkspace:()=>{location.hash='/live'},
    saveTasks:async tasks=>local(w=>applyLocal(w,tasks)),
    saveProject:async p=>local(w=>({...w,projects:w.projects.some(v=>v.id===p.id)?w.projects.map(v=>v.id===p.id?p:v):[...w.projects,p]})),
    savePost:async post=>local(w=>({...w,posts:[...(w.posts||[]),post]})),
    admin:null
  }
  return <Shell key={epoch} {...{session,appearance,hash}} demo={{saved,switchRole,role,reset}}/>
}
function App(){
  const [hash,setHash]=useState(location.hash)
  const [theme,setTheme]=useState<Theme>(()=>(readStorage('plan-it-theme') as Theme)||'system')
  const [systemDark,setSystemDark]=useState(()=>matchMedia('(prefers-color-scheme: dark)').matches)
  useEffect(()=>{
    const change=()=>setHash(location.hash)
    const media=matchMedia('(prefers-color-scheme: dark)')
    const update=()=>setSystemDark(media.matches)
    window.addEventListener('hashchange',change)
    media.addEventListener('change',update)
    return ()=>{window.removeEventListener('hashchange',change);media.removeEventListener('change',update)}
  },[])
  const dark=theme==='system'?systemDark:theme==='dark'
  const choose=(v:Theme)=>{setTheme(v);writeStorage('plan-it-theme',v)}
  useEffect(()=>{document.documentElement.dataset.theme=dark?'dark':'light'},[dark])
  const mode=hash.split('/')[1]
  return <Suspense fallback={<div className="empty" role="status">Opening Plan-IT…</div>}>
    {mode==='demo'?<Demo {...{hash,appearance:{theme,choose}}}/>:mode==='live'||mode==='invite'?
      <Live remember={false} onBack={()=>{location.hash='/'}}>{session=><Shell key={session.me.id+session.workspace.id} {...{hash,session,appearance:{theme,choose}}}/>}</Live>
      :<Landing dark={dark} toggle={()=>choose(dark?'light':'dark')}/>}
  </Suspense>
}
createRoot(document.getElementById('root')!).render(<App/>)
