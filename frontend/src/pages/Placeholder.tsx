import { Hammer } from "lucide-react";
import type { ReactNode } from "react";

import { PageHeader } from "../components/layout/PageHeader";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/States";

interface PlaceholderPageProps {
  title: string;
  description: string;
  milestone: string;
  icon?: ReactNode;
}

/** Temporary page for screens built in later milestones. Shows no data. */
export function PlaceholderPage({ title, description, milestone, icon }: PlaceholderPageProps) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <Card>
        <EmptyState
          icon={icon ?? <Hammer className="size-6" aria-hidden />}
          title={`Coming in milestone ${milestone}`}
          description="This screen's layout and navigation are in place. Its features will be connected to the UseItUp API in the next milestones."
        />
      </Card>
    </>
  );
}
