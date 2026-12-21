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
 const refresh=Function('$','api','notice',"const updateGuide=()=>{},esc=String;let mode='casual', optionRequest=0;"+source.slice(source.indexOf('function filters('),source.indexOf('async function quickTV'))+';return refreshOptions')(s=>s==='#setupform'?form:status,api,s=>messages.push(s));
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
 const ui=Function('frame',`let mode,adminKey=''; const $=()=>null,syncFormat=()=>{},updateGuide=()=>{},esc=String,field=(label,x)=>x,reset=()=>{},btn=m=>m,meter=()=>'';
 ${src.slice(src.indexOf('function tournamentSetup'),src.indexOf('function home()'))}
 return {tournamentSetup,finale}`)(x=>html=x);
 ui.tournamentSetup();assert.match(html,/min="6".*value="40"/);
 const s={phase:'question',me:{eligible:true,choice:0},question:{question:'How many?'}};
 ui.finale(s,'');assert.match(html,/id="estimate"/);assert.match(html,/Saved · 0/);
 s.me.locked=true;ui.finale(s,'');assert.doesNotMatch(html,/id="estimate"/);
 s.phase='reveal';s.estimates=[{name:'Player',value:0}];ui.finale(s,'');assert.match(html,/Player · 0/);
});

test('Category board preview, search, multiple picks, cancellation and specialty choice',async()=>{
 const src=readFileSync(new URL('./cards.js',import.meta.url),'utf8');
 const elements={},tabs=['collection','topic'].map(kind=>({dataset:{kind},setAttribute(){}}));
 const node=()=>({children:[],dataset:{},setAttribute(){},append(x){this.children.push(x)},replaceChildren(...xs){this.children=xs}});
 const box={setAttribute(){},querySelector:k=>elements[k]??=node(),querySelectorAll:()=>tabs,showModal(){this.open=true},close(){this.open=false}};
 const doc={body:node(),createElement:k=>k==='dialog'?box:node()};
 const api=async()=>['One','Two','Three'].map(name=>({name,count:4,levels:{Moderate:4}}));
 const open=Function('document','Option','api','filters','esc','mode','refreshOptions','const updateGuide=()=>{};'+src+';return openCards')(doc,class{constructor(label,value,d,selected){Object.assign(this,{value,selected})}},api,()=>({collection:'All',topic:'All'}),String,'casual',()=>{});
 const f={key:{value:'key'},collection:node(),topic:node(),bank:node()};
 await open({elements:f});
 const grid=elements['.card-grid'],search=elements.input;
 grid.children[0].onfocus();assert.match(elements['.card-preview'].innerHTML,/Moderate/);
 grid.children[0].onclick();search.value='two';search.oninput();
 assert.equal(grid.children.length,1);grid.children[0].onclick();
 await tabs[1].onclick();grid.children[2].onclick();elements['[data-apply]'].onclick();
 const picks=k=>f[k].children.filter(x=>x.selected).map(x=>x.value);
 assert.deepEqual(picks('collection'),['One','Two']);assert.deepEqual(picks('topic'),['Three']);
 await open({elements:f});elements['[data-cancel]'].onclick();assert.deepEqual(picks('topic'),['Three']);
 await open({id:'championship',elements:f});grid.children[1].onclick();elements['[data-apply]'].onclick();
 assert.deepEqual(picks('bank'),['Two']);
});

test('Live settings match all five modes and exclude credentials and inactive rules',()=>{
 const src=readFileSync(new URL('./app.js',import.meta.url),'utf8');
 const guide=Function(src.slice(src.indexOf('function setupGuide'),src.indexOf('function updateGuide'))+';return setupGuide')();
 const f=Object.fromEntries(Object.entries({key:'PRIVATE',seconds:'30',reveal:'10',count:'0',difficulty:'All',intermissionEvery:'15',intermissionSeconds:'60',policy:'revisable'}).map(([k,value])=>[k,{value}]));
 f.collection=f.topic={selectedOptions:[{value:'All'}]};f.preferUnplayed={checked:true};
 const read=kind=>{
   const summary=guide(f,kind).summary;
   assert.doesNotMatch(summary,/PRIVATE/);assert.equal(summary.split('.').length,2);return summary;
 };
 assert.match(read('casual'),/continuously/);assert.match(read('casual'),/60s break every 15/);
 f.scoring={value:'speed'};f.advance={value:'auto'};
 assert.match(read('host'),/locked answers/);assert.match(read('host'),/auto-advance/);
 delete f.scoring;delete f.advance;
 Object.assign(f,{format:{value:'points'},count:{value:'40'},mercy:{checked:true},progression:{value:'balanced'},bank:{value:''},lives:{value:'3'}});
 assert.match(read('tournament'),/4-point mercy/);assert.match(guide(f,'tournament').ranges,/Champion 31–40/);
 f.format.value='standing';assert.match(read('tournament'),/3 starting lives/);assert.doesNotMatch(read('tournament'),/mercy/);
 f.format.value='bracket';assert.match(read('tournament'),/3 questions per matchup/);assert.doesNotMatch(read('tournament'),/starting lives|mercy|balanced/);
});
