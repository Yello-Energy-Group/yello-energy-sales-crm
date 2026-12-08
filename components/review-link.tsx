import type { ComponentProps } from "react";
import NextLink from "next/link";
import { hostedReview } from "@/lib/hosting/profile";

export default function ReviewLink(props: ComponentProps<"a"> & { href: string }) {
  return hostedReview ? <a {...props} /> : <NextLink {...props} />;
}
