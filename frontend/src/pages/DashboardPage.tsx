import { CalendarRange, History } from "lucide-react";
import { useEffect } from "react";

import { useAuth } from "../auth/AuthProvider";
import {
  DashboardHero,
  FoodRowList,
  GettingStarted,
  ImpactSnapshot,
  StatGrid,
} from "../components/dashboard/DashboardParts";
import { EatFirstSection } from "../components/food/EatFirstSection";
import { Card } from "../components/ui/Card";
import { ErrorState, Skeleton } from "../components/ui/States";
import { useApi } from "../hooks/useApi";
import { useFoodActions } from "../hooks/useFoodActions";
import { api } from "../lib/endpoints";
import { useNotifications } from "../notifications/NotificationsProvider";

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <Skeleton className="h-56 rounded-3xl" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-36 rounded-2xl" />)}
      </div>
      <Skeleton className="h-44 rounded-2xl" />
    </div>
  );
}

export function DashboardPage() {
  const { profile } = useAuth();
  const { setUnread } = useNotifications();
  const summary = useApi((signal) => api.dashboard({ signal }), []);
  const actions = useFoodActions({ onDone: () => summary.reload() });

  useEffect(() => {
    if (summary.data) setUnread(summary.data.unread_notifications);
  }, [summary.data, setUnread]);

  if (!profile) return null;
  if (summary.loading && !summary.data) return <DashboardSkeleton />;
  if (summary.error && !summary.data) {
    return (
      <Card>
        <ErrorState error={summary.error} onRetry={summary.reload} title="We couldn't load your dashboard" />
      </Card>
    );
  }
  if (!summary.data) return null;

  const data = summary.data;
  const s = data.summary;
  const hasHistory = s.active_count + s.expired_count + s.consumed_count + s.wasted_count > 0;

  return (
    <div className="space-y-6 sm:space-y-8">
      <DashboardHero data={data} currency={profile.currency} />

      {!hasHistory ? (
        <GettingStarted />
      ) : (
        <>
          <StatGrid data={data} />

          <EatFirstSection
            items={data.eat_first}
            needsDecision={data.needs_decision}
            loading={false}
            error={null}
            onRetry={summary.reload}
            onAction={actions.request}
          />

          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
            <FoodRowList
              title="Coming up this week"
              description="Next in line after your Eat First list."
              icon={CalendarRange}
              items={data.coming_up}
              empty="Nothing else is due this week."
              testId="coming-up"
            />
            <FoodRowList
              title="Recently added"
              description="The latest items in your kitchen."
              icon={History}
              items={data.recently_added}
              empty="No active items yet."
              testId="recently-added"
            />
          </div>

          <ImpactSnapshot data={data} currency={profile.currency} />
        </>
      )}
      {actions.dialog}
    </div>
  );
}
