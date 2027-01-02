const profileKey = 'yeg-client-profile-register-review-v1';

// A submission is stored in the same revision as the client handover. Read that
// immutable revision even if the rep later works on another sale for the client.
export function submittedOrders(session) {
  const store = JSON.parse(localStorage.getItem(profileKey) || '[]');
  const profiles = Array.isArray(store) ? store : [...(store.revisions || []).map(entry => entry.profile), ...(store.profiles || [])];
  const orders = new Map();
  for (const profile of profiles) {
    const sale = profile?.submission;
    if (!sale?.at || !sale.dealId || !sale.repName || !['approved','management'].includes(sale.path)) continue;
    if (session.role !== 'management' && sale.repName !== session.rep) continue;
    const id = 'sales-local-' + encodeURIComponent(sale.dealId);
    if (orders.has(id)) continue;
    const path = sale.path === 'approved' ? 'Approved Submission' : 'Management Approval Submission';
    const fields = {
      'Preferred Name':profile.preferredName, 'Legal Name':profile.legalName, 'Business Name':profile.businessName, 'Client ID':profile.clientId,
      'Lead ID':profile.leadId, 'Deal ID':sale.dealId, 'Sale ID':sale.reference,
      'Rep Name':sale.repName, 'Contact 1':profile.phone, 'Email 1':profile.email,
      Location:profile.address, Suburb:profile.suburb, 'Site Type':profile.siteType,
      'System Type':profile.systemType, 'Sales Date':profile.wonAt || sale.at, 'Sale Submission Path':path
    };
    const review = sale.reviewSteps || [];
    const section = title => Object.fromEntries((review.find(step => step.title === title)?.items || [])
      .map(field => [field.label,field.value]));
    const price = {};
    for (const field of review.find(step=>step.title==='Price')?.items || []) {
      const raw = String(field.value).replace(/[$,\s]/g,'');
      price[field.label] = /^\d+(\.\d+)?$/.test(raw) ? Number(raw) : field.value;
    }
    const snapshot = {version:1, at:sale.at, path, person:sale.repName, client:fields, saleId:sale.reference,
      review, outcome:{...section('Outcome'),'Rep Name':sale.repName,'Sale Submission Path':path}, project:section('Project Details'), grid:section('Grid Details'), products:[], price, extras:[], documents:[], outstanding:sale.awaitingFinance?["Awaiting Finance Approval"]:[]};
    orders.set(id,{id,fields,awaitingFinance:Boolean(sale.awaitingFinance),orderStatus:sale.awaitingFinance?'Awaiting Finance Approval':sale.path==='approved'?'New Order':'Management review',documents:[],
      contracts:sale.signed?[{systemType:profile.systemType,price,products:[]}]:[],saleSubmissions:[snapshot],submissionHistory:[{at:sale.at,path}]});
  }
  return [...orders.values()];
}
