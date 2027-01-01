"use client";

import { useEffect, useState } from "react";
import { dealWork, writeDealWork, type DealWorkItem } from "@/lib/deal-reminders";
import { dealStatusLabel } from "@/lib/deal-outcome";
import type { Deal } from "@/lib/preview-deals";
import { routeOptions, salesRoute, traceSalesRoute } from "./sales-route";
import styles from "./deals.module.css";

type Assessment = NonNullable<DealWorkItem["assessment"]>;
const blank = { words: "", trigger: "", approach: "", cue: "", missing: "", reply: "", impact: "", close: "", strategy: "", bundle: "", agreement: "" };
type Field = keyof typeof blank;
type Answers = Record<Field, string>;
type Prompt = { key: Field; title: string; choices: string[]; hint: string };
const steps: { name: string; prompts: Prompt[] }[] = [
  { name: "Listen", prompts: [
    { key: "words", title: "Client request", hint: "Use the client's own words. What did they ask you to help with when the call began?", choices: ["Lower bills", "Backup power", "Compare quotes", "Expand system", "Charge EV", "Add storage", "Heat pump", "Go electric"] },
    { key: "trigger", title: "Reason for enquiring now", hint: "Ask what first got them looking. Record the bill, event or conversation they mention.", choices: ["High bill", "Power outage", "Friend's system", "New EV", "Moving house", "Still to ask", "Renovation", "New home"] },
    { key: "approach", title: "Your approach to the call", hint: "Describe how you spoke with the client and how they responded. Did they open up or ask for more detail?", choices: ["Friendly", "Direct", "Technical", "Listened first", "Asked questions", "Unsure", "Reassuring", "Consultative"] },
  ] },
  { name: "Investigate", prompts: [
    { key: "cue", title: "Clue to follow up", hint: "Record a specific comment, repeated question or hesitation you noticed during the call.", choices: ["Price pause", "Friend's system", "Brand focus", "Other quote", "Checking first", "No clue yet", "Install timing", "Roof concerns"] },
    { key: "missing", title: "Possible explanation", hint: "Write what you think that clue could mean and what you still need to check with the client.", choices: ["Budget limit", "Similar result", "Value unclear", "Shared decision", "Timing issue", "Still unclear", "Space limits", "Needs advice"] },
    { key: "reply", title: "Client's answer", hint: "Ask a follow-up question and capture their reply in their own words. Choose Still to ask if you haven't checked yet.", choices: ["Budget confirmed", "Timing confirmed", "Brand preference", "Needs comparison", "Still to ask", "Kept private", "Roof concern", "Backup needed"] },
  ] },
  { name: "Plan", prompts: [
    { key: "impact", title: "Need the proposal should meet", hint: "Describe the result the client wants, such as keeping the fridge running during an outage.", choices: ["Evening savings", "Essential backup", "Stay on budget", "EV charging", "Daytime use", "To confirm", "Future capacity", "Lower exports"] },
    { key: "close", title: "What would help them decide", hint: "Record the question, comparison or evidence the client needs before making a decision.", choices: ["Installed price", "Compare quotes", "System fit", "Joint call", "Warranty details", "Ask client", "Install date", "Finance options"] },
    { key: "strategy", title: "Your plan for the next conversation", hint: "Pick the actions that address their main concern. Explain what you'll show or ask.", choices: ["Show options", "Compare quotes", "Explain design", "Book call", "Check budget", "Share specs", "Check layout", "Model savings"] },
  ] },
  { name: "Bundle & agree", prompts: [
    { key: "bundle", title: "Upgrade fit", hint: "Explain how an upgrade would help with a need the client mentioned. If the base system meets that need, record that here.", choices: ["Base only", "Add battery", "Add backup", "EV charger", "Future upgrade", "More panels", "Smart meter", "Load control"] },
    { key: "agreement", title: "Agreed next step", hint: "Record what you agreed, who will do it and when. If the next step is still open, write the question you'll ask.", choices: ["Send quote", "Book visit", "Share bill", "Follow-up call", "Review options", "Still open", "Send specs", "Check finance"] },
  ] },
];
const questions: Record<string, string> = {
  "Paused at the price": "How does that figure sit with what you had in mind? Which part would you like to talk through?",
  "Price pause": "How does that figure sit with what you had in mind? Which part would you like to talk through?",
  "Mentioned a friend’s system": "What did you like about their setup? What would you want yours to do differently?",
  "Friend's system": "What did you like about their setup? What would you want yours to do differently?",
  "Kept comparing brands": "What matters to you about that brand? How would you judge whether another option could do the job?",
  "Brand focus": "What matters to you about that brand? How would you judge whether another option could do the job?",
  "Asked about another quote": "What did you like in that quote, and what would you still like explained?",
  "Other quote": "What did you like in that quote, and what would you still like explained?",
  "Wanted to check with someone": "Who else would you like involved, and what will they want to understand?",
  "Checking first": "Who else would you like involved, and what will they want to understand?",
};
const prompts = steps.flatMap(step => step.prompts);
const when = new Intl.DateTimeFormat("en-AU", { dateStyle: "medium", timeStyle: "short", timeZone: "Australia/Sydney" });
function historyFor(deal: Deal) {
  return dealWork(deal.rep).filter(item => item.dealId === deal.id && item.assessment);
}
function splitAnswer(value: string, choices: string[]) {
  const lines = value.split("\n");
  const selected: string[] = [];
  let firstNote = 0;
  for (const line of lines) {
    const labels = line.split(",").map(label => label.trim());
    if (!labels.every(label => choices.includes(label))) break;
    selected.push(...labels);
    firstNote++;
  }
  return { selected, notes: lines.slice(firstNote).join("\n") };
}

function formatAnswer(selected: string[], notes: string) {
  return [selected.join(", "), notes].filter(Boolean).join("\n");
}

function answersFor(saved?: Assessment): Answers {
  const result = { ...blank };
  for (const { key, choices } of prompts) {
    const { selected, notes } = splitAnswer(saved?.[key] ?? "", choices);
    result[key] = formatAnswer(selected, notes);
  }
  return result;
}

const reviewChecks: { field: Field; label: string; advice: string }[] = [
  { field: "trigger", label: "Reason for enquiring", advice: "Ask what happened recently that made the client start looking." },
  { field: "reply", label: "Client’s own answer", advice: "Pick one clue from the call and ask the client what they meant. Record their answer or respect their choice to keep it private." },
  { field: "impact", label: "Desired result", advice: "Ask what the system needs to do on a typical day for the client to feel it was worth buying." },
  { field: "close", label: "Decision criteria", advice: "Ask what the client needs to see before they can choose an option." },
  { field: "agreement", label: "Agreed next step", advice: "Agree on one action together and record who will do it and when." },
];

function assessCall(answers: Answers) {
  const openAnswer = /^(still to ask|still open|to confirm|ask client|kept private|client preferred not to discuss|confirm the need on the next call|ask what is holding them back|unknown|unsure|not sure|not yet|tbd|n\/a|still unclear)\b/i;
  const checks = reviewChecks.map(check => {
    const answer = answers[check.field].trim();
    const open = answer.split(/,\s*|\n/).some(part => openAnswer.test(part.trim()));
    return { ...check, recorded: Boolean(answer) && !open };
  });
  const gap = checks.find(check => !check.recorded);
  return {
    checks,
    score: checks.filter(check => check.recorded).length,
    remark: gap?.advice ?? "Use the client’s stated goal and decision criteria to explain your recommendation, then follow through on the agreed next step.",
  };
}

const funnelStages = ["discovery", "identify", "assess", "propose", "negotiate", "closing", "submitCheck"];
type FunnelAnswers = NonNullable<Assessment["funnelAnswers"]>;
function funnelFor(saved?: Assessment): FunnelAnswers {
  if (saved?.funnelAnswers) return saved.funnelAnswers;
  const { trail } = traceSalesRoute(saved?.route ?? []);
  return Object.fromEntries(trail.map(({ key, reply }) => [key, { choice: reply, note: "" }]));
}

function funnelLesson(entries: FunnelAnswers, outcome: string) {
  if (outcome === "Sale Lost") return "Which question could have brought the deciding issue out earlier? Use the client’s reason to choose one for your next call.";
  if (outcome === "Sale Won") return "What helped this client commit? Carry that promise into the handover and use the same question to check what matters to your next client.";
  if (entries.propose?.choice === "Wrong solution" || entries.assess?.choice === "System misses the need") return "Before revising the proposal, ask which part missed the mark. Repeat the result the client wants and let them correct you.";
  if (entries.negotiate?.choice === "Needs another person") return "Ask who else will decide and what they need to see. Invite them to review the same offer.";
  if (entries.propose?.choice === "Price or scope concern" || entries.discovery?.choice === "Asks for a price first") return "A price question can mean a spending limit or a competing quote. Ask what the client is comparing before changing the offer.";
  if (entries.assess?.choice === "Evidence is missing") return "Agree who will send the missing evidence and when. Use it to check the fit before quoting.";
  if (entries.propose?.choice === "Meets their needs") return "The client sees the fit. Ask what they still need to feel comfortable making a decision.";
  if (entries.identify?.choice === "Client confirms the need") return "Use the client’s confirmed priority as the test for each product you recommend.";
  if (entries.discovery?.choice === "Says very little") return "Ask what first got them looking, then leave room for an answer. A pause alone does not tell you their budget.";
  return "Ask the client what a good result would look like. Capture their words so you can check your recommendation against them.";
}

const stageAdvice: Record<string, string> = {
  discovery: "Listen for what prompted the enquiry and capture the client’s own words.",
  identify: "Check which result matters most to the client.",
  assess: "Check whether the site and usage evidence support the client’s goal.",
  propose: "Ask which part of the recommendation fits and what they would change.",
  negotiate: "Find out what still stands between the client and a decision.",
  closing: "Confirm the client’s decision and the reason behind it.",
  submitCheck: "Check the signed scope and record what the project team needs for handover.",
};

export function ClientAssessment({ deal, management }: { deal: Deal; management: boolean }) {
  const [history, setHistory] = useState<DealWorkItem[]>([]);
  const [draft, setDraft] = useState<Answers | null>(null);
  const [funnel, setFunnel] = useState(true);
  const [reasonDraft, setReasonDraft] = useState<Assessment["outcomeReason"]>();
  const [funnelDraft, setFunnelDraft] = useState<FunnelAnswers | null>(null);
  const [reflectionDraft, setReflectionDraft] = useState<Assessment["stageReflections"]>();
  const [branchDraft, setBranchDraft] = useState<Record<string, string> | null>(null);
  const [base, setBase] = useState<string>();
  const [position, setPosition] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const refresh = () => setHistory(historyFor(deal));
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("deal-work-changed", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("deal-work-changed", refresh);
    };
  }, [deal.id, deal.rep]);
  const latest = history[0];
  const answers = draft ?? answersFor(latest?.assessment);
  const savedRoute = latest?.assessment?.route ?? [];
  const savedFunnel = funnelFor(latest?.assessment);
  const savedReflections = latest?.assessment?.stageReflections ?? {};
  const reflections = reflectionDraft ?? savedReflections;
  const entries = funnelDraft ?? savedFunnel;
  const branches = branchDraft ?? latest?.assessment?.funnelBranches ?? {};
  const stage = dealStatusLabel(deal.stage);
  const closing = entries.closing?.choice;
  const outcome = stage === "Sale Won" || stage === "Sale Lost" ? stage
    : closing === "Won · signed" ? "Sale Won" : closing === "Lost · declined" ? "Sale Lost"
    : !closing ? latest?.assessment?.outcomeReason?.outcome ?? "" : "";
  const savedReason = latest?.assessment?.outcomeReason;
  const activeReason = reasonDraft ?? savedReason;
  const reason = activeReason?.outcome === outcome ? activeReason.reason : "";
  const reasonMissing = Boolean(outcome && !reason.trim());
  const signals = new Set(prompts.flatMap(prompt => splitAnswer(answers[prompt.key], prompt.choices).selected));
  function beginFunnelEdit() {
    if (!draft) {
      setBase(latest?.id);
      setDraft({ ...answers });
    }

    setMessage("");
  }
  function reflect(key: string, field: "impression" | "note", value: string) {
    beginFunnelEdit();
    const updated = { ...reflections };
    const item = { ...(updated[key] ?? { impression: "", note: "" }), [field]: value };
    if (item.impression || item.note) updated[key] = item;
    else delete updated[key];
    setReflectionDraft(updated);
  }

  function pickBranch(key: string, choice: string, next: string) {
    beginFunnelEdit();
    const updated = { ...entries, [key]: { choice, note: entries[key]?.note ?? "" } };
    if (next === "closedLost") updated.closing = { choice: "Lost · declined", note: entries.closing?.note ?? "" };
    setFunnelDraft(updated);
    const targetStage = salesRoute[next].stage;
    if (targetStage) setBranchDraft({ ...branches, [targetStage]: next });
  }
  const firstOpen = steps.findIndex(step => step.prompts.some(({ key }) => !answers[key].trim()));
  const limit = firstOpen < 0 ? steps.length : firstOpen;
  const index = Math.min(position ?? latest?.assessment?.checkpoint ?? 0, limit);
  const step = steps[index];
  const review = assessCall(answers);
  const savedAnswers = answersFor(latest?.assessment);
  const dirty = JSON.stringify(reflections) !== JSON.stringify(savedReflections) || Boolean(outcome && reason.trim() !== (savedReason?.outcome === outcome ? savedReason.reason : "")) || JSON.stringify(entries) !== JSON.stringify(savedFunnel) || prompts.some(({ key }) => answers[key].trim() !== savedAnswers[key].trim());
  const decisionPoints = answers.close.split(/, |\n/);
  const followUp = ["Compare quotes", "Like-for-like comparison"].some(point => decisionPoints.includes(point)) ? "Ask which inclusions they want compared, then check both quotes on those points." : ["Installed price", "Clear installed price"].some(point => decisionPoints.includes(point)) ? "Ask which amount they feel comfortable discussing. Show what the base option includes before pricing extras." : ["Joint call", "Include another decision-maker"].some(point => decisionPoints.includes(point)) ? "Ask who should join the next call and which questions each person wants answered." : "Ask: If we could deliver that result, what difference would it make? What else would you need before deciding?";
  const question = answers.cue.split(/, |\n/).map(cue => questions[cue]).find(Boolean) ?? "You mentioned " + (answers.trigger && answers.trigger !== "Still to ask" ? answers.trigger.toLowerCase() : "looking into energy options") + ". What would you most like to change?";
  function answer(key: Field, value: string) {
    if (!draft) setBase(latest?.id);
    setDraft({ ...answers, [key]: value });
    setMessage("");
  }
  function toggleChoice(prompt: Prompt, choice: string) {
    const { selected, notes } = splitAnswer(answers[prompt.key], prompt.choices);
    const next = selected.includes(choice)
      ? selected.filter(label => label !== choice)
      : [...selected, choice];
    answer(prompt.key, formatAnswer(next, notes));
  }
  function save() {
    if (reasonMissing) { setFunnel(true); setMessage("Enter the reason for this outcome."); return; }
    if (draft && historyFor(deal)[0]?.id !== base) {
      setMessage("A newer version was saved. Review the history, then use the latest answers to continue.");
      return;
    }
    try {
      writeDealWork({
        id: crypto.randomUUID(), created: new Date().toISOString(), dealId: deal.id, rep: deal.rep, client: deal.client,
        actor: management ? "Management" : deal.rep, type: "Client Assessment", action: "", note: "",
        activity: funnel ? ["Sales funnel", outcome || "Responses saved", reason.trim()].filter(Boolean).join(" · ") : index === steps.length ? "Investigation completed · " + answers.agreement : "Investigation saved · " + step.name,
        assessment: { ...answers, route: savedRoute, funnelAnswers: entries, funnelBranches: branches, stageReflections: reflections, outcomeReason: outcome ? { outcome, reason: reason.trim() } : undefined, checkpoint: index, stage: dealStatusLabel(deal.stage), system: deal.system },
      });
      setDraft(null); setFunnelDraft(null); setBranchDraft(null); setReflectionDraft(undefined); setReasonDraft(undefined);
      setMessage("Saved to Deal Activity.");
    } catch { setMessage("Could not save. Your answers are still here."); }
  }
  return <section className={styles.discovery}>
    <header><h3>Client Investigation</h3><p>{dealStatusLabel(deal.stage)} · {deal.system}</p></header>
    <nav className={styles.investigationPath} aria-label="Investigation steps">
      <button type="button" aria-current={funnel ? "page" : undefined} onClick={() => setFunnel(true)}>Sales Funnel</button>
      {[...steps.map(s => s.name), "Review"].map((name, i) => <button type="button" key={name} disabled={i > limit}
        aria-current={!funnel && i === index ? "step" : undefined} onClick={() => { setFunnel(false); setPosition(i); setMessage(""); }}>{i + 1}. {name}</button>)}
    </nav>
    {funnel ? <section className={styles.salesFunnel} aria-label="Sales Funnel">
      {funnelStages.map((rootKey, index) => {
        const title = salesRoute[rootKey].stage!;
        const branch = branches[title];
        const keys = [rootKey, ...Object.keys(entries).filter(key => key !== rootKey && salesRoute[key]?.stage === title)];
        if (branch && salesRoute[branch]?.stage === title && !keys.includes(branch)) keys.push(branch);
        return <section key={rootKey} className={styles.flowStage}>
          <h4>{index + 1}. {title}</h4>
          <div>
          {keys.map(key => {
            const card = salesRoute[key];
            const entry = entries[key] ?? { choice: "", note: "" };
            return <div key={key} className={styles.flowQuestion}>
              <strong>{card.title}</strong><p>{card.question}</p>
              <div className={styles.branchChoices}>{routeOptions(key).map(([label, next, matches]) => (
                <button type="button" key={label} aria-pressed={entry.choice === label} onClick={() => pickBranch(key, label, next)}>
                  <strong>{label}</strong><span>→ {salesRoute[next].title}</span>
                  {matches?.some(signal => signals.has(signal)) && <small>Matches assessment</small>}
                </button>
              ))}</div>
              <textarea aria-label={title + " · " + card.title + " response"} rows={2} placeholder="Write the client’s response"
                value={entry.note} onChange={e => {
                  beginFunnelEdit();
                  setFunnelDraft({ ...entries, [key]: { ...entry, note: e.target.value } });
                }} />
            </div>;
          })}
          </div>
          <aside className={styles.funnelSummary} aria-label={title + " overall assessment"}>
            <h5>Overall assessment</h5>
            <div className={styles.reflectionBox}>
            <label>Your read of this stage
              <select aria-label={title + " · your impression"} value={reflections[rootKey]?.impression ?? ""}
                onChange={e => reflect(rootKey, "impression", e.target.value)}>
                <option value="">Select an impression</option>
                {["Positive", "Mixed signals", "Concerned", "Unsure", "Ready to proceed", "Follow-up needed"].map(value => <option key={value}>{value}</option>)}
              </select>
            </label>
            <label>What gave you that impression?
              <textarea aria-label={title + " · reflection"} rows={2} placeholder="What did you notice on the call?"
                value={reflections[rootKey]?.note ?? ""} onChange={e => reflect(rootKey, "note", e.target.value)} />
            </label>
            </div>
            {keys.filter(key => entries[key]?.choice || entries[key]?.note.trim()).map(key => {
              const { choice, note } = entries[key];
              const option = routeOptions(key).find(([label]) => label === choice);
              return <div key={key}>
                {choice && <strong>{choice}</strong>}
                {note.trim() && <p>{note}</p>}
                {option && <p>Next · {salesRoute[option[1]].question}</p>}
              </div>;
            })}
            {!keys.some(key => entries[key]?.choice || entries[key]?.note.trim()) && <p>{stageAdvice[rootKey]}</p>}
            {rootKey === "closing" && <>
      <label>Funnel outcome
        <select value={outcome === "Sale Won" ? "Won · signed" : outcome === "Sale Lost" ? "Lost · declined" : closing || ""}
          disabled={stage === "Sale Won" || stage === "Sale Lost"} onChange={e => {
            const choice = e.target.value;
            const selected = salesRoute.closing.options.find(([label]) => label === choice);
            if (selected) pickBranch("closing", choice, selected[1]);
          }}>
          <option value="" disabled>Awaiting decision</option>
          {salesRoute.closing.options.map(([label]) => <option key={label}>{label}</option>)}
        </select>
      </label>
      {outcome && <label><strong>Why was the deal {outcome === "Sale Won" ? "won" : "lost"}?</strong>
        <textarea required value={reason} rows={2} placeholder="Record the reason the client gave" onChange={e => {
          beginFunnelEdit(); setReasonDraft({ outcome, reason: e.target.value });
        }} /></label>}
              {outcome && <p>{funnelLesson(entries, outcome)}</p>}
            </>}
          </aside>
        </section>;
      })}
    </section> : step ? <div className={styles.investigationFields}>{step.prompts.map(prompt => <section key={prompt.key} aria-labelledby={'assessment-heading-' + prompt.key}>
      <h4 id={'assessment-heading-' + prompt.key}>{prompt.title}</h4>
      <p id={'assessment-help-' + prompt.key}>{prompt.hint}</p>
      {prompt.key === "strategy" && <p className={styles.callPrompt}>{followUp}</p>}
      {prompt.key === "bundle" && <p className={styles.callPrompt}><strong>Client need to check against</strong> · {answers.impact}</p>}
      {prompt.key === "reply" && <p className={styles.callPrompt}><strong>Ask on the phone</strong> “{question}”</p>}
      {prompt.choices && <div className={styles.investigationChoices}>{prompt.choices.map(choice => <button type="button" key={choice}
        aria-pressed={splitAnswer(answers[prompt.key], prompt.choices).selected.includes(choice)} onClick={() => toggleChoice(prompt, choice)}>{choice}</button>)}</div>}
      <textarea aria-label={prompt.title} aria-describedby={'assessment-help-' + prompt.key} rows={4} placeholder="Select choices or write your response" value={answers[prompt.key]} onChange={e => answer(prompt.key, e.target.value)} />
    </section>)}</div> : (
      <>
      <section className={styles.callScore}>
        <h4>Discovery score · {review.score} / {review.checks.length}</h4>
        <p>{review.remark}</p>
        <details>
          <summary>How the score works</summary>
          <p>This provisional score gives one point for each area with a recorded answer. An open answer earns zero until you clarify it.</p>
          <ul>{review.checks.map(check => <li key={check.field}>{check.label} · {check.recorded ? "Recorded" : "Open"}</li>)}</ul>
        </details>
      </section>
      <table className={styles.assessmentReview}>
        <caption>Call review</caption>
        <thead><tr><th scope="col">Heading</th><th scope="col">Response</th></tr></thead>
        <tbody>
          {prompts.map(({ key, title }) => (
            <tr key={key}>
              <th scope="row">{title}</th>
              <td>{answers[key]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </>
    )}
    {!funnel && step && <button type="button" disabled={index >= limit} onClick={() => { setPosition(index + 1); setMessage(""); }}>Continue →</button>}
    <button type="button" disabled={reasonMissing || (!Object.keys(reflections).length && !Object.keys(savedReflections).length && !outcome && !answers.words.trim() && !Object.values(entries).some(entry => entry.choice || entry.note.trim()) && !latest?.assessment?.funnelAnswers && !savedRoute.length) || (!dirty && index === latest?.assessment?.checkpoint)}
      onClick={save}>{funnel ? "Save funnel" : step ? "Save progress" : "Save completed investigation"}</button>
    {draft && <button type="button" onClick={() => { setDraft(null); setFunnelDraft(null); setBranchDraft(null); setReflectionDraft(undefined); setReasonDraft(undefined); setPosition(null); setMessage(""); }}>Use latest saved answers</button>}
    {message && <p role="status">{message}</p>}
    <details><summary>Assessment history ({history.length})</summary>{history.map(entry => <article key={entry.id}>
      <h4>{when.format(new Date(entry.created))} · {entry.actor} · {entry.assessment?.stage}</h4>
      <p>{entry.assessment?.system}</p>
      {entry.assessment?.outcomeReason && <p><strong>{entry.assessment.outcomeReason.outcome}</strong> · {entry.assessment.outcomeReason.reason}</p>}
      <dl>{Object.entries(entry.assessment?.stageReflections ?? {}).map(([key, item]) => <div key={key}><dt>{salesRoute[key]?.stage ?? key} · Rep assessment</dt><dd>{[item.impression, item.note].filter(Boolean).join("\n")}</dd></div>)}</dl>
      <dl>{Object.entries(funnelFor(entry.assessment)).filter(([, item]) => item.choice || item.note).map(([key, item]) => <div key={key}><dt>{salesRoute[key]?.title ?? key}</dt><dd>{[item.choice, item.note].filter(Boolean).join("\n")}</dd></div>)}</dl>
      <dl>{prompts.filter(({ key }) => entry.assessment?.[key]).map(({ key, title }) => <div key={key}><dt>{title}</dt><dd>{entry.assessment?.[key]}</dd></div>)}</dl>
    </article>)}</details>
  </section>;
}
