"use client";

import { useRef, useState } from "react";
import "./order-review.css";
import { isBlank } from "./client-requirements";

type ReviewField = { id: string; label: string; value: string };
export type OrderStep = { title: string; items: ReviewField[] };

export function reviewGroups(step: OrderStep) {
  const numbered = step.items.map((field,offset) => ({field,offset}));
  return ["Recorded","Not Recorded"].map((title,i) => {
    const fields = numbered.filter(({field}) => isBlank(field.value) === (i === 1));
    const confirmation = {
      id:"confirm-"+step.title+"-"+title,
      label:i ? "I understand these fields are missing and confirm I left them blank on purpose."
        : "I confirm these details match the order.",
      value:JSON.stringify(fields.map(({field}) => field))
    };
    return {title,fields,confirmation};
  });
}

export function OrderReview({steps, index, checked, onCheck, onBack, onAdvance, onSave, blocked, editor}: {
  blocked: boolean; editor?: React.ReactNode;
  steps: OrderStep[]; index: number; checked: (field: ReviewField) => boolean;
  onCheck: (field: ReviewField, value: boolean) => void; onBack: (index: number) => void; onAdvance: () => void; onSave: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [saving,setSaving] = useState(false);
  function confirmAction(save: boolean) {
    setSaving(save);
    dialog.current?.showModal();
  }
  const step = steps[index];
  const firstNumber = steps.slice(0,index).reduce((sum,entry) => sum + entry.items.length, 1);
  const next = steps[index + 1]?.title ?? "Final Declaration";
  const count = step.items.filter(checked).length;
  const groups = reviewGroups(step);
  const ready = !blocked && count > 0 && count === step.items.length &&
    groups.every(group => !group.fields.length || checked(group.confirmation));
  return <section className="order-review">
    <nav aria-label="Order review sections">{steps.map((entry,i) =>
      <button key={entry.title} type="button" disabled={i >= index} aria-current={i === index ? "step" : undefined} onClick={() => onBack(i)}>
        <span>{String(i+1).padStart(2,"0")}</span>{entry.title}</button>)}</nav>
    <section className="order-review-panel" aria-label={step.title}>
      <section className="review-details-card"><header><h2>{step.title}</h2></header>
      <dl>{step.items.map((field,i) => <div key={field.id}><dt><span className="review-field-number">{firstNumber+i}</span>{field.label}</dt><dd>{field.value || "Not recorded"}</dd></div>)}</dl></section>
      {editor}
      <section className="review-checklist-card" aria-label="Rep checklist">
        <h3>Rep checklist</h3>
        <div className="review-groups">
          {groups.map(({title,fields,confirmation}) => {
            const complete = !(blocked && title === "Not Recorded") && fields.every(({field}) => checked(field));
            return <fieldset key={title}>
              <legend>{title} ({fields.length})</legend>
              {fields.length ? <>
                <div className="review-fields">
                  {fields.map(({field,offset}) => <label className="review-check" key={field.id}>
                    <span className="review-field-number">{firstNumber+offset}</span>
                    <span>{field.label}</span>
                    <input type="checkbox" disabled={blocked && title === "Not Recorded"} checked={checked(field)} onChange={e => {
                      if (checked(confirmation)) onCheck(confirmation,false);
                      onCheck(field,e.currentTarget.checked);
                    }} />
                  </label>)}
                </div>
                <label className="review-check review-confirm">
                  <input type="checkbox" disabled={!complete} checked={complete && checked(confirmation)}
                    onChange={e => onCheck(confirmation,e.currentTarget.checked)} />
                  <span>{blocked && title === "Not Recorded" ? "Complete the required items before confirming any blanks." : confirmation.label}</span>
                </label>
              </> : <p>{title === "Recorded" ? "No recorded fields." : "No blank fields."}</p>}
            </fieldset>;
          })}
        </div>
      <footer><span aria-live="polite">{count} of {step.items.length} checked</span>
        <div className="review-footer-actions"><button type="button" disabled={!ready} onClick={() => confirmAction(true)}>Confirm and save</button>
        <button type="button" disabled={!ready} onClick={() => confirmAction(false)}>Continue to {next}</button></div></footer></section>
      <dialog ref={dialog} aria-label="Confirm section review">
        <h3>Confirm {step.title}</h3><p>{saving ? "Save this confirmed section and return to Incomplete Orders? You can resume at "+next+"." : "You have checked all "+count+" fields. Continue to "+next+"?"}</p>
        {groups[1].fields.length > 0 && <p>Intentionally left blank: {groups[1].fields.map(({field}) => field.label).join(", ")}.</p>}
        <form method="dialog"><button autoFocus>Keep reviewing</button>
          <button disabled={!ready} onClick={() => {dialog.current?.close(); if (saving) onSave(); else onAdvance();}} type="button">{saving ? "Yes, save draft" : "Confirm and continue"}</button></form>
      </dialog>
    </section>
  </section>;
}
