import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync("index.html", "utf8");
const systems = readFileSync("systems.js", "utf8");
const advanced = readFileSync("advanced.js", "utf8");
const apiCache = readFileSync("api-cache.js", "utf8");
const migrationData = JSON.parse(readFileSync("data/migration-stock.json", "utf8"));
const failures = [];
const assert = (condition, message) => { if (!condition) failures.push(message); };

assert(/<html lang="ko">/.test(html), "문서 언어가 한국어(ko)가 아닙니다.");
assert(/tiles\.openfreemap\.org/.test(html), "실제 지도 타일 스타일 주소가 없습니다.");
assert(/data\/era5-monthly\.json/.test(html) && /archive-api\.open-meteo\.com/.test(readFileSync("scripts/update-era5-data.mjs", "utf8")), "정적 ERA5 자료 또는 수집 스크립트가 없습니다.");
assert(/monthlyMeans/.test(html) && /monthlyCounts/.test(html), "월별 ERA5 정적 자료 필드가 없습니다.");
assert(/year=1991/.test(html) && /year<=2020/.test(html), "기준 평년기간 계산이 없습니다.");
assert(/step="1"/.test(html), "시간 슬라이더가 월 단위로 설정되지 않았습니다.");
assert(/migration-corridors/.test(html), "국제 이주 경로 GeoJSON 소스가 없습니다.");
assert(/migration-corridor-lines/.test(html) && /migration-corridor-arrows/.test(html), "이주 화살표 선 또는 방향 심볼 레이어가 없습니다.");
assert(/buildCurvedRoute/.test(html) && /Math\.sin\(\(1-t\)\*angular\)/.test(html), "이주 경로의 곡선 대권 보간 계산이 없습니다.");
assert(/migration-origin-dots/.test(html) && /migration-destination-dots/.test(html), "이주 출발·도착 지점 표시 레이어가 없습니다.");
assert(/lineMetrics:true/.test(html) && /line-gradient/.test(html), "이주 경로의 선형 색상 그라데이션 설정이 없습니다.");
const widthMatch = html.match(/'line-width':\s*\['interpolate',\s*\['linear'\],\s*\['get','migrants'\],([\d.,]+)\]/);
const widthStops = widthMatch ? widthMatch[1].split(",").map(Number) : [];
const widthPairs = [];
for (let i = 0; i + 1 < widthStops.length; i += 2) widthPairs.push([widthStops[i], widthStops[i + 1]]);
assert(widthPairs.length >= 15 && widthPairs.every((stop, i) => i === 0 || (stop[0] > widthPairs[i - 1][0] && stop[1] > widthPairs[i - 1][1])) && widthPairs[widthPairs.length - 1]?.[0] >= 12000000, "이주 선 굵기 구간이 충분히 세분화되지 않았거나 증가 순서가 올바르지 않습니다.");
assert(html.includes('id="migrationWidthLegend"'), "이주 선 굵기 범례가 없습니다.");
assert(html.includes("data/migration-stock.json") && html.includes("pchipValue") && migrationData.corridors.length === 20 && migrationData.years.join(",") === "1990,1995,2000,2005,2010,2015,2020,2024", "UN DESA 양자간 이주 재고 시계열 또는 보간 연결이 없습니다.");
assert(html.includes("updateMigrationForDate(selectedIndex)") && html.includes("setData({type:'FeatureCollection',features:flowFeatures})"), "날짜 선택에 따른 이주 경로 GeoJSON 갱신이 없습니다.");
assert(/migrationToggle/.test(html) && /setLayoutProperty/.test(html), "이주 화살표 표시 전환 기능이 없습니다.");
assert(/scenarioLab/.test(html) && /runIntegratedScenario/.test(html), "7개 영역 통합 시나리오 계산기가 없습니다.");
assert(/systems\.js/.test(html) && /id="systemsLab"/.test(html), "기후·인구·경제 대시보드가 연결되지 않았습니다.");
assert(/temperature_2m_max/.test(systems) && /precipitation_sum/.test(systems), "재난 분석용 일별 기후 변수가 없습니다.");
assert(/1991-01-01/.test(systems) && /2020/.test(systems) && /p95/.test(systems), "기후 기준기간 또는 극한 강수 지표가 없습니다.");
assert(/SP\.POP\.TOTL/.test(systems) && /NY\.GDP\.MKTP\.CD/.test(systems) && /SL\.UEM\.TOTL\.ZS/.test(systems), "World Bank 인구·GDP·실업 지표가 없습니다.");
assert(/SM\.POP\.NETM/.test(systems) && /sysInternal/.test(systems) && /sysExternal/.test(systems), "국제 순이주 또는 국내·국제 이동 압력 지표가 없습니다.");
assert(/advanced\.js/.test(html) && /id="advancedLab"/.test(html), "농업·기업·공급망 확장 실험실이 연결되지 않았습니다.");
assert(/climate-api\.open-meteo\.com/.test(advanced) && /models:model/.test(advanced), "CMIP6 미래 기후 API 연결이 없습니다.");
assert(/period\(1995,2014\)/.test(advanced) && /period\(2031,2050\)/.test(advanced) && /deltaTemp/.test(advanced) && /advTempChange/.test(html), "기후 기준·전망 기간 및 평균기온 변화 표시가 없습니다.");
assert(/AG\.YLD\.CREL\.KG/.test(advanced) && /AG\.PRD\.FOOD\.XD/.test(advanced), "농업·식량 통계 지표가 없습니다.");
assert(/companyRevenue/.test(advanced) && /companyProfit/.test(advanced), "기업 경영 시뮬레이션이 없습니다.");
assert(/supplierConcentration/.test(advanced) && /supplyRisk/.test(advanced), "국제 공급망 위험 시뮬레이션이 없습니다.");
assert(/carbonTax/.test(advanced) && /farmSupport/.test(advanced) && /reliefSupport/.test(advanced), "정책 조절 변수가 없습니다.");
assert(/state\.loadedCountry!==code/.test(advanced) && /aiCountry/.test(advanced), "AI 위험 분석의 국가 선택과 실제 조회 데이터 일치 검사가 없습니다.");
assert(/const previous=\{\.\.\.score\}/.test(advanced), "국가 네트워크 단계별 동시 갱신이 없습니다.");
assert(/damageAfter=shock\*\(1-Math\.min\(\.75,adapt\*3\)\)/.test(advanced) && /reliefCost=revenue\*damageAfter\*relief/.test(advanced), "재난 복구 지원의 손실 보전 계산이 분리되지 않았습니다.");
assert(/양자간 실제 무역 흐름망/.test(html) && /SSP별 시나리오를 선택하는 구조가 아닙니다/.test(html), "미래 기후·공급망 모델의 한계 안내가 없습니다.");
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);

for (const [name, source] of [["api-cache.js", apiCache], ["systems.js", systems], ["advanced.js", advanced]]) {
  try { new vm.Script(source, { filename: name }); }
  catch (error) { failures.push(name + " JavaScript 문법 오류: " + error.message); }
  const refs = [...source.matchAll(/\$\("([^"]+)"\)/g)].map(m => m[1]);
  const missingRefs = [...new Set(refs.filter(id => !ids.includes(id)))];
  assert(missingRefs.length === 0, name + "의 존재하지 않는 DOM id 참조: " + missingRefs.join(", "));
}

assert(/SSP5-8\.5/.test(html) && /SSP3-7\.0/.test(html), "SSP 시나리오 선택 항목이 없습니다.");
assert(/outHazard/.test(html) && /outMigration/.test(html) && /outGdp/.test(html), "기후위험·이주·경제 결과 지표가 없습니다.");
assert(/outMargin/.test(html) && /outSupply/.test(html) && /outAdapt/.test(html), "기업·공급망·적응정책 결과 지표가 없습니다.");
assert(/const lane=\(\(index%7\)-3\)\*0\.42\*Math\.sin\(Math\.PI\*t\)/.test(html), "이주 경로의 교차·겹침 완화 오프셋이 없습니다.");
assert(/실제 피해 인원이나 실제 국내·국제 이주 예측치가 아니며/.test(html), "시나리오 모델의 가정값 한계 안내가 없습니다.");
assert(/api-cache\.js/.test(html) && /ClimateDataManager/.test(apiCache) && /MAX_CONCURRENT=2/.test(apiCache) && /Retry-After/.test(apiCache) && /AbortController/.test(apiCache) && /attempt<4/.test(apiCache), "공통 API 요청 큐·재시도·시간 제한 처리가 없습니다.");
assert(/worldbank-/.test(systems) && /worldbank-/.test(advanced) && /systems-era5-daily-/.test(systems) && /cmip6-/.test(advanced), "외부 API 응답 캐시 키가 연결되지 않았습니다.");
assert(/loadEra5Dataset/.test(html) && /era5-monthly\.json/.test(html) && !/fetchJson\(apiUrl/.test(html), "날짜 변경 시 ERA5 API를 직접 요청하지 않는 정적 자료 연결이 없습니다.");
assert(/국제이주민 재고/.test(html) && /월별 신규 이동량/.test(html) && /기후 원인별 이동량/.test(html), "이주 재고와 기간별 이동량·기후 원인 구분 안내가 없습니다.");
assert(!/개략 지도|기후 요인 기여분 예시|<svg viewBox/.test(html), "이전 데모 지도 또는 예시 수치가 남아 있습니다.");

const duplicateIds = ids.filter((id, i) => ids.indexOf(id) !== i);
assert(duplicateIds.length === 0, "중복 DOM id: " + [...new Set(duplicateIds)].join(", "));

const references = [...html.matchAll(/\$\('([^']+)'\)/g)].map(m => m[1]);
const missing = [...new Set(references.filter(id => !ids.includes(id)))];
assert(missing.length === 0, "존재하지 않는 DOM id 참조: " + missing.join(", "));

const inlineScripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
assert(inlineScripts.length === 1, "인라인 애플리케이션 스크립트 수가 예상과 다릅니다.");
for (const [i, source] of inlineScripts.entries()) {
  try { new vm.Script(source, { filename: "index.inline-" + i + ".js" }); }
  catch (error) { failures.push("JavaScript 문법 오류: " + (error.stack || error.message)); }
}

if (failures.length) {
  console.error("사이트 정적 검증 실패:");
  for (const failure of failures) console.error("- " + failure);
  process.exit(1);
}
console.log("사이트 정적 검증 통과: HTML 기본 구조, DOM 참조, JavaScript 문법, 실데이터 연결 설정");
