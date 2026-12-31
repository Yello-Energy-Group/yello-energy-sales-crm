"use client";

import { useEffect, useState } from "react";
import { dealWork, writeDealWork, type DealWorkItem } from "@/lib/deal-reminders";
import { dealStatusLabel } from "@/lib/deal-outcome";
import type { Deal } from "@/lib/preview-deals";
import styles from "./deals.module.css";

type Assessment = NonNullable<DealWorkItem["assessment"]>;
const blank = { words: "", trigger: "", approach: "", cue: "", missing: "", reply: "", impact: "", close: "", strategy: "", bundle: "", agreement: "" };
type Field = keyof typeof blank;
type Answers = Record<Field, string>;
type Prompt = { key: Field; title: string; choices?: string[]; hint?: string };
const steps: { name: string; prompts: Prompt[] }[] = [
  { name: "Listen", prompts: [
    { key: "words", title: "Summarise what the client wanted.", hint: "Use the words you heard on the phone.", choices: ["Lower my bills", "Backup during outages", "Compare an existing quote", "Add to my existing system"] },
    { key: "trigger", title: "Why are they looking now?", hint: "Ask: What first got you thinking about solar or storage?", choices: ["Recent bill", "Power outage", "Friend installed a system", "Planning an EV", "Still to ask"] },
    { key: "approach", title: "How did you approach the call?", choices: ["Friendly and conversational", "Professional and direct", "Technical and detailed", "Unsure how to approach them"] },
  ] },
  { name: "Investigate", prompts: [
    { key: "cue", title: "What did you hear that deserves another question?", hint: "Pick an observation. A pause on its own tells you very little.", choices: ["Paused at the price", "Mentioned a friend’s system", "Kept comparing brands", "Asked about another quote", "Wanted to check with someone", "No clear clue yet"] },
    { key: "missing", title: "What might that mean?", hint: "This is your working theory until the client confirms it.", choices: ["Upfront price may matter", "May want a similar result", "May need proof of value", "Someone else may be involved", "Still unclear"] },
    { key: "reply", title: "What did the client actually say when you checked?", choices: ["Still to ask", "Client preferred not to discuss"] },
  ] },
  { name: "Plan", prompts: [
    { key: "impact", title: "What need should the proposal solve?", choices: ["Reduce evening grid use", "Keep essential equipment running", "Stay within a stated budget", "Confirm the need on the next call"] },
    { key: "close", title: "What do you think would help this client decide?", choices: ["Clear installed price", "Like-for-like comparison", "Proof the system will meet their needs", "Include another decision-maker", "Ask what is holding them back"] },
    { key: "strategy", title: "What strategy will you take?", choices: ["Show a base option and one upgrade", "Compare both quotes together", "Walk through the design", "Arrange a follow-up call"] },
  ] },
  { name: "Bundle & agree", prompts: [
    { key: "bundle", title: "Would bundling an upgrade help this client?", hint: "Name the benefit and what must be checked. A smaller option is a valid outcome.", choices: ["Keep the base system", "Compare battery storage for evening use", "Check backup for essential loads", "Explore EV charging around parking times", "Allow for an upgrade later"] },
    { key: "agreement", title: "What happens next?", hint: "Record what the client agreed, who owns it and when. If there is no agreement yet, say what you still need to ask." },
  ] },
];
const questions: Record<string, string> = {
  "Paused at the price": "How does that figure sit with what you had in mind? Which part would you like to talk through?",
  "Mentioned a friend’s system": "What did you like about their setup? What would you want yours to do differently?",
  "Kept comparing brands": "What matters to you about that brand? How would you judge whether another option could do the job?",
  "Asked about another quote": "What did you like in that quote, and what would you still like explained?",
  "Wanted to check with someone": "Who else would you like involved, and what will they want to understand?",
};
const prompts = steps.flatMap(step => step.prompts);
const when = new Intl.DateTimeFormat("en-AU", { dateStyle: "medium", timeStyle: "short", timeZone: "Australia/Sydney" });
function historyFor(deal: Deal) {
  return dealWork(deal.rep).filter(item => item.dealId === deal.id && item.assessment);
}
function answersFor(saved?: Assessment): Answers {
  const result = { ...blank };
  for (const { key } of prompts) result[key] = saved?.[key] ?? "";
  return result;
}

export function ClientAssessment({ deal, management }: { deal: Deal; management: boolean }) {
  const [history, setHistory] = useState<DealWorkItem[]>([]);
  const [draft, setDraft] = useState<Answers | null>(null);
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
  const firstOpen = steps.findIndex(step => step.prompts.some(({ key }) => !answers[key].trim()));
  const limit = firstOpen < 0 ? steps.length : firstOpen;
  const index = Math.min(position ?? latest?.assessment?.checkpoint ?? 0, limit);
  const step = steps[index];
  const dirty = prompts.some(({ key }) => answers[key].trim() !== (latest?.assessment?.[key] ?? ""));
  const followUp = answers.close === "Like-for-like comparison" ? "Ask which inclusions they want compared, then check both quotes on those points." : answers.close === "Clear installed price" ? "Ask which amount they feel comfortable discussing. Show what the base option includes before pricing extras." : answers.close === "Include another decision-maker" ? "Ask who should join the next call and which questions each person wants answered." : "Ask: If we could deliver that result, what difference would it make? What else would you need before deciding?";
  const question = questions[answers.cue] ?? "You mentioned " + (answers.trigger && answers.trigger !== "Still to ask" ? answers.trigger.toLowerCase() : "looking into energy options") + ". What would you most like to change?";
  function answer(key: Field, value: string) {
    if (!draft) setBase(latest?.id);
    setDraft({ ...answers, [key]: value });
    setMessage("");
  }
  function save() {
    if (draft && historyFor(deal)[0]?.id !== base) {
      setMessage("A newer version was saved. Review the history, then use the latest answers to continue.");
      return;
    }
    try {
      writeDealWork({
        id: crypto.randomUUID(), created: new Date().toISOString(), dealId: deal.id, rep: deal.rep, client: deal.client,
        actor: management ? "Management" : deal.rep, type: "Client Assessment", action: "", note: "",
        activity: index === steps.length ? "Investigation completed · " + answers.agreement : "Investigation saved · " + step.name,
        assessment: { ...answers, checkpoint: index, stage: dealStatusLabel(deal.stage), system: deal.system },
      });
      setDraft(null);
      setMessage("Saved to Deal Activity.");
    } catch { setMessage("Could not save. Your answers are still here."); }
  }
  return <section className={styles.discovery}>
    <header><h3>Client Investigation</h3><p>{dealStatusLabel(deal.stage)} · {deal.system}</p></header>
    <nav className={styles.investigationPath} aria-label="Investigation steps">
      {[...steps.map(s => s.name), "Review"].map((name, i) => <button type="button" key={name} disabled={i > limit}
        aria-current={i === index ? "step" : undefined} onClick={() => { setPosition(i); setMessage(""); }}>{i + 1}. {name}</button>)}
    </nav>
    {step ? <div className={styles.investigationFields}>{step.prompts.map(prompt => <fieldset key={prompt.key}>
      <legend>{prompt.title}</legend>
      {prompt.hint && <small>{prompt.hint}</small>}
      {prompt.key === "strategy" && <p className={styles.callPrompt}>{followUp}</p>}
      {prompt.key === "bundle" && <p className={styles.callPrompt}><strong>Client need to check against</strong> · {answers.impact}</p>}
      {prompt.key === "reply" && <p className={styles.callPrompt}><strong>Ask on the phone</strong> “{question}”</p>}
      {prompt.choices && <div className={styles.investigationChoices}>{prompt.choices.map(choice => <button type="button" key={choice}
        aria-pressed={answers[prompt.key] === choice} onClick={() => answer(prompt.key, choice)}>{choice}</button>)}</div>}
      <textarea aria-label={prompt.title} rows={2} placeholder="Write your response" value={answers[prompt.key]} onChange={e => answer(prompt.key, e.target.value)} />
    </fieldset>)}</div> : <div><h4>Call review</h4><dl>{prompts.map(({ key, title }) => <div key={key}><dt>{title}</dt><dd>{answers[key]}</dd></div>)}</dl></div>}
    {step && <button type="button" disabled={index >= limit} onClick={() => { setPosition(index + 1); setMessage(""); }}>Continue →</button>}
    <button type="button" disabled={!answers.words.trim() || (!dirty && index === latest?.assessment?.checkpoint)}
      onClick={save}>{step ? "Save progress" : "Save completed investigation"}</button>
    {draft && <button type="button" onClick={() => { setDraft(null); setPosition(null); setMessage(""); }}>Use latest saved answers</button>}
    {message && <p role="status">{message}</p>}
    <details><summary>Assessment history ({history.length})</summary>{history.map(entry => <article key={entry.id}>
      <h4>{when.format(new Date(entry.created))} · {entry.actor} · {entry.assessment?.stage}</h4>
      <p>{entry.assessment?.system}</p>
      <dl>{prompts.filter(({ key }) => entry.assessment?.[key]).map(({ key, title }) => <div key={key}><dt>{title}</dt><dd>{entry.assessment?.[key]}</dd></div>)}</dl>
    </article>)}</details>
  </section>;
}
