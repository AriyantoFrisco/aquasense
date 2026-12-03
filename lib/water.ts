export type ReadingInput = { temperature:number; tds:number; ec:number; turbidity:number; ph:number|null };
export type Reading = ReadingInput & { id:string; timestamp:string; source:'device'|'demo' };
export type Range = '1h'|'24h'|'7d';
export type Metric = keyof ReadingInput;
export type Level = 'normal'|'warning'|'danger'|'standby'|'neutral';
export type DashboardData = { latest:Reading|null; latestDevice:Reading|null; history:Reading[]; trends:Reading[]; total:number; limit:number; range:Range; serverTime:string; writeProtected:boolean };
export const ranges: Record<Range,number> = {'1h':3600,'24h':86400,'7d':604800};
export const metrics = [
  {key:'temperature', label:'Suhu Air', unit:'°C', color:'#f59e0b', reference:'24–30 °C', decimals:2},
  {key:'tds', label:'Total Dissolved Solids', unit:'ppm', color:'#14b8a6', reference:'< 300 ppm', decimals:1},
  {key:'ec', label:'Electrical Conductivity', unit:'µS/cm', color:'#818cf8', reference:'Indikator konduktivitas', decimals:1},
  {key:'turbidity', label:'Kekeruhan Air', unit:'NTU', color:'#38bdf8', reference:'< 5 NTU', decimals:1},
  {key:'ph', label:'pH Air', unit:'pH', color:'#a78bfa', reference:'6,5–8,5 (indikatif)', decimals:2},
] as const;
export const levelLabels:Record<Level,string> = {normal:'Normal',warning:'Waspada',danger:'Bahaya',standby:'Standby',neutral:'Terukur'};
export function classify(metric:Metric, value:number|null|undefined):Level {
  if (value == null) return 'standby';
  switch(metric) {
    case 'temperature': return value>=24 && value<=30?'normal':value>=20&&value<=35?'warning':'danger';
    case 'tds': return value<300?'normal':value<=600?'warning':'danger';
    case 'turbidity': return value<5?'normal':value<=25?'warning':'danger';
    case 'ec': return 'neutral';
    case 'ph': return value>=6.5&&value<=8.5?'normal':value>=6&&value<=9?'warning':'danger';
  }
}
export function validateReading(body:unknown): {ok:true; data:ReadingInput}|{ok:false; errors:Record<string,string>} {
  if (!body || typeof body!=='object' || Array.isArray(body)) return {ok:false,errors:{body:'JSON harus berupa object.'}};
  const input=body as Record<string,unknown>;
  const errors:Record<string,string>={};
  const bounds={temperature:[-55,125],tds:[0,Number.MAX_VALUE],ec:[0,Number.MAX_VALUE],turbidity:[0,Number.MAX_VALUE],ph:[0,14]} as const;
  for(const key of Object.keys(bounds) as Metric[]) {
    const v=input[key]; if(key==='ph' && v==null) continue;
    const [min,max]=bounds[key];
    if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max) errors[key]=`Harus angka finite antara ${min} dan ${max}.`;
  }
  if(Object.keys(errors).length) return {ok:false,errors};
  return {ok:true,data:{temperature:input.temperature as number,tds:input.tds as number,ec:input.ec as number,turbidity:input.turbidity as number,ph:(input.ph as number|null|undefined)??null}};
}
export function isOnline(timestamp:string|null|undefined, now=Date.now()):boolean {
  if(!timestamp) return false;
  const age=now-Date.parse(timestamp); return age>=0&&age<15000;
}
export function formatWib(timestamp:string, full=true):string {
  return new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',...(full?{day:'2-digit',month:'short',year:'numeric'} as const:{}),hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date(timestamp));
}
export function wibIso(timestamp:string|Date):string {
  return new Date(new Date(timestamp).getTime()+7*3600000).toISOString().replace('Z','+07:00');
}
export function makeCsv(rows:Reading[]):string {
  return '\uFEFFid,timestamp_wib,temperature_c,tds_ppm,ec_us_cm,turbidity_ntu,ph,source\r\n'+rows.map(r=>[r.id,wibIso(r.timestamp),r.temperature,r.tds,r.ec,r.turbidity,r.ph??'',r.source].join(',')).join('\r\n');
}
export function dummyReading():ReadingInput {
  const random=(min:number,max:number,dp=1)=>Number((min+Math.random()*(max-min)).toFixed(dp));
  const tds=random(125,380); return {temperature:random(25,31,2),tds,ec:Number((tds*2).toFixed(1)),turbidity:random(1,15),ph:null};
}
