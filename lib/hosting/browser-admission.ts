import { useEffect, useRef } from "react";
import { hostedReview, sessionStatusPath, signInPath } from "./profile";

export class ReviewAccessError extends Error {
  constructor(public readonly kind: "inactive" | "excluded") {
    super(kind === "inactive" ? "Your Sales CRM session expired." : "Sales CRM reviewer access denied.");
  }
}

export function checkReviewResponse(response: Response) {
  if (hostedReview && response.status === 401) throw new ReviewAccessError("inactive");
  if (hostedReview && response.status === 403) throw new ReviewAccessError("excluded");
}

export function useReviewAdmission() {
  const generation = useRef(0);
  useEffect(() => () => { generation.current += 1; }, []);

  function cancel() {
    generation.current += 1;
  }

  async function open(onAdmitted: () => void) {
    if (hostedReview) {
      const attempt = ++generation.current;
      const result = await fetch(sessionStatusPath, { cache: "no-store" }).catch(() => null);
      if (attempt !== generation.current) return;
      if (result?.status !== 204) {
        window.location.assign(signInPath);
        return;
      }
    }
    onAdmitted();
  }

  return { open, cancel };
}
