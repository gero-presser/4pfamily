import { FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import { recommendation, type Participation, type Walk } from './fairness'
import {
  clearPasswordRecoveryDetection,
  consumePasswordRecoveryDetection,
  subscribePasswordRecovery,
  supabase,
  supabaseConfigured
} from './supabaseClient'
import { validatePassword } from './password'
import { WeatherCard } from './weather'
import { averageRatings } from './food'
import { GoodNewsCard } from './GoodNewsCard'
import { OccasionNotice } from './OccasionNotice'
import { SchoolModule } from './SchoolModule'
import { PetModule } from './PetModule'
import { JournalModule } from './JournalModule'
import { PetCharacter, PetEgg } from './PetCharacter'
import { loadPet, moodFor, statusLine, type PetState } from './pet'
import { berlinToday, countUpcomingSchoolEvents, formatSchoolCount } from './school'

type Member = { auth_user_id: string; name: string; role: 'admin' | 'reader'; active: boolean }
type Area = 'overview' | 'walks' | 'todos' | 'wishes' | 'food' | 'school' | 'pet' | 'journal'
const todoAssignees = ['Gero', 'Ivonne', 'Nick', 'Bob'] as const
type TodoAssignee = typeof todoAssignees[number]
const dueFilters=[{key:'today',label:'Heute',days:0},{key:'3d',label:'3 Tage',days:3},{key:'1w',label:'1 Woche',days:7},{key:'1m',label:'1 Monat',days:30},{key:'all',label:'Alles',days:null}] as const
type Todo = { id: string; title: string; description: string; assignee: TodoAssignee; due_date: string; status: 'open'|'done'|'archived' }
type Wish = { id: string; category: 'Geschenk'|'Film'|'Ausflug'|'Einkaufen'; wish: string; note: string; created_by: string; for_user_id?: string|null; archived_at: string|null }
type Dish = { id:string; name:string; description:string|null; created_by:string; created_at:string }
type DishRating = { dish_id:string; user_id:string; rating:number; rated_at:string }
type FoodSuggestion={id:string;suggestion_date:string;dish_name:string;reason:string;status:string}

const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date())
const dateMinus = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate()-days)
  return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(d)
}
const labels: Record<Participation,string> = {nick:'Nick',bob:'Bob',both:'Beide',none:'Keiner'}
const formatError=(x:unknown)=>x && typeof x==='object'&&'message'in x ? String((x as {message?:unknown}).message) : x instanceof Error ? x.message : 'Unbekannter Fehler'

export function App(){
  const [ready,setReady]=useState(false)
  const [loggedIn,setLoggedIn]=useState(false)
  const [email,setEmail]=useState('')
  const [password,setPassword]=useState('')
  const [error,setError]=useState('')
  const [recoveryMode,setRecoveryMode]=useState(false)
  const [recoveryPassword,setRecoveryPassword]=useState('')
  const [recoveryConfirmation,setRecoveryConfirmation]=useState('')
  const [showRecoveryPasswords,setShowRecoveryPasswords]=useState(false)
  const [recoverySuccess,setRecoverySuccess]=useState(false)
  const [recoverySaving,setRecoverySaving]=useState(false)
  const recoveryRef=useRef(false)
  const [member,setMember]=useState<Member|null>(null)
  const [userId,setUserId]=useState<string|null>(null)
  const [memberNames,setMemberNames]=useState<Record<string,string>>({})
  const [area,setArea]=useState<Area>('overview')
  const [toast,setToast]=useState('')
  const [walks,setWalks]=useState<Walk[]>([])
  const [startDate,setStartDate]=useState<string|null>(null)
  const [todos,setTodos]=useState<Todo[]>([])
  const [wishes,setWishes]=useState<Wish[]>([])
  const [dishes,setDishes]=useState<Dish[]>([])
  const [dishRatings,setDishRatings]=useState<DishRating[]>([])
  const [foodSuggestion,setFoodSuggestion]=useState<FoodSuggestion|null>(null)
  const [foodSuggestionNotice,setFoodSuggestionNotice]=useState('')
  const [schoolCount,setSchoolCount]=useState(0)
  const [petState,setPetState]=useState<PetState|null>(null)
  const [refreshing,setRefreshing]=useState(false)
  const [actionFeedback,setActionFeedback]=useState('')
  const [online,setOnline]=useState(navigator.onLine)
  const [newsRefreshToken,setNewsRefreshToken]=useState(0)

  useEffect(()=>{
    const updateOnline=()=>setOnline(navigator.onLine)
    window.addEventListener('online',updateOnline)
    window.addEventListener('offline',updateOnline)
    return()=>{
      window.removeEventListener('online',updateOnline)
      window.removeEventListener('offline',updateOnline)
    }
  },[])

  useEffect(()=>{
    if(!actionFeedback)return
    const timer=window.setTimeout(()=>setActionFeedback(''),2200)
    return()=>window.clearTimeout(timer)
  },[actionFeedback])

  useEffect(()=>{
    if(!toast)return
    const timer=window.setTimeout(()=>setToast(''),2600)
    return()=>window.clearTimeout(timer)
  },[toast])

  const loadData=async()=>{
    if(!supabase)return
    const [w,s,twi]=await Promise.all([
      supabase.from('evening_walks').select('walk_date, participation').order('walk_date',{ascending:false}),
      supabase.from('app_settings').select('fairness_start_date').single(),
      supabase.from('todos').select('id,title,description,assignee,due_date,status').neq('status','archived').order('due_date',{ascending:true})
    ])
    if(w.error)throw w.error
    if(s.error&&s.error.code!=='PGRST116')throw s.error
    setWalks((w.data??[]) as unknown as Walk[])
    setStartDate(s.data?.fairness_start_date??null)
    if(!twi.error)setTodos((twi.data??[]) as unknown as Todo[])
  }

  const loadWishes=async()=>{
    if(!supabase)return
    const {data,error:e}=await supabase.from('wishes').select('id,category,wish,note,created_by,for_user_id,archived_at').is('archived_at',null).order('created_at',{ascending:false})
    if(e)throw e
    setWishes((data??[]) as unknown as Wish[])
  }

  const loadPetSummary=async()=>{
    if(!supabase)return
    try{setPetState(await loadPet(supabase))}catch{setPetState(null)}
  }

  const loadSchool=async()=>{
    if(!supabase)return
    try{setSchoolCount(await countUpcomingSchoolEvents(supabase,berlinToday()))}catch{setSchoolCount(0)}
  }

  useEffect(()=>{
    if(area!=='overview'||!loggedIn)return
    void loadSchool()
    void loadPetSummary()
    const onVisible=()=>{if(document.visibilityState==='visible'){void loadSchool();void loadPetSummary()}}
    document.addEventListener('visibilitychange',onVisible)
    return()=>document.removeEventListener('visibilitychange',onVisible)
  },[area,loggedIn])

  const loadFood=async()=>{
    if(!supabase)return
    const berlinDate=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
    const [dishResult,ratingResult,suggestionResult,dismissalResult]=await Promise.all([
      supabase.from('dishes').select('id,name,description,created_by,created_at').order('name'),
      supabase.from('dish_ratings').select('dish_id,user_id,rating,rated_at'),
      supabase.from('food_suggestions').select('id,suggestion_date,dish_name,reason,status').eq('suggestion_date',berlinDate).eq('status','open').maybeSingle(),
      supabase.from('food_suggestion_dismissals').select('suggestion_id')
    ])
    if(dishResult.error)throw dishResult.error
    if(ratingResult.error)throw ratingResult.error
    setDishes((dishResult.data??[]) as Dish[])
    setDishRatings((ratingResult.data??[]) as DishRating[])
    if(suggestionResult.error||dismissalResult.error){
      setFoodSuggestion(null)
      setFoodSuggestionNotice('Essenstipp vorübergehend nicht verfügbar.')
    }else{
      const dismissedIds=new Set((dismissalResult.data??[]).map(d=>d.suggestion_id))
      const suggestion=suggestionResult.data
      setFoodSuggestion(suggestion && !dismissedIds.has(suggestion.id)?suggestion as FoodSuggestion:null)
      setFoodSuggestionNotice(suggestion?'':'Heute ist noch kein Essenstipp verfügbar.')
    }
  }

  useEffect(()=>{
    if(!supabase){setReady(true);return}
    const hashParams=new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const searchParams=new URLSearchParams(window.location.search)
    const recoveryInUrl = hashParams.get('type') === 'recovery' ||
      searchParams.get('type') === 'recovery' ||
      window.location.hash.includes('type=recovery')
    const authError=hashParams.get('error_description') ?? searchParams.get('error_description')
    if(authError){
      setError(authError.replace(/\+/g,' '))
    }
    if (recoveryInUrl || consumePasswordRecoveryDetection()) { recoveryRef.current=true; setRecoveryMode(true) }

    const unsubscribeRecovery = subscribePasswordRecovery((detected) => {
      if (!detected) return
      recoveryRef.current=true
      setRecoveryMode(true)
      setLoggedIn(false)
      setError('')
    })

    supabase.auth.getSession().then(({data,error:sessionError})=>{
      if (sessionError) setError(formatError(sessionError))
      if (recoveryInUrl && !data.session) setError('Der Recovery-Link ist ungültig oder abgelaufen.')
      if (!recoveryRef.current) setLoggedIn(Boolean(data.session))
    })
    const {data}=supabase.auth.onAuthStateChange((event,session)=>{
      if(event==='PASSWORD_RECOVERY'){
        recoveryRef.current=true
        setRecoveryMode(true)
        setLoggedIn(false)
        setError('')
        return
      }
      if(!recoveryRef.current && event !== 'SIGNED_OUT') setLoggedIn(Boolean(session))
      if(event==='SIGNED_OUT'){setLoggedIn(false);setUserId(null)}
    })
    setReady(true)
    return()=>{
      data.subscription.unsubscribe()
      unsubscribeRecovery()
    }
  },[])

  useEffect(()=>{
    if(!loggedIn||!supabase)return
    const client=supabase
    void (async()=>{
      try{
        const currentUserId=(await client.auth.getUser()).data.user?.id ?? null
        setUserId(currentUserId)
        const memberResult=await client.from('family_members').select('auth_user_id,name,role,active').eq('auth_user_id',currentUserId).single()
        if(memberResult.error)throw memberResult.error
        const {data}=memberResult
        setMember(data as Member)
        const membersResult=await client.from('family_members').select('auth_user_id,name')
        if(!membersResult.error) setMemberNames(Object.fromEntries((membersResult.data??[]).map(m=>[m.auth_user_id,m.name])))
        await loadData()
        await loadWishes()
        await loadFood()
      }catch(x){setError(formatError(x))}
    })()
  },[loggedIn])

  const login=async(event:FormEvent)=>{
    event.preventDefault();setError('')
    if(!supabase)return
    const {error:loginError}=await supabase.auth.signInWithPassword({email,password})
    if(loginError)setError('Anmeldung fehlgeschlagen.')
  }
  const logout=async()=>{await supabase?.auth.signOut();setMember(null)}

  const refreshAll=async()=>{
    if(refreshing)return
    setRefreshing(true)
    setNewsRefreshToken(value=>value+1)
    setActionFeedback('')
    try{
      await Promise.all([loadData(),loadWishes(),loadFood(),loadSchool()])
      setActionFeedback(navigator.onLine?'Aktualisiert':'Offline – letzte Daten angezeigt')
      setToast(navigator.onLine?'Daten aktualisiert':'Offline – letzte Daten angezeigt')
    }catch(x){
      setError(formatError(x))
      setActionFeedback('Aktualisierung fehlgeschlagen')
    }finally{
      setRefreshing(false)
    }
  }

  const goOverview=()=>{
    setArea('overview')
    setActionFeedback('Übersicht geöffnet')
    setToast('Übersicht geöffnet')
  }

  const saveRecoveryPassword=async(event:FormEvent)=>{
    event.preventDefault()
    if(!supabase)return
    const validationError=validatePassword(recoveryPassword,recoveryConfirmation)
    if(validationError){setError(validationError);return}
    setRecoverySaving(true)
    setError('')
    const {error:updateError}=await supabase.auth.updateUser({password:recoveryPassword})
    setRecoverySaving(false)
    if(updateError){setError(updateError.message);return}
    setRecoverySuccess(true)
    setRecoveryMode(false)
    recoveryRef.current=false
    clearPasswordRecoveryDetection()
    setLoggedIn(false)
    await supabase.auth.signOut()
  }

  if(!supabaseConfigured||!supabase)return <main className="app-shell"><section className="soft-card error-card">Öffentliche Supabase-Konfiguration fehlt.</section></main>
  if(!ready)return <main className="app-shell loading">Lade Sitzung…</main>
  if(recoveryMode||recoverySuccess)return <main className="app-shell login-shell">
    <div className="brand-lockup"><img src={`${import.meta.env.BASE_URL}4Pfamily_logo.png`} alt="4Pfamily"/></div>
    <form className="login-card" onSubmit={saveRecoveryPassword}>
      <p className="eyebrow">Passwort zurücksetzen</p>
      {recoverySuccess ? <>
        <h1>Geschafft!</h1>
        <p className="success-message">Das Passwort wurde gespeichert. Bitte melde dich anschließend erneut an.</p>
        <button type="button" className="primary-button" onClick={()=>{setRecoverySuccess(false);window.location.assign(`${import.meta.env.BASE_URL}`)}}>Zur Anmeldung</button>
      </> : <>
        <h1>Neues Passwort</h1>
        <label>Neues Passwort
          <div className="password-field">
            <input type={showRecoveryPasswords?'text':'password'} value={recoveryPassword} onChange={e=>setRecoveryPassword(e.target.value)} required minLength={8} autoComplete="new-password"/>
          </div>
        </label>
        <label>Passwort bestätigen
          <div className="password-field">
            <input type={showRecoveryPasswords?'text':'password'} value={recoveryConfirmation} onChange={e=>setRecoveryConfirmation(e.target.value)} required minLength={8} autoComplete="new-password"/>
          </div>
        </label>
        <button type="button" className="show-password" onClick={()=>setShowRecoveryPasswords(v=>!v)}>{showRecoveryPasswords?'Passwörter verbergen':'Passwörter anzeigen'}</button>
        {error&&<p className="inline-error">{error}</p>}
        <button className="primary-button" disabled={recoverySaving}>{recoverySaving?'Wird gespeichert…':'Speichern'}</button>
      </>}
    </form>
  </main>
  if(!loggedIn)return <main className="app-shell login-shell"><div className="brand-lockup"><img src={`${import.meta.env.BASE_URL}4Pfamily_logo.png`} alt="4Pfamily"/></div><form className="login-card" onSubmit={login}><p className="eyebrow">Willkommen zurück</p><h1>Moin!</h1><label>E-Mail<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label><label>Passwort<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required/></label>{error&&<p className="inline-error">{error}</p>}<button className="primary-button">Anmelden</button></form></main>

  return <main className="app-shell">
    <header className="app-header">
      <button className="brand-home" onClick={goOverview} aria-label="Zur Übersicht">
        <img src={`${import.meta.env.BASE_URL}4Pfamily_logo.png`} alt="4Pfamily"/>
      </button>
      <div className="current-user">{member?.name ?? ''}</div>
      <div className="header-actions">
        <button className={`refresh-global ${refreshing?'refreshing':''}`} onClick={()=>void refreshAll()} aria-label="Aktualisieren" disabled={refreshing}>↻</button>
      </div>
    </header>
    {!online&&<div className="offline-banner" role="status">Offline – letzte Daten werden angezeigt.</div>}
    {(actionFeedback||toast)&&<div className="action-feedback" role="status">{toast||actionFeedback}</div>}
    {error&&<p className="inline-error app-error">{error}</p>}
    {area==='overview'&&<Overview setArea={setArea} walks={walks} startDate={startDate} todos={todos} wishes={wishes} dishes={dishes} member={member} userId={userId} schoolCount={schoolCount} petState={petState} newsRefreshToken={newsRefreshToken} online={online}/>}
    {area==='walks'&&<WalkArea walks={walks} startDate={startDate} member={member} reload={loadData} setError={setError}/>}
    {area==='todos'&&<Todos todos={todos} member={member} reload={loadData} setError={setError}/>}
    {area==='wishes'&&<Wishes wishes={wishes} member={member} userId={userId} memberNames={memberNames} reload={loadWishes} setError={setError}/>}
    {area==='food'&&<Food dishes={dishes} ratings={dishRatings} suggestion={foodSuggestion} suggestionNotice={foodSuggestionNotice} member={member} userId={userId} memberNames={memberNames} reload={loadFood} setError={setError}/>}
    {area==='journal'&&<JournalModule isAdmin={member?.role==='admin'}/>}
    {area==='pet'&&<PetModule member={member} notify={setToast} onState={setPetState}/>}
    {area==='school'&&<SchoolModule member={member} userId={userId} notify={setToast} onChanged={()=>void loadSchool()}/>}
    <nav className="bottom-nav">
      <button className={area==='overview'?'active':''} onClick={goOverview} aria-label="Übersicht">⌂<span>Übersicht</span></button>
      <button className={area==='walks'?'active':''} onClick={()=>setArea('walks')} aria-label="Hunderunde">🐾<span>Hunderunde</span></button>
      <button className={area==='todos'?'active':''} onClick={()=>setArea('todos')} aria-label="To Do">✓<span>To Do</span></button>
      <button className={area==='wishes'?'active':''} onClick={()=>setArea('wishes')} aria-label="Wünsche">★<span>Wünsche</span></button>
      <button className={area==='food'?'active':''} onClick={()=>setArea('food')} aria-label="Essen">🍽<span>Essen</span></button>
            <button className={area==='school'?'active':''} onClick={()=>setArea('school')} aria-label="Schule">🎓<span>Schule</span></button>
    </nav>
  </main>
}

function Overview({setArea,walks,startDate,todos,wishes,dishes,member,userId,schoolCount,petState,newsRefreshToken,online}:{setArea:(a:Area)=>void;walks:Walk[];startDate:string|null;todos:Todo[];wishes:Wish[];dishes:Dish[];member:Member|null;userId:string|null;schoolCount:number;petState:PetState|null;newsRefreshToken:number;online:boolean}){
  const rec=recommendation(walks,startDate)
 const pet=statusLine(petState)
  const openTodos=todos.filter(todo=>todo.status==='open'&&(member?.role==='admin'||todo.assignee===member?.name))
  const activeWishes=wishes.filter(wish=>!wish.archived_at)
  return <section className="overview"><p className="page-kicker">Übersicht</p><h1>Was steht an?</h1>
    <OccasionNotice key={userId ?? 'no-user'} userId={userId} name={member?.name ?? ''} refreshToken={newsRefreshToken} online={online}/>
    <div className="area-grid">
    <button className="area-card" onClick={()=>setArea('walks')}><span aria-hidden="true">🐾</span><div className="area-card-copy"><strong>Hunderunde</strong><small>{rec.result==='?'?'Gleichstand':'Wer ist dran?'}</small></div><b className="area-status">{rec.result==='?'?'–':`${rec.result} dran`}</b></button>
    <button className="area-card" onClick={()=>setArea('todos')}><span aria-hidden="true">✓</span><div className="area-card-copy"><strong>To Do</strong><small>Aufgaben</small></div><b className="area-status">{openTodos.length} offen</b></button>
    <button className="area-card" onClick={()=>setArea('wishes')}><span aria-hidden="true">★</span><div className="area-card-copy"><strong>Wünsche</strong><small>Familienliste</small></div><b className="area-status">{activeWishes.length} aktiv</b></button>
    <button className="area-card" onClick={()=>setArea('food')}><span aria-hidden="true">🍽</span><div className="area-card-copy"><strong>Essen</strong><small>Gemeinsam bewerten</small></div><b className="area-status">{dishes.length} insgesamt</b></button>
    <button className="area-card" onClick={()=>setArea('school')}><span aria-hidden="true">🎓</span><div className="area-card-copy"><strong>Schule</strong><small>Arbeiten &amp; Tests</small></div><b className="area-status">{formatSchoolCount(schoolCount)}</b></button>
  {member?.role==='admin'&&<button className="area-card" onClick={()=>setArea('journal')}><span aria-hidden="true">📖</span><div className="area-card-copy"><strong>Journal</strong><small>Was ist passiert?</small></div><b className="area-status">Protokoll</b></button>}`n  <button className="area-card pet-card" onClick={()=>setArea('pet')}><span className="pet-card-art" aria-hidden="true">{petState?.pet?<PetCharacter stage={petState.pet.stage} mood={moodFor(petState.pet)} personality={petState.pet} size={64}/>:<PetEgg size={64}/>}</span><div className="area-card-copy"><strong>4P Pet</strong><small>{pet.title}</small></div><b className="area-status">{pet.hint}</b></button>
  </div><GoodNewsCard key={userId ?? 'no-user'} userId={userId} refreshToken={newsRefreshToken} online={online}/></section>
}

function WalkArea({walks,startDate,member,reload,setError}:{walks:Walk[];startDate:string|null;member:Member|null;reload:()=>Promise<void>;setError:(s:string)=>void}){
  const [selected,setSelected]=useState(today())
  const [participation,setParticipation]=useState<Participation|null>(null)
  const [saving,setSaving]=useState(false)
  const [saveFeedback,setSaveFeedback]=useState<{kind:'success'|'error';text:string}|null>(null)
  useEffect(()=>setParticipation(walks.find(w=>w.walk_date===selected)?.participation??null),[walks,selected])
  useEffect(()=>{
    if(!saveFeedback)return
    const timer=window.setTimeout(()=>setSaveFeedback(null),2600)
    return()=>window.clearTimeout(timer)
  },[saveFeedback])
  const rec=recommendation(walks,startDate)
  const percent=rec.nick+rec.bob===0?50:rec.nick/(rec.nick+rec.bob)*100
  const existing=walks.find(w=>w.walk_date===selected)
  const dates=useMemo(()=>{
    const now=new Date(`${today()}T12:00:00`)
    const monday=new Date(now)
    monday.setDate(now.getDate()-((now.getDay()+6)%7)-14)
    return Array.from({length:21},(_,i)=>{
      const d=new Date(monday);d.setDate(monday.getDate()+i)
      return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(d)
    })
  },[])
  return <div className="module">
    <p className="page-kicker">Hunderunde</p>
    <WeatherCard />
    <section className="hero"><p className="eyebrow">Wer ist dran?</p><h1>{rec.result==='?'?'Gleichstand':`${rec.result} ist dran`}</h1><p>{rec.reason}</p></section>
    <section className="stats-card soft-card"><div className="stat-columns"><div><span className="color-dot nick"/><strong>{rec.nick}</strong><small>Nick</small></div><div><span className="color-dot bob"/><strong>{rec.bob}</strong><small>Bob</small></div></div><div className="split-bar"><span className="nick-bar" style={{width:`${percent}%`}}/><span className="bob-bar" style={{width:`${100-percent}%`}}/></div></section>
    {member?.role==='admin'&&<section className="today-card soft-card">
      <div className="today-heading"><div><p className="eyebrow">{selected===today()?'Heute':selected}</p><h2>{new Date(`${selected}T12:00:00`).toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long'})}</h2></div>{existing&&<span className="saved-pill">Gespeichert</span>}</div>
      {saveFeedback&&<div className={`save-feedback ${saveFeedback.kind}`} role="status"><span aria-hidden="true">{saveFeedback.kind==='success'?'✓':'!'}</span>{saveFeedback.text}</div>}
      <form onSubmit={async e=>{
        e.preventDefault();if(!participation||!supabase)return
        setSaving(true);setSaveFeedback(null)
        const {error}=await supabase.from('evening_walks').upsert({walk_date:selected,participation},{onConflict:'walk_date'})
        setSaving(false)
        if(error){setError(formatError(error));setSaveFeedback({kind:'error',text:'Speichern fehlgeschlagen'})}
        else{await reload();setSaveFeedback({kind:'success',text:existing?'Eintrag aktualisiert':'Eintrag gespeichert'})}
      }}>
        <div className="choices">{(['nick','bob','both','none'] as Participation[]).map(c=><button type="button" key={c} className={`choice choice-${c} ${participation===c?'selected':''}`} onClick={()=>{setParticipation(c);setSaveFeedback(null)}}>{c==='both'?'Beide':c==='none'?'Keiner':labels[c]}</button>)}</div>
        <div className="today-actions"><button className="primary-button" disabled={!participation||saving}>{saving?'Speichert…':existing?'Aktualisieren':'Speichern'}</button>{existing&&<button type="button" className="delete-button" disabled={saving} onClick={async()=>{
          if(!supabase||!confirm('Eintrag wirklich löschen?'))return
          setSaving(true);setSaveFeedback(null)
          const {error}=await supabase.from('evening_walks').delete().eq('walk_date',selected)
          setSaving(false)
          if(error){setError(formatError(error));setSaveFeedback({kind:'error',text:'Löschen fehlgeschlagen'})}
          else{setParticipation(null);await reload();setSaveFeedback({kind:'success',text:'Eintrag gelöscht'})}
        }}>Löschen</button>}</div>
      </form>
    </section>}
    <section className="history-section"><div className="section-heading"><h2>Letzte Tage</h2></div><div className="weekday-row">{['Mo','Di','Mi','Do','Fr','Sa','So'].map(w=><span key={w}>{w}</span>)}</div><div className="day-grid">{dates.map(date=>{const d=new Date(`${date}T12:00:00`);const w=walks.find(x=>x.walk_date===date);return <button type="button" className={`day-cell ${date===selected?'active':''}`} key={date} onClick={()=>setSelected(date)}>{w?<ParticipationMark participation={w.participation}/>:<span className="missing-mark">×</span>}<small>{d.getDate()}</small></button>})}</div></section>
  </div>
}

function ParticipationMark({participation}:{participation:Participation}){return <span className={`participation-mark participation-${participation}`} aria-label={labels[participation]} />}

function Todos({todos,member,reload,setError}:{todos:Todo[];member:Member|null;reload:()=>Promise<void>;setError:(s:string)=>void}){
  const [open,setOpen]=useState(false)
  const [title,setTitle]=useState(''),[description,setDescription]=useState(''),[assignee,setAssignee]=useState<''|TodoAssignee>(''),[due,setDue]=useState(today())
  const [assignees,setAssignees]=useState<TodoAssignee[]>([])
  const [personFilter,setPersonFilter]=useState<'Alle'|TodoAssignee>('Alle')
  const [dueFilter,setDueFilter]=useState<typeof dueFilters[number]['key']>('all')
  const [search,setSearch]=useState('')
  const [editingTodoId,setEditingTodoId]=useState<string|null>(null)
  const create=async(e:FormEvent)=>{
    e.preventDefault();if(!supabase)return
    if(editingTodoId&&!assignee)return
    if(!editingTodoId&&assignees.length===0)return
    if(editingTodoId){
      const {error}=await supabase.rpc('edit_todo',{
        p_todo_id:editingTodoId,p_title:title,p_description:description,p_assignee:assignee,p_due_date:due
      })
      if(error)setError(formatError(error))
      else{
        await reload()
        setOpen(false);setEditingTodoId(null);setTitle('');setDescription('');setAssignee('');setAssignees([])
      }
      return
    }
    const user=(await supabase.auth.getUser()).data.user?.id
    const {error}=await supabase.from('todos').insert(assignees.map(name=>({title,description,assignee:name,due_date:due,status:'open',created_by:user})))
    if(error)setError(formatError(error));else{setOpen(false);setTitle('');setDescription('');setAssignee('');setAssignees([]);await reload()}
  }
  const startTodoEdit=(todo:Todo)=>{
    if(member?.role!=='admin')return
    setEditingTodoId(todo.id);setTitle(todo.title);setDescription(todo.description);setAssignee(todo.assignee);setDue(todo.due_date);setOpen(true)
  }
  const closeTodoForm=()=>{
    setOpen(false);setEditingTodoId(null);setTitle('');setDescription('');setAssignee('');setAssignees([])
  }
  const updateStatus=async(todo:Todo,status:'open'|'done'|'archived')=>{
    if(!supabase)return
    const {error}=await supabase.from('todos').update({status}).eq('id',todo.id)
    if(error)setError(formatError(error));else await reload()
  }
  const visibleTodos=todos.filter(t=>t.status!=='archived'&&(member?.role==='admin'||t.assignee===member?.name)).sort((a,b)=>a.due_date.localeCompare(b.due_date))
  const openTodos=visibleTodos.filter(todo=>todo.status==='open')
  const dueLimit=dueFilters.find(f=>f.key===dueFilter)?.days??null
  const searchedTodos=visibleTodos.filter(todo=>(personFilter==='Alle'||todo.assignee===personFilter)&&(dueLimit===null||todo.due_date<=dateMinus(today(),-dueLimit))&&
    `${todo.title} ${todo.description} ${todo.assignee}`.toLocaleLowerCase().includes(search.toLocaleLowerCase())
  )
  const activeSearchTodos=searchedTodos.filter(todo=>todo.status!=='done')
  const doneSearchTodos=searchedTodos.filter(todo=>todo.status==='done')
  const dueLabel=(dueDate:string)=>{
    if(dueDate<today())return 'Überfällig'
    if(dueDate===today())return 'Heute'
    if(dueDate===dateMinus(today(),-1))return 'Morgen'
    if(dueDate<=dateMinus(today(),-7))return 'Diese Woche'
    return 'Später'
  }
  const groups=['Überfällig','Heute','Morgen','Diese Woche','Später'].map(label=>({label,todos:activeSearchTodos.filter(todo=>dueLabel(todo.due_date)===label)})).filter(group=>group.todos.length)
  return <section className="module"><div className="module-heading"><div><p className="page-kicker">To Do</p><h1>To Do</h1></div>{member?.role==='admin'&&<button className="round-action" onClick={()=>{if(open)closeTodoForm();else{setEditingTodoId(null);setOpen(true)}}} aria-label="To Do hinzufügen">＋</button>}</div>
    {open&&<form className="composer soft-card" onSubmit={create}><input placeholder="To Do" value={title} onChange={e=>setTitle(e.target.value)} required/><textarea placeholder="Beschreibung" value={description} onChange={e=>setDescription(e.target.value)}/><div className="form-row">{editingTodoId?<label>Für<select aria-label="Für" value={assignee} onChange={e=>setAssignee(todoAssignees.find(name=>name===e.target.value)??'')} required><option value="">Bitte wählen</option>{todoAssignees.map(name=><option key={name} value={name}>{name}</option>)}</select></label>:<div role="group" aria-label="Für"><small>Für (mehrere möglich)</small><div className="assignee-picks">{todoAssignees.map(name=><button type="button" key={name} aria-pressed={assignees.includes(name)} className={`filter-chip ${assignees.includes(name)?'active':''}`} onClick={()=>setAssignees(list=>list.includes(name)?list.filter(n=>n!==name):[...list,name])}>{name}</button>)}</div></div>}<label>Bis<input type="date" value={due} onChange={e=>setDue(e.target.value)} required/></label></div><p className="todo-privacy-note">Kinder sehen nur ihre eigenen Aufgaben.</p><button className="primary-button" disabled={editingTodoId?!assignee:assignees.length===0}>{editingTodoId?'Aktualisieren':assignees.length>1?`Für ${assignees.length} Personen hinzufügen`:'Hinzufügen'}</button>{editingTodoId&&<button type="button" className="secondary-button" onClick={closeTodoForm}>Abbrechen</button>}</form>}
    {member?.role==='admin'&&<div className="todo-filters"><p className="filter-label">Person</p>{(['Alle',...todoAssignees] as const).map(name=><button type="button" key={name} className={`filter-chip ${personFilter===name?'active':''}`} onClick={()=>setPersonFilter(name)}>{name}</button>)}<p className="filter-label">Fällig</p>{dueFilters.map(f=><button type="button" key={f.key} className={`filter-chip ${dueFilter===f.key?'active':''}`} onClick={()=>setDueFilter(f.key)}>{f.label}</button>)}</div>}`n    <label className="module-search"><span aria-hidden="true">⌕</span><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="To Dos suchen"/>{search&&<button type="button" onClick={()=>setSearch('')} aria-label="Suche löschen">×</button>}</label>
    {member?.role!=='admin'&&openTodos.length===0
      ? <div className="todo-empty"><span aria-hidden="true">🎉</span><strong>Juhu!</strong><p>Alle offenen To Do erledigt.<br/>Nichts zu tun aktuell.</p></div>
      : <>
          {groups.map(group=><div className="todo-group" key={group.label}><h2>{group.label}</h2><div className="list">{group.todos.map(todo=><article className={`todo-card ${todo.status}`} key={todo.id} onClick={()=>startTodoEdit(todo)}><button className="check" onClick={(event)=>{event.stopPropagation();updateStatus(todo,todo.status==='done'&&(member?.role==='admin')?'open':todo.status==='done'?'done':'done')}} aria-label={todo.status==='done'&&(member?.role==='admin')?'Wieder öffnen':'Erledigt'}>{todo.status==='done'?'✓':''}</button><div><strong>{todo.title}</strong>{todo.description&&<p>{todo.description}</p>}<small>{todo.assignee} · bis {new Date(`${todo.due_date}T12:00:00`).toLocaleDateString('de-DE')}</small></div>{member?.role==='admin'&&<button className="archive" onClick={(event)=>{event.stopPropagation();updateStatus(todo,'archived')}} aria-label="Archivieren">⌫</button>}</article>)}</div></div>)}
          {doneSearchTodos.length>0&&<details className="done-todos"><summary>{doneSearchTodos.length} erledigt</summary><div className="list">{doneSearchTodos.map(todo=><article className="todo-card done" key={todo.id} onClick={()=>startTodoEdit(todo)}><button className="check" onClick={(event)=>{event.stopPropagation();updateStatus(todo,'open')}} aria-label="Wieder öffnen">✓</button><div><strong>{todo.title}</strong><small>{todo.assignee} · bis {new Date(`${todo.due_date}T12:00:00`).toLocaleDateString('de-DE')}</small></div></article>)}</div></details>}
        </>}
  </section>
}

function Food({dishes,ratings,suggestion,suggestionNotice,member,userId,memberNames,reload,setError}:{dishes:Dish[];ratings:DishRating[];suggestion:FoodSuggestion|null;suggestionNotice:string;member:Member|null;userId:string|null;memberNames:Record<string,string>;reload:()=>Promise<void>;setError:(s:string)=>void}){
  const [selected,setSelected]=useState<string|null>(null)
  const [creating,setCreating]=useState(false)
  const [name,setName]=useState('')
  const [description,setDescription]=useState('')
  const [sort,setSort]=useState<'Bewertung'|'Name'|'Anzahl Bewertungen'|'Datum'|'Meine Bewertung'>('Bewertung')
  const [sortDirection,setSortDirection]=useState<'asc'|'desc'>('desc')
  const [unratedOnly,setUnratedOnly]=useState(false)
  const [nameFilter,setNameFilter]=useState('')
  const [editingDish,setEditingDish]=useState(false)
  const [editName,setEditName]=useState('')
  const [editDescription,setEditDescription]=useState('')
  const current=dishes.find(d=>d.id===selected)
  const dishRatings=(dishId:string)=>ratings.filter(r=>r.dish_id===dishId)
  const average=(dishId:string)=>averageRatings(dishRatings(dishId))
  const sorted=[...dishes]
    .filter(dish=>dish.name.toLocaleLowerCase('de').includes(nameFilter.trim().toLocaleLowerCase('de')))
    .filter(dish=>{
      const ownRating=ratings.some(r=>r.dish_id===dish.id&&r.user_id===userId)
      if(unratedOnly&&!ownRating)return true
      return !unratedOnly
    })
    .sort((a,b)=>{
      let comparison=0
      if(sort==='Name') comparison=a.name.localeCompare(b.name,'de')
      else if(sort==='Anzahl Bewertungen') comparison=dishRatings(a.id).length-dishRatings(b.id).length
      else if(sort==='Datum') comparison=new Date(a.created_at).getTime()-new Date(b.created_at).getTime()
      else if(sort==='Meine Bewertung'){
        const aOwn=dishRatings(a.id).find(r=>r.user_id===userId)?.rating
        const bOwn=dishRatings(b.id).find(r=>r.user_id===userId)?.rating
        comparison=(aOwn??-1)-(bOwn??-1)
        if(aOwn===undefined&&bOwn!==undefined) comparison=-1
        if(aOwn!==undefined&&bOwn===undefined) comparison=1
      }
      else comparison=(average(a.id)??-1)-(average(b.id)??-1)
      if(comparison===0) comparison=a.name.localeCompare(b.name,'de')
      return sortDirection==='asc'?comparison:-comparison
    })
  const submitDish=async(e:FormEvent)=>{
    e.preventDefault();if(!supabase)return
    const user=(await supabase.auth.getUser()).data.user?.id
    const {data,error}=await supabase.from('dishes').insert({name,description,created_by:user}).select('id').single()
    if(error)setError(formatError(error))
    else{setCreating(false);setName('');setDescription('');await reload();setSelected(data.id)}
  }
  const setRating=async(dishId:string,rating:number)=>{
    if(!supabase||!userId)return
    const {error}=await supabase.from('dish_ratings').upsert({dish_id:dishId,user_id:userId,rating,rated_at:new Date().toISOString()},{onConflict:'dish_id,user_id'})
    if(error)setError(formatError(error))
    else await reload()
  }
  const deleteDish=async(dish:Dish)=>{
    if(!supabase||member?.role!=='admin'||!confirm(`${dish.name} löschen?`))return
    const {error}=await supabase.from('dishes').delete().eq('id',dish.id)
    if(error)setError(formatError(error));else{setSelected(null);await reload()}
  }
  const updateDish=async(e:FormEvent)=>{
    e.preventDefault();if(!supabase||!current)return
    const {error}=await supabase.from('dishes').update({name:editName,description:editDescription}).eq('id',current.id)
    if(error)setError(formatError(error))
    else{setEditingDish(false);await reload();setSelected(current.id)}
  }
  const dismissSuggestion=async()=>{
    if(!supabase||!suggestion||!userId)return
    const {error}=await supabase.from('food_suggestion_dismissals').insert({suggestion_id:suggestion.id,user_id:userId})
    if(error)setError(formatError(error))
    else await reload()
  }
  const acceptSuggestion=async()=>{
    if(!supabase||!suggestion)return
    const {error}=await supabase.rpc('accept_food_suggestion',{p_suggestion_id:suggestion.id})
    if(error)setError(formatError(error))
    else await reload()
  }
  return <section className="module">
    <div className="module-heading"><div><p className="page-kicker">Essen</p><h1>Gerichte</h1></div><button className="round-action" onClick={()=>setCreating(v=>!v)} aria-label="Gericht hinzufügen">＋</button></div>
    {suggestion&&!selected&&<section className="food-suggestion">
      <p>✨ Unser Essenstipp des Tages</p><h2>{suggestion.dish_name}</h2><small>{suggestion.reason}</small>
      <div><button className="primary-button" onClick={()=>void acceptSuggestion()}>Hinzufügen</button><button className="secondary-button" onClick={()=>void dismissSuggestion()}>Nicht interessant</button></div>
    </section>}
    {!selected&&suggestionNotice&&<p className="food-suggestion-notice">{suggestionNotice}</p>}
    {creating&&<form className="composer soft-card" onSubmit={submitDish}><input placeholder="Gericht" value={name} onChange={e=>setName(e.target.value)} required/><textarea placeholder="Notiz" value={description} onChange={e=>setDescription(e.target.value)}/><button className="primary-button">Hinzufügen</button></form>}
    {!current&&<div className="food-toolbar">
      <label><span>Sortieren</span><select value={sort} onChange={e=>setSort(e.target.value as 'Bewertung'|'Name'|'Anzahl Bewertungen'|'Datum'|'Meine Bewertung')}><option>Bewertung</option><option>Name</option><option>Anzahl Bewertungen</option><option>Datum</option><option>Meine Bewertung</option></select></label>
      <button className="sort-direction" onClick={()=>setSortDirection(d=>d==='asc'?'desc':'asc')} aria-label="Sortierreihenfolge umkehren">{sortDirection==='desc'?'↓':'↑'}</button>
      <div className="dish-filter-row">
        <label className="dish-name-filter"><span>Gericht suchen</span><input value={nameFilter} onChange={e=>setNameFilter(e.target.value)} placeholder="Name eingeben" /></label>
        <label className="unrated-filter"><input type="checkbox" checked={unratedOnly} onChange={e=>setUnratedOnly(e.target.checked)} /><span>Von mir noch nicht bewertet</span></label>
      </div>
    </div>}
    {current?<div className="dish-detail soft-card">
      <button className="back-button" onClick={()=>setSelected(null)}>‹ Übersicht</button><h2>{current.name}</h2>{current.description&&<p>{current.description}</p>}
      {member?.role==='admin'&&<div className="dish-admin-actions"><button onClick={()=>{setEditingDish(true);setEditName(current.name);setEditDescription(current.description??'')}}>Bearbeiten</button><button className="archive" onClick={()=>deleteDish(current)}>Löschen</button></div>}
      {editingDish&&<form className="composer" onSubmit={updateDish}><input value={editName} onChange={e=>setEditName(e.target.value)} required/><textarea value={editDescription} onChange={e=>setEditDescription(e.target.value)}/><button className="primary-button">Aktualisieren</button></form>}
      <DishSummary ratings={dishRatings(current.id)} />
      <div className="individual-ratings">{Object.entries(memberNames).map(([id,name])=>{const found=dishRatings(current.id).find(r=>r.user_id===id);return <div key={id}><span>{name}</span><strong>{found?`${found.rating}/5`:'–'}</strong></div>})}</div>
      <h3>Meine Bewertung</h3><div className="star-picker">{[0,1,2,3,4,5].map(r=><button key={r} className={dishRatings(current.id).find(x=>x.user_id===userId)?.rating===r?'active':''} onClick={()=>setRating(current.id,r)} aria-label={r===0?'0 Sterne':`${r} Sterne`}>{r===0?'0':'★'.repeat(r)}</button>)}</div>
    </div>:<div className="dish-list">{sorted.map(dish=>{
      const avg=average(dish.id),count=dishRatings(dish.id).length
      const ownRating=dishRatings(dish.id).find(r=>r.user_id===userId)?.rating
      const ratingClass=avg===null?'none':avg>=4?'good':avg>=3?'medium':'poor'
      const isNew=(Date.now()-new Date(dish.created_at).getTime())<=7*24*60*60*1000
      return <button className="dish-row" key={dish.id} onClick={()=>setSelected(dish.id)}>
        <span className="dish-name">{dish.name}{isNew&&<em className="new-badge">Neu</em>}</span>
        <span className={`dish-rating ${ratingClass}`}>{avg===null?<><b>–</b><small>Ich: {ownRating===undefined?'–':ownRating+'★'} · {count} Insg.</small></>:<><b>{avg.toFixed(1)} ★</b><small>Ich: {ownRating===undefined?'–':ownRating+'★'} · {count} Insg.</small></>}</span>
      </button>
    })}</div>}
  </section>
}

function DishSummary({ratings}:{ratings:DishRating[]}){
  const avg=averageRatings(ratings)
  return <div className="dish-summary">{avg===null?'Noch keine Bewertungen':<><strong>{avg.toFixed(1)} ★</strong><small>aus {ratings.length} Bewertungen</small></>}</div>
}

function Wishes({wishes,member,userId,memberNames,reload,setError}:{wishes:Wish[];member:Member|null;userId:string|null;memberNames:Record<string,string>;reload:()=>Promise<void>;setError:(s:string)=>void}){
  const [open,setOpen]=useState(false),[category,setCategory]=useState<'Geschenk'|'Film'|'Ausflug'|'Einkaufen'>('Geschenk'),[wish,setWish]=useState(''),[note,setNote]=useState(''),[filter,setFilter]=useState('Alle'),[fromFilter,setFromFilter]=useState('Alle')
  const [forUserId,setForUserId]=useState('')
  const [search,setSearch]=useState('')
  const [editingWishId,setEditingWishId]=useState<string|null>(null)
  useEffect(()=>{if(open&&!editingWishId)setCategory(filter==='Alle'?'Geschenk':filter as 'Geschenk'|'Film'|'Ausflug'|'Einkaufen')},[open,filter,editingWishId])
  const icons={Geschenk:'🎁',Film:'🎬',Ausflug:'🧭',Einkaufen:'🛒'}
  const create=async(e:FormEvent)=>{
    e.preventDefault();if(!supabase)return
    const user=(await supabase.auth.getUser()).data.user?.id
    if(member?.role==='admin'&&!forUserId){setError('Bitte einen Benutzer auswählen.');return}
    const targetId=member?.role==='admin' ? forUserId : user
    if(editingWishId){
      const {error}=await supabase.rpc('edit_wish',{
        p_wish_id:editingWishId,p_category:category,p_wish:wish,p_note:note,p_for_user_id:targetId
      })
      if(error)setError(formatError(error))
      else{
        await reload()
        setOpen(false);setEditingWishId(null);setWish('');setNote('');setForUserId('')
      }
      return
    }
    const {error}=await supabase.from('wishes').insert({category,wish,note,created_by:user,for_user_id:targetId})
    if(error)setError(formatError(error));else{setOpen(false);setWish('');setNote('');setForUserId('');await reload()}
  }
  const startWishEdit=(w:Wish)=>{
    if(member?.role!=='admin')return
    setEditingWishId(w.id);setCategory(w.category);setWish(w.wish);setNote(w.note);setForUserId(w.for_user_id??'');setOpen(true)
  }
  const closeWishForm=()=>{
    setOpen(false);setEditingWishId(null);setWish('');setNote('');setForUserId('')
  }
  const archive=async(w:Wish)=>{
    if(!supabase||!confirm('Wunsch archivieren?'))return
    const {error}=await supabase.from('wishes').update({archived_at:new Date().toISOString()}).eq('id',w.id)
    if(error)setError(formatError(error));else await reload()
  }
  const visible=wishes.filter(w=>(filter==='Alle'||w.category===filter)&&(fromFilter==='Alle'||memberNames[w.created_by]===fromFilter)&&`${w.wish} ${w.note} ${w.category}`.toLocaleLowerCase().includes(search.toLocaleLowerCase()))
  return <section className="module"><div className="module-heading"><div><p className="page-kicker">Wünsche</p><h1>Wünsche</h1></div><button className="round-action" onClick={()=>{if(open)closeWishForm();else{setEditingWishId(null);setOpen(true)}}} aria-label="Wunsch hinzufügen">＋</button></div>
    <div className="category-filter">{['Alle','Geschenk','Film','Ausflug','Einkaufen'].map(c=><button key={c} className={filter===c?'active':''} onClick={()=>setFilter(c)}>{c==='Alle'?'Alle':icons[c as keyof typeof icons]}<span>{c}</span></button>)}</div>
    <label className="from-filter">Von <select value={fromFilter} onChange={e=>setFromFilter(e.target.value)}><option>Alle</option>{Object.values(memberNames).map(name=><option key={name}>{name}</option>)}</select>{fromFilter!=='Alle'&&<button type="button" onClick={()=>setFromFilter('Alle')}>Zurücksetzen</button>}</label>
    <label className="module-search"><span aria-hidden="true">⌕</span><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Wünsche suchen"/>{search&&<button type="button" onClick={()=>setSearch('')} aria-label="Suche löschen">×</button>}</label>
    {open&&<form className="composer soft-card" onSubmit={create}>
      {member?.role==='admin'
        ? <label>Für<select value={forUserId} onChange={e=>setForUserId(e.target.value)} required><option value="">Bitte wählen</option>{Object.entries(memberNames).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
        : <label>Für<input value={userId ? memberNames[userId] ?? '' : ''} readOnly /></label>}
      <select aria-label="Kategorie" value={category} onChange={e=>setCategory(e.target.value as typeof category)}><option>Geschenk</option><option>Film</option><option>Ausflug</option><option>Einkaufen</option></select>
      <input placeholder="Wunsch" value={wish} onChange={e=>setWish(e.target.value)} required/>
      <textarea placeholder="Hinweis" value={note} onChange={e=>setNote(e.target.value)}/>
      <button className="primary-button" disabled={member?.role==='admin'&&!forUserId}>{editingWishId?'Aktualisieren':'Hinzufügen'}</button>
      {editingWishId&&<button type="button" className="secondary-button" onClick={closeWishForm}>Abbrechen</button>}
    </form>}
    {visible.length===0
      ? <div className="todo-empty"><span aria-hidden="true">☆</span><strong>Keine Wünsche gefunden</strong><p>Anderer Filter oder neuer Wunsch.</p></div>
      : <div className="wish-list">{visible.map(w=>{const mine=w.created_by===userId;return <article className="wish-card" key={w.id} onClick={()=>startWishEdit(w)}><div className={`wish-icon ${w.category}`}><span>{icons[w.category]}</span></div><div><strong>{w.wish}</strong><p><span>Für {memberNames[w.for_user_id??'']??'Familie'}</span> · <span>Von {memberNames[w.created_by]??'Familie'}</span></p><small>{w.category}{w.note&&` · ${w.note}`}</small></div>{(member?.role==='admin'||mine)&&<button className="archive" onClick={(event)=>{event.stopPropagation();void archive(w)}} aria-label="Archivieren">⌫</button>}</article>})}</div>}
  </section>
}
