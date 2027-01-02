export function RepSidebarFooter({rep}: {rep:string}) {
  return <footer className="cp-rep-footer">
    <div className="cp-sidebar-message"><span>YOUR CLIENT. YOUR NEXT MOVE.</span><strong>We&apos;ll Keep the Path Clear.</strong></div>
    <div className="cp-user"><b>{rep[0]}</b><div><strong>{rep}</strong><span>Sales Representative</span></div></div>
  </footer>;
}
