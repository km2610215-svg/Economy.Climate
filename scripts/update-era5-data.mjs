import { readFile, writeFile } from "node:fs/promises";

const locations = [
 ["밴쿠버",49.2827,-123.1207],["뉴욕",40.7128,-74.0060],["멕시코시티",19.4326,-99.1332],["상파울루",-23.5505,-46.6333],
 ["런던",51.5072,-0.1276],["파리",48.8566,2.3522],["카이로",30.0444,31.2357],["라고스",6.5244,3.3792],
 ["나이로비",-1.2921,36.8219],["케이프타운",-33.9249,18.4241],["모스크바",55.7558,37.6173],["델리",28.6139,77.2090],
 ["다카",23.8103,90.4125],["방콕",13.7563,100.5018],["베이징",39.9042,116.4074],["도쿄",35.6762,139.6503],
 ["서울",37.5665,126.9780],["자카르타",-6.2088,106.8456],["싱가포르",1.3521,103.8198],["시드니",-33.8688,151.2093],
 ["멜버른",-37.8136,144.9631],["오클랜드",-36.8509,174.7645],["리마",-12.0464,-77.0428],["리야드",24.7136,46.6753]
];
const outputPath = "data/era5-monthly.json";
const firstYear = 1940;
const latest = new Date();
latest.setUTCMonth(latest.getUTCMonth()-2,1);
const lastYear = latest.getUTCFullYear();
const lastMonth = latest.getUTCMonth()+1;
const months = [];
for(let y=firstYear;y<=lastYear;y++){
 const endMonth=y===lastYear?lastMonth:12;
 for(let m=1;m<=endMonth;m++)months.push(`${y}-${String(m).padStart(2,"0")}`);
}
let data;
try{data=JSON.parse(await readFile(outputPath,"utf8"));}
catch{data={version:1,source:"Copernicus ERA5 via Open-Meteo Historical Weather API",generatedAt:null,months:[],locations:locations.map(([name,lat,lon])=>({name,lat,lon,monthlyMeans:[],monthlyCounts:[]}))};}
if(data.locations.length!==locations.length)throw new Error("기존 자료의 위치 수가 다릅니다.");
const indexByMonth=new Map(data.months.map((m,i)=>[m,i]));
for(const month of months)if(!indexByMonth.has(month)){
 const next=data.months.length;data.months.push(month);indexByMonth.set(month,next);
 for(const loc of data.locations){loc.monthlyMeans.push(null);loc.monthlyCounts.push(0);}
}
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function fetchYear(year){
 const start=`${year}-01-01`,end=`${year}-${String(year===lastYear?lastMonth:12).padStart(2,"0")}-${String(year===lastYear?new Date(Date.UTC(year,lastMonth,0)).getUTCDate():31).padStart(2,"0")}`;
 const lat=locations.map(x=>x[1]).join(","),lon=locations.map(x=>x[2]).join(",");
 const url="https://archive-api.open-meteo.com/v1/archive?latitude="+encodeURIComponent(lat)+"&longitude="+encodeURIComponent(lon)+"&start_date="+start+"&end_date="+end+"&daily=temperature_2m_mean&timezone=UTC&temperature_unit=celsius&models=era5";
 let response,lastError;
 for(let attempt=0;attempt<5;attempt++){
  response=undefined;
  try{response=await fetch(url,{headers:{Accept:"application/json"}});}catch(error){lastError=error;}
  if(response?.ok)break;
  if(response&&!([429,500,502,503,504].includes(response.status)))throw new Error(`ERA5 ${year} HTTP ${response.status}`);
  if(attempt===4)throw new Error(`ERA5 ${year} 요청 실패: ${response?.status||lastError?.message||"network"}`);
  const header=response?.headers.get("Retry-After");
  const retry=header?(Number.isFinite(Number(header))?Number(header)*1000:Math.max(0,Date.parse(header)-Date.now())):0;
  const wait=Math.min(120000,Math.max(retry,[10000,20000,40000,60000][attempt]));
  console.log(`ERA5 ${year}: ${response?.status||"network"} · ${Math.ceil(wait/1000)}초 대기 후 재시도`);
  await pause(wait);
 }
 const payload=await response.json(),series=Array.isArray(payload)?payload:[payload];
 if(series.length!==locations.length)throw new Error(`ERA5 ${year}: 표본 지점 수 불일치 (${series.length})`);
 for(let i=0;i<series.length;i++){
  const daily=series[i].daily||{},times=daily.time||[],values=daily.temperature_2m_mean||[];
  const sums=Array(12).fill(0),counts=Array(12).fill(0);
  for(let d=0;d<times.length;d++){
   const value=values[d];if(!Number.isFinite(value))continue;
   const month=Number(times[d].slice(5,7))-1;sums[month]+=value;counts[month]++;
  }
  for(let m=0;m<12;m++){
   const key=`${year}-${String(m+1).padStart(2,"0")}`,idx=indexByMonth.get(key);
   if(idx===undefined)continue;
   data.locations[i].monthlyMeans[idx]=counts[m]?Number((sums[m]/counts[m]).toFixed(4)):null;
   data.locations[i].monthlyCounts[idx]=counts[m];
  }
 }
 console.log(`완료 ${year}: ${series.length}개 지점`);
}
for(let year=firstYear;year<=lastYear;year++){
 const yearMonths=months.filter(m=>m.startsWith(year+"-"));
 const isComplete=yearMonths.every(month=>{
  const idx=indexByMonth.get(month);
  return data.locations.every(loc=>Number.isFinite(loc.monthlyMeans[idx])&&loc.monthlyCounts[idx]>0);
 });
 const refresh=year===lastYear;
 if(isComplete&&!refresh){console.log(`건너뜀 ${year}: 기존 자료 있음`);continue;}
 await fetchYear(year);
 await writeFile(outputPath,JSON.stringify(data));
 await pause(3200);
}
data.months=months;
data.generatedAt=new Date().toISOString();
await writeFile(outputPath,JSON.stringify(data));
console.log(`저장 완료: ${data.months.length}개월, ${data.locations.length}개 지점, ${outputPath}`);
