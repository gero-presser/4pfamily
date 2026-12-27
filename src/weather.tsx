import { useEffect, useState } from 'react'

type Weather = { time:string; temperature:number; rain:number; code:number }
const CACHE='4pfamily-weather-cache-v1'

const description=(code:number,rain:number)=>{
  if(code>=95)return 'Gewitter'
  if(code>=71||rain>=70)return 'Regnerisch'
  if(code>=51||rain>=30)return 'Regen möglich'
  return 'Trocken'
}

const weatherIcon=(code:number,rain:number)=>{
  if(code>=95)return '⛈'
  if(code>=51||rain>=50)return '🌧'
  if(code>=1)return '🌤'
  return '☀️'
}

export function WeatherCard(){
  const [weather,setWeather]=useState<Weather|null>(null)
  const [loading,setLoading]=useState(false)
  const [stale,setStale]=useState(false)
  const [error,setError]=useState('')

  const load=async(force=false)=>{
    setLoading(true);setError('')
    try{
      const cached=JSON.parse(localStorage.getItem(CACHE)||'null') as {weather:Weather;fetchedAt:number}|null
      if(!force&&cached&&Date.now()-cached.fetchedAt<30*60*1000){setWeather(cached.weather);setStale(false);setLoading(false);return}
      const response=await fetch('https://api.open-meteo.com/v1/forecast?latitude=51.4826&longitude=7.4533&hourly=temperature_2m,precipitation_probability,weather_code&timezone=Europe%2FBerlin&forecast_days=2')
      if(!response.ok)throw new Error('Wetterdienst nicht erreichbar')
      const data=await response.json()
      const nowBerlin=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date()).replace(' ','T')
      const times= data.hourly?.time as string[]|undefined
      let index=-1
      if(times?.length){
        const today=nowBerlin.slice(0,10)
        const hour=Number(nowBerlin.slice(11,13))
        index=times.findIndex(t=>t.slice(0,10)>=today && (t.slice(0,10)>today || Number(t.slice(11,13))>=19))
        if(hour>=19) index=times.findIndex(t=>t.slice(0,10)>today && t.slice(11,16)==='19:00')
        if(index<0) index=times.findIndex(t=>t.slice(11,16)==='19:00')
      }
      if(index<0)throw new Error('Keine Vorhersage für 19 Uhr')
      const next={time:times![index],temperature:data.hourly.temperature_2m[index],rain:data.hourly.precipitation_probability[index]??0,code:data.hourly.weather_code[index]??0}
      setWeather(next);setStale(false)
      localStorage.setItem(CACHE,JSON.stringify({weather:next,fetchedAt:Date.now()}))
    }catch(caught){
      const cached=JSON.parse(localStorage.getItem(CACHE)||'null') as {weather:Weather}|null
      if(cached){setWeather(cached.weather);setStale(true)}
      else setError(caught instanceof Error?caught.message:'Wettervorhersage nicht verfügbar')
    }finally{setLoading(false)}
  }

  useEffect(()=>{void load()},[])
  if(!weather&&!loading&&!error)return null
  return <section className="weather-card">
    <div><span className="weather-icon">{weather?weatherIcon(weather.code,weather.rain):'—'}</span><div><strong>{weather?`${Math.round(weather.temperature)}°C`:'—'}</strong><small>{weather?description(weather.code,weather.rain):'Wetter'}</small></div></div>
    <div className="weather-meta"><span>{weather?`${weather.rain}% Regen`:'19 Uhr'}</span>{stale&&<small>veraltet</small>}<button onClick={()=>void load(true)} disabled={loading}>{loading?'…':'↻'}</button></div>
    {error&&<p>{error}</p>}
  </section>
}
