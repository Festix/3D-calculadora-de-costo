const fs=require('node:fs');
const assert=require('node:assert/strict');
const s=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const fn=s.slice(s.indexOf('function calculateCosts()'),s.indexOf('\nfunction updateResultsDOM'));
const run=new Function("vals","quoteAccessories","state",`const document={getElementById:id=>({value:String(vals[id]??0),style:{}}),querySelector:()=>({})};let currentHistoryId=null,lastCalculatedData;const toNumber=(v,f=0)=>Number.isFinite(Number(v))?Number(v):f;const buildCalculationWarnings=()=>[],updateResultsDOM=()=>{},updateResultNotices=()=>{},updateCalculatorFieldStates=()=>{}; ${fn};calculateCosts();return lastCalculatedData;`);
const base={"calc-filament":"f","calc-printer":"p","calc-weight":100,"calc-waste-bed":30,"calc-time-hours":3,"calc-time-minutes":20,"calc-qty":45,"calc-pieces-bed":20,"calc-time-mode":"bed","calc-margin-profit":100,"calc-margin-fail":10};
const state={filaments:[{id:"f",weight:1000,price:22000}],printers:[{id:"p",power:150,overrideDepr:true,overrideDeprVal:500}],settings:{electricityCost:150,accessoryFailMargin:5}};
const checks=[];function t(name,over,acc,expected){const d=run({...base,...over},acc,state);for(const [k,v] of Object.entries(expected)){const pass=Math.abs(d[k]-v)<1e-7;checks.push({name,k,expected:v,actual:d[k],pass});}}
t("base",{},[],{bedsNeeded:3,totalWeightVal:292.5,totalPrintTimeInHours:7.5,filamentCost:6435,printerDeprCost:3750,electricityCost:168.75,failCost:1035.375,profitMarkup:11389.125,totalPrice:22778.25});
t("cadena",{},[{price:120,count:1}],{postProcessCost:5400,accessoryFailCost:270,profitMarkup:11389.125,totalPrice:28448.25});
t("proyecto",{"calc-prep-time":1000,"calc-design":500,"calc-post-fixed":200,"calc-extra":50},[],{laborCost:1750,profitMarkup:11389.125,totalPrice:24528.25});
t("decimal",{"calc-qty":1,"calc-weight":0,"calc-waste-bed":0,"calc-time-hours":0,"calc-time-minutes":0},[{price:120.25,count:1}],{unitPrice:126.2625,profitMarkup:0});
t("negativo",{"calc-weight":-100,"calc-waste-bed":-30},[{price:-120,count:1}],{filamentCost:0,postProcessCost:0});
t("pieza unica",{"calc-time-mode":"piece","calc-qty":2,"calc-weight":5.125,"calc-waste-bed":0.375,"calc-time-hours":0,"calc-time-minutes":15},[],{bedsNeeded:2,totalWeightVal:11,totalPrintTimeInHours:.5,filamentCost:242});

for(const c of checks) assert.ok(c.pass,JSON.stringify(c));
console.log(checks.length+' verificaciones correctas');
