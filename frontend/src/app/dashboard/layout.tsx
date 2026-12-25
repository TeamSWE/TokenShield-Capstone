import React from "react";
import { AppShell } from "@/components/AppShell";
import { TokenShieldProvider } from "@/components/TokenShieldContext";
import { ProjectProvider } from "@/lib/project-context";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <ProjectProvider>
      <TokenShieldProvider>
        <AppShell>{children}</AppShell>
      </TokenShieldProvider>
    </ProjectProvider>
  );
}
