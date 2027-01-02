import { useEffect, useState } from "react";
import type { Notification } from "./notifications";
import { hostedReview } from "./hosting/profile";
import { jackPreviewOrders, type RequestOrder } from "@/public/work-sales/jack-preview-orders.js";

export function useRepRequests(rep?:string) {
  const [result,setResult] = useState<{rep:string; items:Notification[]}>();
  useEffect(() => {
    if (!rep || hostedReview || !["localhost","127.0.0.1"].includes(location.hostname)) return;
    const controller = new AbortController();
    let busy = false;
    async function refresh() {
      if (!rep || busy) return;
      busy = true;
      try {
        const response = await fetch("/api/sales-orders/clients?" + new URLSearchParams({rep,pending:"rep"}),
          {cache:"no-store",signal:controller.signal});
        if (!response.ok) {
          if (response.status === 403) setResult(undefined);
          return;
        }
        const {records}:{records:RequestOrder[]} = await response.json();
        if (process.env.NODE_ENV === "development" && rep === "Jack") records.push(...jackPreviewOrders());
        const items = records.flatMap(order => order.repRequests.map(q => ({
          id:["rep-response",order.id,q.id,q.at].join("-"),
          title:"Rep Response · " + (order.fields["Preferred Name"] || order.id),
          message:"Check your Approvals conversations for this order and reply there.",
          at:q.at,
          href:"/sales-submission?" + new URLSearchParams({rep,progressOrder:order.id})
        })));
        if (!controller.signal.aborted) setResult({rep,items});
      } catch {
        // Keep pending requests visible through temporary connection failures.
      } finally { busy = false; }
    }
    void refresh();
    const timer = window.setInterval(refresh,30000);
    window.addEventListener("focus",refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus",refresh);
    };
  },[rep]);
  return result && result.rep === rep ? result.items : [];
}
