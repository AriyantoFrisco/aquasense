import { neon } from '@neondatabase/serverless';
import { wibIso, type Reading } from './water';
export function database(){
  if(!process.env.DATABASE_URL) throw new Error('DATABASE_URL belum diatur.');
  return neon(process.env.DATABASE_URL);
}
export function mapReading(row:Record<string,unknown>):Reading {
  return {id:String(row.id),temperature:Number(row.temperature),tds:Number(row.tds),ec:Number(row.ec),turbidity:Number(row.turbidity),ph:row.ph==null?null:Number(row.ph),source:row.source==='demo'?'demo':'device',timestamp:wibIso(row.measured_at as string|Date)};
}
