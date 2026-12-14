'use strict';
const Q=require('./quant.cjs');
const ID='spot-sol-usd',MINT='So11111111111111111111111111111111111111112';
const CB='https://api.exchange.coinbase.com/products/SOL-USD',KR='https://api.kraken.com/0/public/Ticker?pair=SOLUSD';
function quote(cb,kr,now=Date.now()){const values=kr?.result&&Object.values(kr.result);const k=Array.isArray(values)&&values.length===1&&!kr.error?.length?values[0]:null;const price=Number(cb?.price),bid=Number(cb?.bid),ask=Number(cb?.ask),vol=Number(cb?.volume),time=Date.parse(cb?.time),other=Number(k?.c?.[0]);if(![price,bid,ask,vol,time,other].every(Number.isFinite)||Math.min(price,bid,ask,other)<=0||vol*price<1000000||ask<bid||(ask-bid)/price>.005||Math.abs(price/other-1)>.01||now-time>90000||time>now+5000)return null;return {id:ID,token:MINT,symbol:'SOL/USD',price,spread:(ask-bid)/price,at:now,source:'Coinbase + Kraken'};}
function parseHistory(raw,now){return Q.candles((Array.isArray(raw)?raw:[]).filter(x=>Array.isArray(x)&&x.length>=6).map(([t,l,h,o,c,v])=>[t,o,h,l,c,v]),now);}
function gate(row,bars,now){if(!row||now-row.at>45000)return 'Quotazione spot non verificata';if(bars.length<100)return 'Storico spot insufficiente';const last=bars.at(-1);if(now/1000-(last.t+300)>900)return 'Candele spot non aggiornate';if(Math.abs(row.price/last.c-1)>.02)return 'Prezzo spot distante dalla candela';if(!Q.trend(bars))return 'Trend SOL/USD non confermato';if(Q.backtest(bars).status==='negative_sample')return 'Holdout spot negativo';return '';}
async function getQuote(get){const [cb,kr]=await Promise.all([get(CB+'/ticker'),get(KR)]);return quote(cb,kr);}
async function getHistory(get){return parseHistory(await get(CB+'/candles?granularity=300'),Date.now());}
module.exports={ID,MINT,quote,parseHistory,gate,getQuote,getHistory};
