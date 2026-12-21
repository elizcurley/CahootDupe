async function openCards(form){
  const f=form.elements, tournament=form.id==='championship';
  if(!f.key.value){f.key.focus();notice('Enter your host key to browse.');return}
  const picked=tournament?{bank:f.bank.value}:filters(form);
  const box=document.createElement('dialog');
  box.className='category-board';
  box.setAttribute('aria-label',tournament?'Specialty banks':'Choose categories');
  box.innerHTML=`<div class="card-tools">${tournament?'<strong>Specialty banks</strong>':'<button data-kind="collection">Collections</button><button data-kind="topic">Topics</button><button data-all>All eligible</button>'}
    <input type="search" aria-label="Search categories" placeholder="Search…">
    <button data-cancel>Cancel</button><button class="primary" data-apply>Apply</button></div>
    <div class="card-preview" aria-live="polite"></div><div class="card-grid"></div>`;
  document.body.append(box);
  const find=s=>box.querySelector(s),grid=find('.card-grid'),preview=find('.card-preview'),search=find('input'),apply=find('[data-apply]');
  let kind,items=[],seq=0;
  function summary(){
    const value=picked[kind];
    preview.textContent=tournament?value||'Choose one specialty bank':value==='All'?'All eligible '+(kind==='collection'?'collections':'topics'):value.join(' · ');
  }
  function mark(){
    for(const button of grid.children){
      const chosen=tournament?picked.bank===button.dataset.name:picked[kind]!=='All'&&picked[kind].includes(button.dataset.name);
      button.setAttribute('aria-pressed',chosen);
    }
    if(!tournament)find('[data-all]').setAttribute('aria-pressed',picked[kind]==='All');
    apply.disabled=tournament&&!picked.bank;
  }
  function render(){
    grid.replaceChildren();
    for(const item of items){
      if(!item.name.toLowerCase().includes(search.value.trim().toLowerCase()))continue;
      const card=document.createElement('button');
      card.dataset.name=item.name;
      card.innerHTML=`<span>${esc(item.name)}</span><small>${item.count} question${item.count===1?'':'s'}</small>`;
      const show=()=>{preview.innerHTML=`<strong>${esc(item.name)}</strong><small>${Object.entries(item.levels).map(([level,n])=>esc(level)+' · '+n).join('　')}</small>`};
      card.onmouseenter=card.onfocus=show;
      card.onclick=()=>{
        if(tournament)picked.bank=item.name;
        else{
          const set=new Set(picked[kind]==='All'?[]:picked[kind]);
          if(!set.delete(item.name))set.add(item.name);
          picked[kind]=set.size?[...set]:'All';
        }
        mark();show();
      };
      grid.append(card);
    }
    mark();summary();
    if(!grid.children.length)preview.textContent=search.value?'No matching cards.':tournament?'No specialty banks yet. Add tournament-only questions in Question bank to get started.':'No eligible questions for these filters.';
  }
  async function load(field){
    kind=field;
    const request=++seq;
    for(const tab of box.querySelectorAll('[data-kind]'))tab.setAttribute('aria-pressed',tab.dataset.kind===field);
    grid.replaceChildren();search.value='';search.disabled=apply.disabled=true;preview.textContent='Loading…';
    try{
      const cards=await api('/api/options',{...picked,field,cards:true,mode:tournament?'tournament':mode==='casual'?'casual':'competitive'},{'X-Admin-Key':f.key.value});
      if(request!==seq||!box.open)return;
      if(!Array.isArray(cards))throw Error('Card browser unavailable. Please refresh.');
      items=cards;
      if(tournament&&!cards.some(c=>c.name===picked.bank))picked.bank='';
      search.disabled=false;render();
    }catch(e){if(request===seq)preview.textContent=e.message}
  }
  for(const tab of box.querySelectorAll('[data-kind]'))tab.onclick=()=>load(tab.dataset.kind);
  if(!tournament)find('[data-all]').onclick=()=>{if(search.disabled)return;picked[kind]='All';mark();summary()};
  search.oninput=render;
  find('[data-cancel]').onclick=()=>box.close();
  apply.onclick=()=>{
    if(tournament){
      f.bank.replaceChildren(...items.map(x=>new Option(x.name,x.name,false,x.name===picked.bank)));
    }else{
      for(const key of ['collection','topic']){
        const values=picked[key]==='All'?[]:picked[key];
        f[key].replaceChildren(new Option('All eligible','All',false,!values.length),...values.map(x=>new Option(x,x,false,true)));
      }
      refreshOptions();
    }
    updateGuide(form);
    box.close();
  };
  box.onclose=()=>box.remove();
  box.showModal();
  await load(tournament?'bank':'collection');
}
