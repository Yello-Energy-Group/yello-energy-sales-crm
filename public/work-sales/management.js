import {progress, stages} from './order-progress.js';
import {jackPreviewOrders} from './jack-preview-orders.js';
import {submittedOrders} from './submitted-orders.js';
import {formatCrmDate,crmYear,crmYears,watchCrmYear} from './crm-standards.js';
import {orderStatus,orderStatusLabel,salesMonth,salesSystemTypes,salesYear,registerSaleMeasures} from './sales-management-policy.js';
import {commercialSubmissionFields,submissionFields,supplied} from './sale-submission-policy.js';
const pages=['Client Details','Project Details','Grid Details','Documents','Products','Price','Outcome','Installation Progress'];
const slugs=['client','project','grid','documents','products','price','outcome','progress'];
const registerFilters={year:[],month:[],rep:[],system:[],name:'',suburb:'',page:1};
const salesRegister={title:'Sales Orders',...registerFilters};
const completedRegister={title:'Completed Sales',...registerFilters};
const registerHref='#sales-management';
const previousHref='#previous-sales';
const allYearsHref='#all-sales';
const salesHref=()=>[previousHref,allYearsHref].find(href=>location.hash.split('/')[0]===href)||registerHref;
const archiveHref='#completed-sales';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=(value,missing)=>formatCrmDate(value,missing);
const money=value=>new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD'}).format(value||0);
let context;
function orderUrl(path) {
  return path.replace('/api/', '/api/sales-orders/') + location.search;
}
async function api(path) {
  const response = await fetch(orderUrl(path), {cache:'no-store'});
  const value = await response.json();
  if (!response.ok) throw Error(value.error || 'Request failed.');
  return value;
}
const shortcuts=[
  ['Phone','Contact 1','M7 3H4a2 2 0 0 0-2 2c0 9.4 7.6 17 17 17a2 2 0 0 0 2-2v-3l-5-2-2 2a15 15 0 0 1-7-7l2-2z'],
  ['Email','Email 1','M2 5h20v14H2z M2 6l10 8L22 6'],
  ['Location','Location','M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0z M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0'],
  ['CID','Client ID','M2 4h20v16H2z M10 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M5 16q3-4 6 0 M14 10h5 M14 14h4']
];
function contacts(record){
  return `<span class="mg-contacts">${shortcuts.map(([name,,path])=>`<button type="button" data-contact="${esc(record.id)}" data-channel="${name}" aria-label="${name} for ${esc(record.fields['Preferred Name'] || record.fields['Legal Name'])}" title="${name}">
    <svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="${path}"/></svg></button>`).join('')}</span>`;
}
function bindContacts(panel,records){
  for(const button of panel.querySelectorAll('[data-contact]')){
    button.addEventListener('click',()=>{
      const record=records.find(r=>r.id===button.dataset.contact);
      const [name,field]=shortcuts.find(([key])=>key===button.dataset.channel);
      const raw=record.fields[field];
      const value=supplied(raw)?String(raw).trim():'';
      panel.querySelector('dialog')?.remove();
      const dialog=document.createElement('dialog');
      dialog.className='grid-dialog mg-contact-dialog';
      dialog.setAttribute('aria-labelledby','mg-contact-heading');
      dialog.innerHTML=`<form method="dialog"><header><h2 id="mg-contact-heading">${name} · ${esc(record.fields['Preferred Name'])}</h2><button class="sales-button">Close</button></header></form>
        <div class="mg-contact-value"><span>${esc(value||'Not recorded')}</span>
        ${value?'<button type="button" class="sales-button primary">Copy</button>':''}</div>
        <div role="status"></div>`;
      dialog.querySelector('.mg-contact-value button')?.addEventListener('click',async()=>{
        const status=dialog.querySelector('[role="status"]');
        try{
          await navigator.clipboard.writeText(value);
          status.textContent=name+' copied.';
        }catch{
          const selection=window.getSelection();
          selection.selectAllChildren(dialog.querySelector('.mg-contact-value span'));
          status.textContent='Copy the selected text using Ctrl+C or Command+C.';
        }
      });
      dialog.addEventListener('close',()=>dialog.remove(),{once:true});
      panel.append(dialog);
      dialog.showModal();
    });
  }
}
export async function mountManagement(panel,route){
  document.querySelector('main').classList.add('management-page');


  const token=crypto.randomUUID();panel.dataset.managementMount=token;
  panel.innerHTML='<div class="mg-loading" role="status">Loading shared client records…</div>';
  const [routePath,query]=route.split('?');
  const [section,key,value,tab]=routePath.split('/');
  if(section==='completed-sales'&&key==='install'){
    location.replace(archiveHref);
    return;
  }
  const completed=section==='completed-sales'||key==='completed';
  const historical=key==='project';
  const id=historical?value:section==='completed-sales'?(key==='record'?value:''):key==='completed'?'':key;
  const page=historical||section==='completed-sales'?tab:value;
  if(id&&page==='activity'){
    location.replace(`#activity-logs/${encodeURIComponent(decodeURIComponent(id))}`);
    return;
  }
  try{
    const session=await api('/api/session');
    if(panel.dataset.managementMount!==token)return;
    context=session;
    const localOrders=submittedOrders(session);
    if (window.frameElement?.dataset.localPreview === 'true' && ['localhost','127.0.0.1'].includes(location.hostname)
      && (session.role === 'management' || session.rep === 'Jack')) localOrders.push(...jackPreviewOrders());
    if(id){
      const local=localOrders.find(record=>record.id===decodeURIComponent(id));
      const {record}=local?{record:local}:await api(`${historical?'/api/completed-projects':'/api/clients'}/${encodeURIComponent(decodeURIComponent(id))}`);
      if(panel.dataset.managementMount===token)recordPage(panel,record,slugs.includes(page)?page:'client',completed,new URLSearchParams(query).get('version'));
      return;
    }
    const [{records},archive]=await Promise.all([
      api('/api/clients'),
      api('/api/completed-projects'),
    ]);
    if(panel.dataset.managementMount!==token)return;
    const year=section==='completed-sales'?key:value;
    if(section==='all-sales' && session.role!=='management'){location.replace(registerHref);return;}
    const state=completed?completedRegister:salesRegister;
    if(completed&&(/^[1-9]\d{3}$/.test(year)||year==='unrecorded'))Object.assign(state,{year:[year],page:1});
    const remote=[...records,...archive.records];
    const linked=localOrders.filter(local=>!remote.some(order=>(local.fields['Sale ID'] && local.fields['Sale ID']===order.fields['Sale ID']) || (local.fields['Deal ID'] && local.fields['Deal ID']===order.fields['Deal ID'])));
    if(!completed)state.page=1;
    register(panel,[...linked,...remote],completed,state);
  }catch(error){
    if(panel.dataset.managementMount!==token)return;
    panel.innerHTML=`<div class="mg-error" role="alert">${esc(error.message)} <button id="mg-retry" class="sales-button">Retry</button></div>`;
    panel.querySelector('#mg-retry').addEventListener('click',()=>mountManagement(panel,route));
  }
}

const orderYear=record=>record.archive?.year||salesYear(record);
const recordHref=(record,completed,page='client')=>`${completed?archiveHref:salesHref()}${record.archive?'/project':completed?'/record':''}/${encodeURIComponent(record.id)}/${page}`;
const stateLabel=record=>record.archive?record.orderStatus||'—':orderStatusLabel(orderStatus(record));
const searchText=value=>String(value??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
const phoneDigits=value=>String(value??'').replace(/\D/g,'').replace(/^(?:0061|61)(?=\d{9}$)/,'0');
const repName=r=>r.fields['Rep Name']?.trim()||'';
const currentReps=['Jack','Vick','Nathan','Phillip','Jay','Frank','Sam','Reginald'];
const systemType=r=>r.contracts.at(-1)?.systemType||r.fields['System Type']||'';
const months=Array.from({length:12},(_,i)=>[String(i+1).padStart(2,'0'),new Intl.DateTimeFormat('en-AU',{month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2026,i,1)))]);
const allMonths='all';
const filterDropdowns=[
  ['year','Year','All Years'],['month','Month','All Months'],
  ['rep','Rep Name','All Reps'],['system','System Type','All System Types']
];
const capacityFormat=new Intl.NumberFormat('en-AU',{maximumFractionDigits:3});
const capacityText=(value,unit)=>`${capacityFormat.format(value/1000)} ${unit}`;
const countText=value=>capacityFormat.format(value);
function matchingOrders(records, filters) {
  const search = salesSearchFilter(filters);
  return records.filter(record => search(record) &&
    (!filters.year.length || filters.year.includes(orderYear(record) || 'unrecorded')) &&
    (!filters.month.length || filters.month.includes(allMonths) || filters.month.includes(salesMonth(record).slice(5))));
}

function renderSalesDashboard(dashboard, orders, filters, activeMetric) {
  const groups = {
    orders,
    newOrders: orders.filter(record => progress(record) === 'Submitted'),
    inProgress: orders.filter(record => !['Submitted','Meter Complete'].includes(progress(record))),
    completed: orders.filter(record => progress(record) === 'Meter Complete'),
    signedValue: orders.filter(record => Number.isFinite(record.contracts.at(-1)?.price?.['Total Price']))
  };
  const pv = orders.map(record => ({record, measure:registerSaleMeasures(record)}));
  const knownPv = pv.filter(({measure}) => !measure.missing.includes('pv'));
  groups.pv = knownPv.filter(({measure}) => measure.pv > 0).map(({record}) => record);
  const watts = knownPv.reduce((sum, {measure}) => sum + measure.pv, 0);
  const cents = groups.signedValue.reduce((total, record) =>
    total + Math.round(record.contracts.at(-1).price['Total Price'] * 100), 0);
  const cards = [
    ['orders', 'Total Sales Orders', orders.length],
    ['signedValue', 'Total Signed Value', groups.signedValue.length || !orders.length ? money(cents / 100) : '—'],
    ['pv', 'Total kW Sold', knownPv.length || !orders.length ? capacityText(watts, 'kW') : '—'],
    ['newOrders', 'Submitted', groups.newOrders.length],
    ['inProgress', 'In Progress', groups.inProgress.length],
    ['completed', 'Completed Orders', groups.completed.length]
  ];
  const period = [filters.month.filter(value => value !== allMonths).map(value => months.find(([id]) => id === value)?.[1]).join(', ') || 'All Months',
    filters.year.join(', ') || 'All Years'].join(' · ');
  dashboard.innerHTML = '<header><h2 id="mg-sales-month-heading">Sold Clients Overview</h2><span id="mg-sales-period">' + esc(period) + '</span></header>' +
    '<ul class="mg-sales-cards">' + cards.map(([key,title,value]) =>
      '<li><button type="button" class="mg-sales-card mg-sales-card-primary" data-sales-metric="' + key + '" aria-pressed="' + (key === activeMetric) + '" aria-controls="mg-sales-results"><span>' +
      title + '</span><strong>' + value + '</strong>' + (key === 'signedValue' ? '<small>Signed prices on ' + groups.signedValue.length + ' of ' + orders.length + ' orders</small>' : key === 'pv' && knownPv.length < orders.length ? '<small>Known capacity on ' + knownPv.length + ' of ' + orders.length + ' orders</small>' : '') + '</button></li>'
    ).join('') + '</ul>';
  return groups;
}

function salesSearchFilter(filters){
  const name=searchText(filters.name),suburb=searchText(filters.suburb);
  const phone=/^[+\d\s().-]+$/.test(name)?phoneDigits(name):'';
  const reps=new Set(filters.rep.map(searchText));
  return record=>{
    const f=record.fields;
    return (!reps.size||reps.has(searchText(repName(record))))&&
      (!filters.system.length||filters.system.includes(systemType(record)))&&
      (['Preferred Name','Legal Name','Business Name','Lead ID','Client ID','Sale ID','Location'].some(key=>searchText(f[key]).includes(name)) ||
       (phone && ['Contact 1','Contact 2'].some(key=>phoneDigits(f[key]).includes(phone))))&&
      searchText(f.Suburb).includes(suburb);
  };
}

function requestCompletionDate(panel,clientName){
  const dialog=document.createElement('dialog');
  dialog.className='grid-dialog mg-completion-dialog';
  dialog.setAttribute('aria-labelledby','mg-completion-title');
  dialog.innerHTML=`<form method="dialog">
    <header><h2 id="mg-completion-title">Complete Order</h2></header>
    <p>${esc(clientName)}</p>
    <label>Completion Date<input type="date" name="completionDate" required autofocus></label>
    <div class="mg-completion-actions"><button type="submit" value="complete" class="sales-button primary">Mark Completed</button>
      <button type="submit" value="cancel" class="sales-button" formnovalidate>Cancel</button></div>
  </form>`;
  panel.append(dialog);
  return new Promise(resolve=>{
    dialog.addEventListener('close',()=>{
      const entered=dialog.returnValue==='complete'?dialog.querySelector('[name="completionDate"]').value:'';
      dialog.remove();
      resolve(entered);
    },{once:true});
    dialog.showModal();
  });
}

function register(panel,records,completed,state){
  const headings=['Client Name','Status','Sales Date','Completion Date','Rep Name','System Type','Site Type','PV Sold','Battery Sold','OFP Price'];

  const previous=salesHref()===previousHref;
  const fixedYear=!completed && salesHref()!==allYearsHref;
  const effectiveFilters=()=>fixedYear?{...state,year:[String(crmYear()-(previous?1:0))]}:state;
  const availableDropdowns=filterDropdowns.filter(([name])=>(name!=='rep'||context.role==='management')&&(name!=='year'||!fixedYear));
  const filterActions='<div class="mg-filter-actions"><button type="submit" class="sales-button primary">Submit</button><button type="button" class="sales-button" id="mg-clear">Clear</button></div>';

  document.querySelector('#page-description').textContent='Find orders and open the client record.';
  panel.innerHTML=`<nav class="mg-status-filters mg-sales-register-nav" aria-label="Sales registers">
      <div class="mg-sales-register-links">
        <a class="sales-button" href="${registerHref}" ${fixedYear&&!previous?'aria-current="page"':''}>Current Year Sales</a>
        <a class="sales-button" href="${previousHref}" ${fixedYear&&previous?'aria-current="page"':''}>Previous Year Sales</a>
        ${context.role==='management'?`<a class="sales-button" href="${allYearsHref}" ${!completed&&!fixedYear?'aria-current="page"':''}>All Years</a>`:''}
        ${context.role==='management'?`<a class="sales-button" href="${archiveHref}" ${completed?'aria-current="page"':''}>Completed Sales</a>`:''}
        ${context.role==='rep' ? `<a class="sales-button" target="_top" href="/sales-submission?${esc(new URLSearchParams({rep:context.rep,tab:'incomplete'}).toString())}">Incomplete Orders</a><a class="sales-button primary mg-submit-order" target="_top" href="/sales-submission?${esc(new URLSearchParams({rep:context.rep,tab:'new'}).toString())}">Sale Submission</a>` : ''}
      </div>
      ${completed?'<div class="mg-sales-count"><span>Completed Sales</span><strong id="mg-total">0</strong></div>':''}
    </nav>
    ${completed?'':'<section class="mg-sales-dashboard" aria-labelledby="mg-sales-month-heading"></section>'}
    <form class="mg-register-tools mg-sales-filters ${completed?'mg-completed-sales-filters':'mg-current-sales-filters'}" aria-label="Sales filters">
      ${filterActions}
      ${availableDropdowns.map(([name,label,placeholder])=>`<div class="mg-filter-field"><span id="mg-filter-${name}">${label}</span>
        <details data-filter="${name}" data-placeholder="${placeholder}">
          <summary aria-labelledby="mg-filter-${name} mg-filter-${name}-value"><span id="mg-filter-${name}-value">${placeholder}</span></summary>
          <fieldset><legend class="mg-visually-hidden">${label}</legend><div class="mg-filter-options"></div></fieldset>
        </details></div>`).join('')}
      <label class="mg-client-search">Client Name or Phone<input name="name" type="search" value="${esc(state.name)}"></label>
      <label>Suburb<input name="suburb" type="search" value="${esc(state.suburb)}"></label>
    </form>
    <div class="mg-message" role="status" id="mg-register-message"></div><div class="mg-error" role="alert" id="mg-register-error"></div>
    <div class="mg-sales-drilldown" hidden><span></span><button type="button" class="sales-button">Clear card filter</button></div>
    <div class="mg-register-count" id="mg-result" tabindex="-1" aria-live="polite"></div>
    <div class="mg-sales-scroll-top" role="region" aria-label="Scroll sales columns horizontally" aria-controls="mg-sales-results" tabindex="0" hidden><div></div></div>
    <div id="mg-sales-results" class="mg-table-scroll" tabindex="0" role="region" aria-label="${state.title}"><table class="mg-table mg-sales-register"><thead><tr>${headings.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody></tbody></table></div>
    <div class="mg-pagination"><span>20 records per page</span><div><button class="sales-button" id="mg-prev">← Previous</button><span id="mg-page"></span><button class="sales-button" id="mg-next">Next →</button></div></div>`;
  const tools=panel.querySelector('.mg-register-tools');
  const dashboard=panel.querySelector('.mg-sales-dashboard');
  const completedTotal=panel.querySelector('#mg-total');
  const message=panel.querySelector('#mg-register-message');
  const errorMessage=panel.querySelector('#mg-register-error');
  const pending=new Set();
  const registerBody=panel.querySelector('.mg-sales-register tbody');
  const tableScroll=panel.querySelector('#mg-sales-results');
  const topScroll=panel.querySelector('.mg-sales-scroll-top');
  const syncScrollSize=()=>{
    const overflow=tableScroll.scrollWidth-tableScroll.clientWidth;
    topScroll.hidden=overflow<=0;
    if(!topScroll.hidden){
      topScroll.firstElementChild.style.width=`${topScroll.clientWidth+overflow}px`;
      topScroll.scrollLeft=tableScroll.scrollLeft;
    }
  };
  const scrollSizeObserver=new ResizeObserver(syncScrollSize);
  scrollSizeObserver.observe(tableScroll);
  scrollSizeObserver.observe(registerBody.closest('table'));
  topScroll.addEventListener('scroll',()=>{tableScroll.scrollLeft=topScroll.scrollLeft;});
  tableScroll.addEventListener('scroll',()=>{topScroll.scrollLeft=tableScroll.scrollLeft;});
  const result=panel.querySelector('#mg-result');
  const drilldown=panel.querySelector('.mg-sales-drilldown');
  let activeMetric='',ordersByMetric;
  const viewRecords=()=>completed?records.filter(r=>r.archive||orderStatus(r)==='Order Completed'):
    records.filter(record=>!record.archive);
  const updateDashboard=()=>{
    if(!dashboard)return;
    ordersByMetric=renderSalesDashboard(dashboard,matchingOrders(viewRecords(),effectiveFilters()),effectiveFilters(),activeMetric);
  };
  updateDashboard();
  const dropdowns=[...tools.querySelectorAll('details[data-filter]')];
  const updateSummary=dropdown=>{
    const checked=[...dropdown.querySelectorAll(':checked')];
    dropdown.querySelector('summary span').textContent=checked.length===1?checked[0].labels[0].textContent.trim():
      checked.length?`${checked.length} selected`:dropdown.dataset.placeholder;
  };
  const setOptions=(name,options,selected)=>{
    const dropdown=dropdowns.find(field=>field.dataset.filter===name);
    dropdown.querySelector('.mg-filter-options').innerHTML=options.map(([value,label])=>
      `<label><input type="checkbox" name="${name}" value="${esc(value)}" ${selected.includes(value)?'checked':''}> <span>${esc(label)}</span></label>`).join('');
    updateSummary(dropdown);
  };
  const asOptions=values=>values.map(value=>[value,value]);
  const setYears=()=>{
    const selected=tools.querySelector('[name="year"]')?new FormData(tools).getAll('year'):state.year;
    const years=crmYears([...viewRecords().map(orderYear),...selected]);
    setOptions('year',[...asOptions(years),['unrecorded','Year Not Recorded']],selected);
  };
  if(!fixedYear)setYears();
  setOptions('month',[[allMonths,'All Months'],...months],state.month);
  if(context.role==='management')setOptions('rep',asOptions([...new Set([...currentReps,...records.map(repName).filter(Boolean)])].sort()),state.rep);
  setOptions('system',asOptions(salesSystemTypes),state.system);
  const closeDropdowns=event=>dropdowns.forEach(dropdown=>{
    if(!event||!dropdown.contains(event.target))dropdown.open=false;
  });
  document.addEventListener('click',closeDropdowns);
  tools.addEventListener('change',event=>{
    const input=event.target,dropdown=input.closest('details[data-filter]');
    if(input.name==='month'&&input.checked){
      for(const checked of dropdown.querySelectorAll('input:checked')){
        if(checked!==input&&(input.value===allMonths||checked.value===allMonths))checked.checked=false;
      }
    }
    if(dropdown)updateSummary(dropdown);
  });
  tools.addEventListener('keydown',event=>{
    const dropdown=event.target.closest('details[open]');
    if(event.key==='Escape'&&dropdown){
      dropdown.open=false;
      dropdown.querySelector('summary').focus();
    }
  });
  const stopWatchingYear=watchCrmYear(()=>{if(!fixedYear)setYears();state.page=1;updateDashboard();rows();});
  panel._salesCleanup=()=>{stopWatchingYear();scrollSizeObserver.disconnect();document.removeEventListener('click',closeDropdowns);};
  function rows(){
    const registerRecords=viewRecords();
    const filtered=activeMetric?ordersByMetric[activeMetric]:matchingOrders(registerRecords,effectiveFilters());
    const pages=Math.max(1,Math.ceil(filtered.length/20));state.page=Math.min(state.page,pages);
    const visible=filtered.slice((state.page-1)*20,state.page*20);
    registerBody.innerHTML=visible.map(r=>{
      const f=r.fields,clientHref=recordHref(r,completed),sold=registerSaleMeasures(r);
      const stage=progress(r);
      const booking=r.awaitingFinance ? '<small>Awaiting Finance Approval</small>' : stage==='Job Booked' ? '<small>Install · '+esc(date(r.installDate,'Date pending'))+'</small>' : '';
      const statusCell=completed ? '<span class="mg-register-value">'+esc(stateLabel(r))+'</span>' :
        `<a class="mg-register-value mg-stage-link ${r.repRequests?.length ? 'mg-needs-rep' : ''}" href="${recordHref(r,false,'progress')}">${esc(stage)}${booking}${r.repRequests?.length ? '<small>11 · Rep Response</small>' : ''}</a>`;
      const sourceMark=sold.source?'*':'';
      const values=[
        date(f['Sales Date'],'—'),date(r.completedAt,'—'),repName(r),systemType(r),f['Site Type']||'Not recorded',
        sold.missing.includes('pv')?'Not recorded':capacityText(sold.pv,'kW')+sourceMark,
        sold.missing.includes('battery')?'Not recorded':capacityText(sold.battery,'kWh')+sourceMark,
        sold.missing.includes('ofp')?'Not recorded':money(sold.ofp/100)+sourceMark
      ];
      return `<tr><td><div class="mg-client-cell"><a href="${clientHref}" title="${esc(f['Preferred Name'] || f['Legal Name'])}">${esc(f['Preferred Name'] || f['Legal Name'])}${f['Business Name'] ? ' · '+esc(f['Business Name']) : ''}</a>${contacts(r)}</div></td><td>${statusCell}</td>
        ${values.map(value=>`<td><span class="mg-register-value">${esc(value||'—')}</span></td>`).join('')}</tr>`;
    }).join('')||`<tr><td colspan="${headings.length}">No orders match these filters.</td></tr>`;
    if(completedTotal)completedTotal.textContent=filtered.length;
    result.textContent=`${filtered.length} ${filtered.length===1?'order':'orders'} · Showing ${filtered.length?(state.page-1)*20+1:0}–${Math.min(state.page*20,filtered.length)}`;
    panel.querySelector('#mg-page').textContent=`${state.page} / ${pages}`;panel.querySelector('#mg-prev').disabled=state.page===1;panel.querySelector('#mg-next').disabled=state.page===pages;
    bindContacts(panel,visible);
  }
  rows();
  function selectMetric(key){
    activeMetric=activeMetric===key?'':key;
    state.page=1;
    drilldown.hidden=!activeMetric;
    for(const button of panel.querySelectorAll('[data-sales-metric]')){
      const pressed=button.dataset.salesMetric===activeMetric;
      button.setAttribute('aria-pressed',String(pressed));
      if(pressed)drilldown.querySelector('span').textContent=button.querySelector('span').textContent;
    }
    rows();
    result.focus({preventScroll:true});
    result.scrollIntoView({block:'center'});
  }
  if(dashboard){
    dashboard.addEventListener('click',event=>{
      const card=event.target.closest('[data-sales-metric]');
      if(card)selectMetric(card.dataset.salesMetric);
    });
    drilldown.querySelector('button').addEventListener('click',()=>selectMetric(''));
  }
  tools.addEventListener('submit',event=>{
    event.preventDefault();
    const form=new FormData(tools);
    const filters=Object.fromEntries(form);
    for(const [name] of filterDropdowns)filters[name]=form.getAll(name);
    errorMessage.textContent='';
    Object.assign(state,filters,{page:1});
    activeMetric='';drilldown.hidden=true;
    closeDropdowns();
    updateDashboard();
    rows();
  });
  panel.querySelector('#mg-prev').addEventListener('click',()=>{state.page--;rows();});panel.querySelector('#mg-next').addEventListener('click',()=>{state.page++;rows();});
  panel.querySelector('#mg-clear').addEventListener('click',()=>{
    Object.assign(state,registerFilters);
    activeMetric='';
    drilldown.hidden=true;
    tools.querySelectorAll('input:not([type="checkbox"])').forEach(control=>{control.value='';});
    tools.querySelectorAll('input[type="checkbox"]').forEach(control=>{control.checked=false;});
    dropdowns.forEach(updateSummary);
    closeDropdowns();
    errorMessage.textContent='';updateDashboard();rows();
  });
}

function submittedValue(value) {
  return Array.isArray(value)?value.filter(supplied).join(', '):typeof value==='boolean'?(value?'Yes':'No'):value;
}

function submissionRows(values,labels=Object.keys(values),format=(_,value)=>submittedValue(value)) {
  return labels.filter(label=>supplied(values[label])).map(label=>`<div class="mg-readonly"><dt>${esc(label)}</dt><dd>${esc(format(label,values[label]))}</dd></div>`).join('');
}

function submissionGrid(rows) {
  return rows?`<dl class="mg-form-grid">${rows}</dl>`:'';
}

function safeDocumentUrl(value) {
  try{return new URL(value).protocol==='https:'?value:'';}catch{return '';}
}

function originalProject(record,endpoint) {
  if(record.mondaySource){
    const source=record.mondaySource;
    const text=value=>value==null?'—':typeof value==='object'?JSON.stringify(value):String(value);
    return `<details class="mg-original"><summary>Original Monday sales order</summary><p><a href="${esc(safeDocumentUrl(source.url))}" target="_blank" rel="noopener noreferrer">Open in Monday ↗</a></p><p>Imported source information. Signed Sale Submission and approvals have not been verified.</p><dl class="mg-form-grid">${source.sourceFields.map(({label,value})=>`<div class="mg-readonly"><dt>${esc(label)}</dt><dd>${esc(text(value))}</dd></div>`).join('')}</dl></details>`;
  }
  const sourceValue=value=>value==null?'—':Array.isArray(value)?value.map(entry=>entry?.name??entry?.id??String(entry)).join(', ')
    :typeof value==='object'?value.text??JSON.stringify(value):value;
  const sourceLink=safeDocumentUrl(record.archive.url);
  const links=[...record.documents.map(file=>`<a target="_blank" rel="noopener noreferrer" href="${esc(orderUrl(endpoint+'/documents/'+encodeURIComponent(file.id)))}">${esc(file.name)} <small>${esc(file.label)}</small></a>`),
    ...(record.archive.documents??[]).flatMap(file=>{const link=safeDocumentUrl(file.url);return link?[`<a target="_blank" rel="noopener noreferrer" href="${esc(link)}">${esc(file.filename)} <small>${esc(file.column)}</small></a>`]:[];})];
  return `<details class="mg-original"><summary>Original Completed Projects record</summary>
    ${sourceLink?`<p><a href="${esc(sourceLink)}" target="_blank" rel="noopener noreferrer">Open in Monday ↗</a></p>`:''}
    <dl class="mg-form-grid"><div class="mg-readonly"><dt>Source Group</dt><dd>${esc(record.archive.sourceGroup)}</dd></div>
    ${(record.archive.sourceFields??[]).map(({label,value})=>`<div class="mg-readonly"><dt>${esc(label)}</dt><dd>${esc(sourceValue(value))}</dd></div>`).join('')}</dl>
    ${links.length?`<div class="mg-document-list">${links.join('')}</div>`:''}</details>`;
}

function submissionContent(record,page,snapshot,endpoint) {
  const currency=(label,value)=>typeof value==='number'&&!['OFP Pay Mode','Payment Notes','Quantity'].includes(label)?money(value):submittedValue(value);
  if(page==='client'){
    const {client}=snapshot;
    const names=submissionFields.client.filter(key=>client['Site Type']==='Commercial'||!commercialSubmissionFields.includes(key));
    return submissionGrid(submissionRows(client,names,(_key,value)=>submittedValue(value)));
  }
  if(page==='project'){
    const names=submissionFields.project
      .filter(key=>key!=='Strata Managed'||!String(snapshot.project['Building Type']).includes('Torrens Title'))
      .filter(key=>!['Remote Site Visit','Remote Visit Notes'].includes(key)||supplied(snapshot.project['Remote Site Visit']));
    return submissionGrid(submissionRows(snapshot.project,names));
  }
  if(page==='grid'){
    const grid=snapshot.grid??{};
    const rows=submissionFields.grid.map(label=>{
      if(label==='NMI'&&!supplied(grid.NMI))return '<div class="mg-readonly"><dt>NMI</dt><dd>Not given</dd></div>';
      return submissionRows(grid,[label]);
    });
    return submissionGrid(rows.join(''));
  }
  if(page==='documents'){
    const list=snapshot.documents.map(file=>{
      const accessible=record.documents.some(document=>document.id===file.id);
      const url=accessible?orderUrl(endpoint+'/documents/'+encodeURIComponent(file.id)):safeDocumentUrl(file.url);
      return url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer"><strong>${esc(file.label)}</strong><small>${esc(file.name)} · View file ↗</small></a>`:
        `<div class="mg-readonly"><strong>${esc(file.label)}</strong><small>${esc(file.name)} · File link unavailable</small></div>`;
    });
    return `${list.length?`<div class="mg-document-list">${list.join('')}</div>`:''}
      ${submissionGrid(submissionRows({'Site Instructions / Rep Advice':snapshot.siteInstructions}))}`;
  }
  if(page==='products'){
    const groups=['panels','inverter','racking','battery'];
    const rank=product=>{
      const index=groups.findIndex(group=>product.group.toLowerCase().startsWith(group));
      return index<0?groups.length:index;
    };
    const cards=[...snapshot.products].sort((a,b)=>rank(a)-rank(b)).map(({group,fields})=>{
      const rows=submissionRows(fields);
      return rows?`<section class="mg-product"><h3>${esc(group)}</h3>${submissionGrid(rows)}</section>`:'';
    }).join('');
    return cards?`<div class="mg-product-columns">${cards}</div>`:'';
  }
  if(page==='price'){
    const price={...snapshot.price};
    price['Extras Discount'] ??= price['Extra Discount'];
    const rows=submissionRows(price,submissionFields.price,currency);
    const extras=snapshot.extras.map(extra=>submissionGrid(submissionRows(extra,undefined,currency))).filter(Boolean);
    const finance=snapshot.price['OFP Pay Mode']==='Finance'?submissionRows(snapshot.finance,submissionFields.finance):'';
    return `${submissionGrid(rows)}${extras.length?`<section class="mg-product"><h3>Extras</h3>${extras.join('')}</section>`:''}
      ${finance?`<section class="mg-product"><h3>Finance</h3>${submissionGrid(finance)}</section>`:''}`;
  }
  const outstanding=snapshot.outstanding.map(item=>`<li>${esc(item)}</li>`).join('');
  const management=snapshot.path==='Management Approval Submission';
  return `${management||outstanding?`<section class="mg-submission-review"><h3>${management?'Management Review':'Outstanding items'}</h3>
    ${outstanding?`<p>Outstanding items</p><ul>${outstanding}</ul>`:'<p>No outstanding items were supplied.</p>'}</section>`:''}`;
}


function progressPanel(record) {
  const current = progress(record);
  const dates = record.progressDates || {};
  const requests = record.repRequests || [];
  const notes = {
    Submitted:record.awaitingFinance?'Submitted. Awaiting Finance Approval.':'The sales order has been sent to Work Management for review.',
    Reviewing:'Admin has picked up the order and is checking the contract and documents.',
    Approved:'The Systems Manager has allocated the job to the Projects Manager.',
    'Job Schedule':'Projects is arranging a crew and an installation date.',
    'Job Booked':'Projects has confirmed the installation booking with the client.',
    'Partial Complete':'Some installation work is finished. The crew needs to return to finish the job.',
    'Install Complete':'The crew has finished the installation.',
    'Invoice Sent':'Accounts has sent the invoice to the client.',
    'Payment Complete':'Accounts has confirmed the final payment.',
    'Meter Complete':'The required meter work is complete.'
  };
  const rows = stages.map((name,index) => {
    const active = name === current;
    const confirmed = active || Boolean(dates[name]);
    const status = active ? 'Current' : confirmed ? 'Recorded' :
      index < stages.indexOf(current) ? 'No update recorded' : name === 'Partial Complete' ? 'If required' : 'Pending';
    const note = '<small>'+esc(notes[name])+'</small>' + (confirmed && name === 'Job Booked'
      ? '<strong>Install date · '+esc(date(record.installDate,'Awaiting confirmation'))+'</strong>' : '');
    return `<li ${active?'aria-current="step"':''} ${active && requests.length ? 'class="mg-needs-rep"' : ''}><span>${index+1}</span>
      <div><strong>${name}</strong>${note}</div><div>${status}<small>${esc(date(dates[name],''))}</small></div></li>`;
  });
  if (requests.length) {
    rows.push('<li class="mg-needs-rep"><span>11</span><div><strong>Rep Response</strong><small>Admin or the Systems Manager needs more information from you. Check your Approvals conversations for this order and reply there.</small></div><div>Action required</div></li>');
  }
  return '<ol class="mg-progress">'+rows.join('')+'</ol>';
}

function recordPage(panel,r,page,completed,requestedVersion) {
  const history=(r.saleSubmissions??[]).flatMap(submission=>[
    {key:`submission-${submission.version}`,label:`Sale Submission V${submission.version}`,snapshot:submission},
    ...(r.saleSubmissionCorrections??[]).filter(entry=>entry.version===submission.version).map(entry=>
      ({key:`correction-${entry.version}-${entry.orderVersion}`,label:`Approved correction · Order V${entry.orderVersion}`,snapshot:entry}))
  ]);
  const current=history.find(entry=>entry.key===requestedVersion)??history.at(-1);
  const snapshot=current?.snapshot;
  const f=snapshot?{...snapshot.client,'Sale ID':snapshot.saleId,'Client ID':r.fields['Client ID'],'Lead ID':r.fields['Lead ID']}:r.fields;
  const returnHref=completed?archiveHref:salesHref();
  const endpoint=`${r.archive?'/api/completed-projects':'/api/clients'}/${encodeURIComponent(r.id)}`;
  const ids=f['Sale ID'];
  const versionHref=(target,key)=>`${recordHref(r,completed,target)}${key?`?version=${encodeURIComponent(key)}`:''}`;
  const summary=history.map(entry=>`<li><a href="${versionHref(page,entry.key)}" ${entry===current?'aria-current="true"':''}>${esc(entry.label)}</a>
    <small>${esc([entry.snapshot.path,date(entry.snapshot.at),entry.snapshot.person].filter(Boolean).join(' · '))}</small></li>`).join('');
  const showHistory=page==='outcome'||(page!=='progress' && history.length>1);
  const historyLink=r.history?.length?`<details><summary>Client history</summary><ul>${r.history.map(event=>'<li>'+esc(date(event.at))+' · '+esc(event.action)+'</li>').join('')}</ul></details>`:'';
  const reviewed=snapshot?.review?.find(step=>step.title===pages[slugs.indexOf(page)]);
  const recordBody=page==='progress'?progressPanel(r):reviewed?submissionGrid(reviewed.items.filter(field=>!['client-bill-amount','client-industry'].includes(field.id)).map(field=>submissionRows({[field.label]:field.value})).join('')):snapshot?submissionContent(r,page,snapshot,endpoint):'';
  const references={};
  if(page==='outcome'&&!reviewed){
    const sourceId=label=>{
      const source=history.findLast(entry=>entry.snapshot.version<=(snapshot?.version??0)&&entry.snapshot.client[label]);
      const fallback=history.some(entry=>entry.snapshot.client[label])?null:r.fields[label];
      return source?.snapshot.client[label]||fallback||'Not recorded';
    };
    references['Deal ID']=sourceId('Deal ID');
    references['Client ID (CID)']=snapshot?.client['Client ID']||r.fields['Client ID']||'Not recorded';
    references['Lead ID']=sourceId('Lead ID');
    const outcome=snapshot?.outcome??{};
    const salesDate=date(snapshot?.salesDate||r.fields['Sales Date'],'Not recorded');
    if(snapshot){
      // Keep both dates in the right column even when a submitted value is missing.
      const layout=['Rep Name','Outcome','Sales Date','Status','Signed Contract Status','Status Update Date','Sale Submission Path'];
      for(const label of new Set([...layout,...submissionFields.outcome])){
        const value=label==='Sales Date'?salesDate:outcome[label];
        references[label]=supplied(value)?value:'Not recorded';
      }
    }else references['Sales Date']=salesDate;
  }
  document.querySelector('#page-description').textContent='Read-only record of what came across from Sale Submission.';
  panel.innerHTML=`<div class="grid-detail-back"><a href="${returnHref}" class="sales-button">← Back to Order Register</a></div>
    <div class="grid-detail-hero"><div><span>${esc(ids)}</span><h2>${esc(f['Preferred Name']||f['Legal Name']||'Sales Order')}</h2>
    <p>${esc([f.Location,f.Suburb].filter(supplied).join(' · '))}</p></div>${snapshot?contacts({...r,fields:f}):''}</div>
    <div class="mg-submission-layout"><nav class="mg-record-nav mg-submission-nav" aria-label="Management record pages">
      ${pages.map((name,index)=>`<a href="${versionHref(slugs[index],current?.key)}" ${slugs[index]===page?'aria-current="page"':''}><span>${String(index+1).padStart(2,'0')}</span>${name}</a>`).join('')}
    </nav>
    <section class="mg-record-section mg-submission-content" aria-labelledby="mg-submission-title">
      <header class="mg-submission-heading"><h2 id="mg-submission-title">${pages[slugs.indexOf(page)]}</h2>
        <p class="mg-submission-version">${page==='progress'?esc(progress(r)):current?esc(current.label):'No sale submission recorded.'}</p>
      </header>
      <div class="mg-submission-body" data-page="${page}">
      ${submissionGrid(submissionRows(references))}
      <div id="mg-page-body">${recordBody||(snapshot&&page!=='outcome'?'<p>No information supplied for this section.</p>':'')}</div>
      ${showHistory?`<details class="mg-original mg-submission-history" ${page==='outcome'?'open':''}><summary>Submission History</summary>
        ${summary?`<ul>${summary}</ul>`:'<p>No sale submission recorded.</p>'}
        ${historyLink}</details>`:''}
      ${context.role==='management'&&(r.archive||r.mondaySource)&&['outcome','documents'].includes(page)?originalProject(r,endpoint):''}
      </div>
    </section></div>`;
  if(snapshot)bindContacts(panel,[{...r,fields:f}]);
}
