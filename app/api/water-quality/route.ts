import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { database, mapReading } from '@/lib/db';
import { ranges, validateReading, wibIso, type Range } from '@/lib/water';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store, max-age=0'};
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
function allowed(request:Request):boolean {
  const key=process.env.API_KEY;
  if(!key) return true;
  const actual=Buffer.from(request.headers.get('authorization')??'');
  const expected=Buffer.from(`Bearer ${key}`);
  return actual.length===expected.length&&timingSafeEqual(actual,expected);
}
export async function POST(request:Request){
  if(!allowed(request)) return NextResponse.json({error:'API key tidak valid.'},{status:401,headers:{...headers,'WWW-Authenticate':'Bearer'}});
  let body:unknown;
  try { body=JSON.parse(await request.text()); } catch {return json({error:'JSON tidak valid.'},400);}
  const result=validateReading(body);
  if(!result.ok) return json({error:'Validasi gagal.',details:result.errors},400);
  const {temperature,tds,ec,turbidity,ph}=result.data;
  const source=request.headers.get('x-reading-source')==='demo'?'demo':'device';
  try {
    const sql=database();
    const rows=await sql`INSERT INTO water_quality (temperature,tds,ec,turbidity,ph,source) VALUES (${temperature},${tds},${ec},${turbidity},${ph},${source}) RETURNING *`;
    return json({data:mapReading(rows[0])},201);
  } catch(error){console.error('Water quality POST:',error);return json({error:'Gagal menyimpan data. Periksa konfigurasi database dan schema.'},503);}
}
export async function GET(request:Request){
  const params=new URL(request.url).searchParams;
  const range=params.get('range')??'24h';
  if(!Object.prototype.hasOwnProperty.call(ranges,range)) return json({error:'range harus 1h, 24h, atau 7d.'},400);
  const limit=Number(params.get('limit')??'100');
  if(!Number.isInteger(limit)||limit<1||limit>1000) return json({error:'limit harus integer 1–1000.'},400);
  try {
    const sql=database();
    const since=new Date(Date.now()-ranges[range as Range]*1000).toISOString();
    const bucketSeconds=Math.ceil(ranges[range as Range]/240);
    const [latest,device,history,count,trends]=await sql.transaction([
      sql`SELECT * FROM water_quality ORDER BY measured_at DESC,id DESC LIMIT 1`,
      sql`SELECT * FROM water_quality WHERE source='device' ORDER BY measured_at DESC,id DESC LIMIT 1`,
      sql`SELECT * FROM water_quality WHERE measured_at >= ${since}::timestamptz ORDER BY measured_at DESC,id DESC LIMIT ${limit}`,
      sql`SELECT count(*) AS total FROM water_quality WHERE measured_at >= ${since}::timestamptz`,
      sql`WITH bucketed AS (
  SELECT *,
    floor(extract(epoch FROM measured_at) / ${bucketSeconds}::numeric) AS time_bucket
  FROM water_quality
  WHERE measured_at >= ${since}::timestamptz
), sampled AS (
  SELECT DISTINCT ON (time_bucket) *
  FROM bucketed
  ORDER BY time_bucket, measured_at DESC, id DESC
)
SELECT id, temperature, tds, ec, turbidity, ph, source, measured_at
FROM sampled
ORDER BY measured_at ASC, id ASC`,
    ]);
    return json({latest:latest[0]?mapReading(latest[0]):null,latestDevice:device[0]?mapReading(device[0]):null,history:history.map(mapReading),trends:trends.map(mapReading),total:Number(count[0].total),limit,range,serverTime:wibIso(new Date()),writeProtected:Boolean(process.env.API_KEY)});
  }catch(error){console.error('Water quality GET:',error);return json({error:'Database belum siap atau koneksi gagal. Cek DATABASE_URL dan jalankan db/schema.sql.'},503);}
}
