import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type'}

Deno.serve(async (req)=>{
  if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders})
  const cronSecret=Deno.env.get('CRON_SECRET')
  const auth=req.headers.get('authorization')??''
  if(!cronSecret||auth!==`Bearer ${cronSecret}`){
    return new Response('Nicht autorisiert',{status:401,headers:corsHeaders})
  }

  const supabaseUrl=Deno.env.get('SUPABASE_URL')!
  const serviceRoleKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const openAiKey=Deno.env.get('OPENAI_API_KEY')
  if(!openAiKey)return new Response('OpenAI nicht konfiguriert',{status:503,headers:corsHeaders})

  const supabase=createClient(supabaseUrl,serviceRoleKey,{auth:{persistSession:false}})
  const berlinParts=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(new Date())
  const berlinValue=(type:string)=>berlinParts.find(p=>p.type===type)?.value
  if(berlinValue('hour') !== '06') return new Response(JSON.stringify({created:false,reason:'Nicht Berlin 06:00'}),{headers:{...corsHeaders,'Content-Type':'application/json'}})
  const berlinDate=`${berlinValue('year')}-${berlinValue('month')}-${berlinValue('day')}`
  const {data:existing}=await supabase.from('food_suggestions').select('id').eq('suggestion_date',berlinDate).maybeSingle()
  if(existing)return new Response(JSON.stringify({created:false}),{headers:{...corsHeaders,'Content-Type':'application/json'}})

  const [{data:dishes},{data:ratings},{data:recent}]=await Promise.all([
    supabase.from('dishes').select('name'),
    supabase.from('dish_ratings').select('dish_id,rating'),
    supabase.from('food_suggestions').select('dish_name').order('suggestion_date',{ascending:false}).limit(30)
  ])

  const prompt={dishes:(dishes??[]).map(d=>d.name).slice(0,120),ratings:(ratings??[]).slice(0,300),recent:(recent??[]).map(r=>r.dish_name).slice(0,30)}
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),15000)
  let openAiResponse:Response
  try{
    openAiResponse=await fetch('https://api.openai.com/v1/chat/completions',{
      method:'POST',
      signal:controller.signal,
      headers:{Authorization:`Bearer ${openAiKey}`,'Content-Type':'application/json'},
      body:JSON.stringify({
        model:'gpt-4o-mini',
        temperature:.7,
        response_format:{type:'json_object'},
        messages:[
          {role:'system',content:'Du schlägst ein neues Familiengericht vor. Antworte ausschließlich JSON mit name und reason. reason maximal 25 Wörter. Das Gericht darf nicht in dishes vorkommen.'},
          {role:'user',content:JSON.stringify(prompt)}
        ]
      })
    })
  }catch{
    return new Response('OpenAI nicht erreichbar',{status:503,headers:corsHeaders})
  }finally{clearTimeout(timeout)}

  if(!openAiResponse.ok)return new Response('OpenAI Fehler',{status:502,headers:corsHeaders})
  const openAi=await openAiResponse.json()
  let result:{name:string;reason:string}
  try{result=JSON.parse(openAi.choices?.[0]?.message?.content??'{}')}catch{return new Response('Ungültige KI-Antwort',{status:502,headers:corsHeaders})}
  if(!result.name||!result.reason)return new Response('Ungültige KI-Antwort',{status:502,headers:corsHeaders})
  result.reason=result.reason.trim().split(/\s+/).slice(0,25).join(' ')
  const exists=(dishes??[]).some(d=>d.name.toLocaleLowerCase('de')===result.name.toLocaleLowerCase('de'))
  if(exists)return new Response('Vorgeschlagenes Gericht existiert bereits',{status:409,headers:corsHeaders})

  const {error}=await supabase.from('food_suggestions').insert({suggestion_date:berlinDate,dish_name:String(result.name).slice(0,120),reason:String(result.reason).slice(0,300)})
  if(error)return new Response(error.message,{status:500,headers:corsHeaders})
  return new Response(JSON.stringify({created:true}),{headers:{...corsHeaders,'Content-Type':'application/json'}})
})
