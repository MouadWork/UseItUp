import { ArrowLeft, Compass } from "lucide-react";

import { ButtonLink } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/States";

export function NotFoundPage() {
  return (
    <Card className="mx-auto max-w-lg">
      <EmptyState
        icon={<Compass className="size-6" aria-hidden />}
        title="Page not found"
        description="The page you're looking for doesn't exist or has moved."
        action={
          <ButtonLink to="/" variant="secondary" icon={ArrowLeft}>
            Back to dashboard
          </ButtonLink>
        }
      />
    </Card>
  );
}
