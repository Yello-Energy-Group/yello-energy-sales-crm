export const stages = [
  'Submitted', 'Reviewing', 'Approved', 'Job Schedule', 'Job Booked',
  'Partial Complete', 'Install Complete', 'Invoice Sent', 'Payment Complete', 'Meter Complete'
];

export function progress(record) {
  const dates = record.progressDates || {};
  const current = stages.findLast(stage => dates[stage] || stage === record.orderStatus);
  return current || (record.id.startsWith('sales-local-') || record.orderStatus === 'New Order' ? 'Submitted' : 'Awaiting update');
}
