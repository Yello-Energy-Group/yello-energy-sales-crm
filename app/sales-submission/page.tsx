"use client";
import { Suspense } from "react";
import { ClientProfileWorkspace } from "@/app/client-profile/page";
import { SalesWorkspace } from "@/components/sales-workspace";

export default function SalesSubmissionPage(){
  return <Suspense fallback={null}><SalesWorkspace page="assignment">
    <ClientProfileWorkspace mode="sales-submission"/>
  </SalesWorkspace></Suspense>;
}
