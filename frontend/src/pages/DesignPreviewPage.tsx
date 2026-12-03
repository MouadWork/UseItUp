/**
 * Development-only design system preview (route /design, not in production builds).
 * Shows sample components; nothing here is user data.
 */
import { Bell, CircleCheck, Plus, Refrigerator, Save, ScanBarcode, Trash2 } from "lucide-react";
import { useState } from "react";

import { PageHeader } from "../components/layout/PageHeader";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card, SectionHeader } from "../components/ui/Card";
import { Dialog } from "../components/ui/Dialog";
import { InputField, SelectField } from "../components/ui/Field";
import { Alert, EmptyState, ErrorState, Skeleton, Spinner } from "../components/ui/States";
import { useToast } from "../components/ui/Toast";
import { useApi } from "../hooks/useApi";
import { ApiError } from "../lib/api";
import { api } from "../lib/endpoints";
import { PRIORITY_STYLES } from "../lib/labels";
import type { PriorityLevel } from "../types/api";

const PRIORITIES = Object.keys(PRIORITY_STYLES) as PriorityLevel[];

export function DesignPreviewPage() {
  const toast = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const health = useApi((signal) => api.health({ signal }), []);

  return (
    <>
      <PageHeader
        eyebrow="Development only"
        title="Design system preview"
        description="Sample components for reviewing the look and feel. Nothing on this page is user data."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <SectionHeader title="Backend connection" description="Live call to GET /api/health through the Vite proxy." />
          <div className="mt-4">
            {health.loading ? (
              <Spinner />
            ) : health.error ? (
              <Alert tone="error" title="Backend not reachable">{health.error.message}</Alert>
            ) : (
              <Alert tone="success" title="Connected">
                FastAPI responded: <code className="font-semibold">{JSON.stringify(health.data)}</code>
              </Alert>
            )}
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <SectionHeader title="Priority palette" description="Used by badges, cards and charts." />
          <div className="mt-4 flex flex-wrap gap-2">
            {PRIORITIES.map((p) => (
              <Badge key={p} toneClass={PRIORITY_STYLES[p].badge} dotClass={PRIORITY_STYLES[p].dot}>
                {PRIORITY_STYLES[p].label}
              </Badge>
            ))}
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <SectionHeader title="Buttons" />
          <div className="mt-4 flex flex-wrap gap-2">
            <Button icon={Plus}>Add food</Button>
            <Button variant="secondary" icon={ScanBarcode}>Scan barcode</Button>
            <Button variant="ghost">Cancel</Button>
            <Button variant="danger-soft" icon={Trash2}>Discard</Button>
            <Button loading>Saving</Button>
            <Button size="sm" variant="secondary" icon={CircleCheck}>Ate it</Button>
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <SectionHeader title="Form fields" />
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InputField label="Product name" placeholder="e.g. Greek yogurt" required />
            <SelectField label="Category" options={[{ value: "dairy", label: "Dairy" }, { value: "other", label: "Other" }]} />
            <InputField label="Price" hint="Optional. Used for savings estimates." inputMode="decimal" />
            <InputField label="Quantity" error="Quantity must be greater than 0." defaultValue="0" />
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <SectionHeader title="Feedback" />
          <div className="mt-4 space-y-3">
            <Alert tone="warning" title="Use-by date has passed">Do not eat this item. Discard it safely.</Alert>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => toast.success("Marked as consumed")}>Success toast</Button>
              <Button variant="secondary" size="sm" onClick={() => toast.error("Couldn't save. Try again.")}>Error toast</Button>
              <Button variant="secondary" size="sm" onClick={() => setDialogOpen(true)}>Open dialog</Button>
            </div>
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <SectionHeader title="Loading skeleton" />
          <div className="mt-4 space-y-3">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
        </Card>

        <Card>
          <EmptyState
            icon={<Refrigerator className="size-6" aria-hidden />}
            title="Your fridge is empty"
            description="Add your first product to see what to eat first."
            action={<Button icon={Plus}>Add food</Button>}
          />
        </Card>

        <Card>
          <ErrorState
            error={new ApiError(0, "network_error", "Can't reach the UseItUp server. Check your connection and try again.")}
            onRetry={() => toast.success("Retry pressed")}
          />
        </Card>
      </div>

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title="Mark as consumed?"
        description="Sample dialog: a bottom sheet on phones, a centred card on desktop."
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button icon={Save} onClick={() => setDialogOpen(false)}>Confirm</Button>
          </>
        }
      >
        <p className="flex items-center gap-2 text-sm text-ink-soft">
          <Bell className="size-4 text-brand-600" aria-hidden /> Dialogs trap focus and close with Escape.
        </p>
      </Dialog>
    </>
  );
}
