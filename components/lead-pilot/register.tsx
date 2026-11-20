import { isLocalDemoId } from "@/lib/leads/pilot/local-demo";
import { cookies } from "next/headers";
import { PilotFailure, pilotConfig, pilotCookie, pilotLeads, pilotReps, pilotRole, validToken, type ManagementLead, type PilotRep, type RepLead } from "@/lib/leads/pilot/server";
import { isPilotItem, isTerminalStatus, isUuid, pilotPath, pilotStatuses, unavailablePilotItem, type PilotRole } from "@/lib/leads/pilot/values";
import { RestoreNavigation } from "./restore-navigation";
import styles from "./register.module.css";

export type PilotQuery = Record<string, string | string[] | undefined>;

const notices = {
  login: "Sign-in failed. Check your details and try again.",
  throttled: "Too many sign-in attempts. Wait a few minutes before trying again.",
  session: "Your session has ended. Sign in again.",
  forbidden: "Pilot access is unavailable for this account or record.",
  stale: "This lead has changed. Review the current values before saving again.",
  invalid: "This change is unavailable. Review the allowed values.",
  unavailable: "The lead register is temporarily unavailable.",
  saved: "Lead updated.",
} as const;

function messageFor(value: unknown) {
  return typeof value === "string" && Object.hasOwn(notices, value) ? notices[value as keyof typeof notices] : undefined;
}

function Fields({ role, item, run, revision }: { role: PilotRole; item?: string; run?: string; revision?: string }) {
  return <>
    <input type="hidden" name="role" value={role} />
    {item && <input type="hidden" name="item" value={item} />}
    {run && <input type="hidden" name="run" value={run} />}
    {revision && <input type="hidden" name="revision" value={revision} />}
  </>;
}

function SignIn({ role, item, run }: { role: PilotRole; item?: string; run?: string }) {
  return <section className={styles.panel} aria-labelledby="sign-in-heading">
    <h2 id="sign-in-heading">Sign in</h2>
    <form className={styles.login} action="/api/lead-pilot/session" method="post">
      <Fields role={role} item={item} run={run} />
      <input type="hidden" name="action" value="login" />
      <label>Email<input type="email" name="email" autoComplete="username" required /></label>
      <label>Password<input type="password" name="password" autoComplete="current-password" required /></label>
      <button type="submit">Sign in</button>
    </form>
  </section>;
}

function SignOut({ role }: { role: PilotRole }) {
  return <form action="/api/lead-pilot/session" method="post">
    <Fields role={role} />
    <input type="hidden" name="action" value="logout" />
    <button className={styles.secondary} type="submit">Sign out</button>
  </form>;
}

function Bill({ amount }: { amount: string | null }) {
  return amount === null ? "Not recorded" : `$${amount}`;
}

function SalesDate({ date }: { date: string | null }) {
  if (!date) return <>Not recorded</>;
  const [year, month, day] = date.split("-");
  return <time dateTime={date}>{day}/{month}/{year}</time>;
}

function List({ leads, role, run }: { leads: RepLead[]; role: PilotRole; run?: string }) {
  return <section className={styles.panel} aria-labelledby="lead-register-heading">
    <h2 id="lead-register-heading">Lead Register</h2>
    {leads.some(lead => lead.localDemo) && <p>{leads.length} prospects</p>}
    {leads.length === 0 ? <p>No leads available.</p> : <div className={styles.tableFrame}>
      <table>
        <thead><tr><th scope="col">Migration Reference</th><th scope="col">Lead Status</th><th scope="col">Sales Date</th><th scope="col">Bill Amount</th><th scope="col">Documents Given</th>{role === "management" && <th scope="col">Lead Owner</th>}</tr></thead>
        <tbody>{leads.map((lead) => <tr key={lead.itemId}>
          <th scope="row"><a href={pilotPath(role, lead.itemId, run)}>{lead.migrationRef}</a></th>
          <td>{lead.status ?? "Unset"}</td><td><SalesDate date={lead.salesDate} /></td><td><Bill amount={lead.billAmount} /></td><td>{lead.documentCount}</td>
          {"ownerLabel" in lead && <td>{(lead as ManagementLead).ownerLabel ?? "Unassigned"}</td>}
        </tr>)}</tbody>
      </table>
    </div>}
  </section>;
}

function Detail({ lead, role, run, choices }: { lead: RepLead; role: PilotRole; run?: string; choices: PilotRep[] }) {
  const management = "ownerId" in lead ? lead as ManagementLead : undefined;
  const props = { role, item: lead.itemId, run, revision: lead.revision };
  const terminal = isTerminalStatus(lead.status);
  return <section className={styles.panel} aria-labelledby="lead-detail-heading">
    <a className={styles.back} href={pilotPath(role, undefined, run)}>← Back to Lead Register</a>
    <h2 id="lead-detail-heading">{lead.migrationRef}</h2>
    <dl className={styles.facts}>
      <div><dt>Lead ID</dt><dd>{lead.itemId}</dd></div>
      <div><dt>Sales Date</dt><dd><SalesDate date={lead.salesDate} /></dd></div>
      <div><dt>Source Status</dt><dd>{lead.sourceStatus}</dd></div>
      <div><dt>Bill Amount</dt><dd><Bill amount={lead.billAmount} /></dd></div>
      <div><dt>Documents Given</dt><dd>{lead.documentCount}</dd></div>
      {terminal && <div><dt>Lead Status</dt><dd>{lead.status}</dd></div>}
    </dl>
    {lead.localDemo && <p>Demo prospect · Unassigned · Read-only</p>}
    {!terminal && !lead.localDemo && <form className={styles.edit} action="/api/lead-pilot/edit" method="post">
      <Fields {...props} />
      <input type="hidden" name="field" value="status" />
      <label>Lead Status<select name="value" defaultValue={lead.status ?? ""} required={role === "rep"}>
        <option value="" disabled={role === "rep"}>Unset</option>
        {pilotStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
      </select></label>
      <button type="submit">Save status</button>
    </form>}
    {management && !lead.localDemo && <>
      <form className={styles.edit} action="/api/lead-pilot/edit" method="post">
        <Fields {...props} />
        <input type="hidden" name="field" value="owner" />
        <label>Lead Owner<select name="value" defaultValue={management.ownerId ?? ""} disabled={choices.length === 0 && management.ownerId === null}>
          <option value="">Unassigned</option>
          {management.ownerId && !choices.some((rep) => rep.id === management.ownerId) && <option value={management.ownerId} disabled>{management.ownerLabel ?? "Unavailable rep"}</option>}
          {choices.map((rep) => <option key={rep.id} value={rep.id}>{rep.label}</option>)}
        </select></label>
        <button type="submit" disabled={choices.length === 0 && management.ownerId === null}>Save owner</button>
      </form>
      {!run && <form className={styles.edit} action="/api/lead-pilot/edit" method="post">
        <Fields {...props} />
        <input type="hidden" name="field" value="cost" />
        <label>Lead Cost<input name="value" inputMode="decimal" pattern="[0-9]+(\.[0-9]+)?" defaultValue={management.leadCost ?? ""} placeholder="Not recorded" /></label>
        <button type="submit">Save cost</button>
      </form>}
    </>}
  </section>;
}

export async function LeadPilotRegister({ role, query }: { role: PilotRole; query: PilotQuery }) {
  const config = pilotConfig();
  const localRegister = role === "management" && query.run === undefined;
  const item = isPilotItem(query.leadId) || (localRegister && isLocalDemoId(query.leadId)) ? query.leadId : undefined;
  const destination = query.leadId === undefined ? undefined : item ?? unavailablePilotItem;
  const run = isUuid(query.run) ? query.run : undefined;
  const token = (await cookies()).get(pilotCookie)?.value;
  const title = role === "management" ? "Lead Management" : "My Lead Management";
  let message: string | undefined = messageFor(query.notice);
  let content;
  let signedIn = false;
  if (query.run !== undefined && !run) {
    message = "Invalid rehearsal link.";
  } else if (!config) {
    message = notices.unavailable;
  } else if (!validToken(token)) {
    content = <SignIn role={role} item={destination} run={run} />;
  } else {
    signedIn = true;
    try {
      const actualRole = await pilotRole(config, token);
      if (actualRole !== role) {
        message = notices.forbidden;
        content = <a href={pilotPath(actualRole, destination, run)}>{destination ? "Open requested lead" : "Open your Lead Register"}</a>;
      } else {
        const records = query.leadId !== undefined && !item ? [] : role === "rep"
          ? await pilotLeads(config, token, "rep", item)
          : await pilotLeads(config, token, "management", item, localRegister);
        if (query.leadId === undefined) {
          content = <List leads={records} role={role} run={run} />;
        } else if (records[0]) {
          const choices = role === "management" && !records[0].localDemo ? await pilotReps(config, token) : [];
          content = <Detail lead={records[0]} role={role} run={run} choices={choices} />;
        } else {
          message = "Lead unavailable.";
          content = <a href={pilotPath(role, undefined, run)}>Back to Lead Register</a>;
        }
      }
    } catch (error) {
      const outcome = error instanceof PilotFailure ? error.outcome : "unavailable";
      message = notices[outcome];
      if (outcome === "session" || outcome === "forbidden") content = <SignIn role={role} item={destination} run={run} />;
    }
  }
  return <main className={styles.workspace}>
    <RestoreNavigation />
    <header className={styles.header}><h1>{title}</h1>{signedIn && <SignOut role={role} />}</header>
    {message && <p className={styles.notice} role="status">{message}</p>}
    {content}
  </main>;
}
