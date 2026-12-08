interface RatesResponse { status: (code:number)=>{json:(body:Record<string,unknown>)=>void}; }
export default async function handler(req: {method?:string}, res: RatesResponse): Promise<void> {
  if (req.method !== 'GET') { res.status(405).json({error:'Method not allowed'}); return; }
  try {
    const upstream = await fetch('https://open.er-api.com/v6/latest/USD', { headers:{Accept:'application/json'}, signal:AbortSignal.timeout(8000) });
    if (!upstream.ok) throw new Error('Rate provider unavailable');
    const data = await upstream.json() as {result?:string;time_last_update_utc?:string;rates?:Record<string,number>};
    if (data.result !== 'success' || !data.rates) throw new Error('Invalid rate response');
    res.status(200).json({base:'USD',rates:data.rates,updatedAt:data.time_last_update_utc || new Date().toISOString(),source:'Open Exchange Rate API'});
  } catch {
    res.status(503).json({error:'Currency rates are temporarily unavailable. Please retry before checkout.'});
  }
}
