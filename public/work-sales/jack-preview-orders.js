import {stages} from './order-progress.js';
import {crmYear} from './crm-standards.js';

export function jackPreviewOrders() {
  const year = crmYear();
  const today = new Intl.DateTimeFormat('en-CA', {timeZone:'Australia/Sydney', year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const clients = [
    ['Mia Lawson','Ryde',6.6,10,14850,'New Order'],
    ['Harbour Lane Dental','Chatswood',19.8,0,21900,'New Order'],
    ['Noah Bennett','Penrith',0,13.5,11200,'In Progress'],
    ['Ella Mason','Camden',8.8,0,9450,'In Progress'],
    ['Willow Park Bakery','Blacktown',13.2,20,28900,'Order Completed']
  ];
  return clients.map(([name,suburb,pv,battery,total,orderStatus],index) => {
    const date = [today,year+'-01-04',year+'-01-03',year+'-01-02',year+'-01-01'][index];
    const at = date > today ? today : date;
    const id = 'jack-preview-sale-'+year+'-'+(index+1);
    const systemType = pv ? (battery ? 'PV + Battery' : 'PV Only') : 'Battery Only';
    const person = index === 1 ? 'Emma Brooks' : index === 4 ? 'Sam Taylor' : name;
    const fields = {
      'Preferred Name':person,'Legal Name':person,
      ...(person !== name ? {'Business Name':name, Position:'Owner'} : {}),'Rep Name':'Jack','Sales Date':at,
      'Deal ID':'Jack-'+String(year).slice(-2)+'-D-'+(401+index),'Client ID':'CID-JP'+(101+index),
      'Sale ID':id,'Site Type':index===1||index===4?'Commercial':'Residential',
      'System Type':systemType,'Sale Submission Path':'Approved Submission',
      Location:(10+index)+' Example Street, '+suburb+' NSW',Suburb:suburb,
      'Contact 1':'0491 570 15'+index,'Email 1':name.toLowerCase().replaceAll(' ','.')+'@example.com'
    };
    const products = [];
    if (pv) products.push({group:'Panels',fields:{'System Size':pv+' kW'}});
    if (battery) products.push({group:'Battery',fields:{'Battery Size':battery+' kWh'}});
    const price = {'Total Price':total};
    const snapshot = {version:1, at, person:'Jack', path:'Approved Submission', client:fields, saleId:id,
      project:{'System Type':systemType}, grid:{}, products, price, extras:[], documents:[], outstanding:[],
      outcome:{'Rep Name':'Jack','Outcome':'Sale Won','Sales Date':at}};
    const stage = ['Submitted','Reviewing','Job Booked','Partial Complete','Meter Complete'][index];
    const progressDates = Object.fromEntries(stages.slice(0, stages.indexOf(stage)+1)
      .filter(name => name !== 'Partial Complete' || stage === name).map(name => [name,at]));
    const installDate = stage === 'Job Booked' ? new Date(Date.parse(today)+7*86400000).toISOString().slice(0,10) : index > 2 ? at : undefined;
    const repRequests = index === 1 ? [{id:'access',at:at+'T00:00:00Z'}] : [];
    return {id, fields, repRequests, orderStatus, progressDates, installDate, completedAt:orderStatus==='Order Completed'?today:undefined,
      contracts:[{systemType,products,price}], documents:[],saleSubmissions:[snapshot],submissionHistory:[{at,path:snapshot.path}]};
  });
}
