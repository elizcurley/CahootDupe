import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
test('refresh handles count metadata, a removed form and changing selections',async()=>{
 const source=readFileSync(new URL('./app.js',import.meta.url),'utf8');
 const messages=[];
 const select=()=>({options:[{value:'All',selected:true}],get selectedOptions(){return this.options.filter(o=>o.selected)},get value(){return this.selectedOptions[0]?.value},set value(v){for(const o of this.options)o.selected=o.value===v},set innerHTML(html){this.options=[...html.matchAll(/value="([^"]+)"/g)].map(m=>({value:m[1]}))}});
 const form={isConnected:true,elements:{key:{value:'test'},count:{value:10},topic:select(),collection:select(),difficulty:select()}};
 const status={};
 const api=async()=>Object.fromEntries([['eligibleCount',5],...['topic','collection','difficulty'].map(k=>[k,[{name:'A',count:3},{name:'B',count:2}]])]);
 const refresh=Function('$','api','notice',"const esc=String;let mode='casual', optionRequest=0;"+source.slice(source.indexOf('function filters('),source.indexOf('async function quickTV'))+';return refreshOptions')(s=>s==='#setupform'?form:status,api,s=>messages.push(s));
 await refresh();
 for(const name of ['collection','topic','difficulty','collection']){
   form.elements[name].value='A';await refresh();assert.equal(form.elements[name].value,'A');
   form.elements[name].value='B';await refresh();assert.equal(form.elements[name].value,'B');
 }
 assert.match(status.textContent,/5 eligible/);
 const stale=refresh();form.isConnected=false;await stale;
 assert.deepEqual(messages,[]);
});

test('Tournament setup and estimate form honor saved and locked answers',()=>{
 const src=readFileSync(new URL('./app.js',import.meta.url),'utf8');
 let html;
 const ui=Function('frame',`let mode,adminKey=''; const esc=String,field=(label,x)=>x,reset=()=>{},btn=m=>m,meter=()=>'';
 ${src.slice(src.indexOf('function tournamentSetup'),src.indexOf('function home()'))}
 return {tournamentSetup,finale}`)(x=>html=x);
 ui.tournamentSetup();assert.match(html,/min="20".*value="40"/);
 const s={phase:'question',me:{eligible:true,choice:0},question:{question:'How many?'}};
 ui.finale(s,'');assert.match(html,/id="estimate"/);assert.match(html,/Saved · 0/);
 s.me.locked=true;ui.finale(s,'');assert.doesNotMatch(html,/id="estimate"/);
 s.phase='reveal';s.estimates=[{name:'Player',value:0}];ui.finale(s,'');assert.match(html,/Player · 0/);
});
