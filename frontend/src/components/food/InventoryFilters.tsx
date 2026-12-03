import { Search, X } from "lucide-react";

import { CATEGORY_LABELS, PRIORITY_STYLES } from "../../lib/labels";
import { FOOD_CATEGORIES, PRIORITY_LEVELS, type DisplayStatus, type FoodCategory, type PriorityLevel } from "../../types/api";
import { SelectField } from "../ui/Field";
import { SegmentedControl } from "../ui/SegmentedControl";

export type StatusFilter = DisplayStatus | "all";

interface InventoryFiltersProps {
  search: string;
  onSearch: (value: string) => void;
  status: StatusFilter;
  onStatus: (value: StatusFilter) => void;
  category: FoodCategory | "";
  onCategory: (value: FoodCategory | "") => void;
  priority: PriorityLevel | "";
  onPriority: (value: PriorityLevel | "") => void;
  onClear: () => void;
  hasFilters: boolean;
}

const STATUS_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "active", label: "In date" },
  { value: "expired", label: "Expired" },
  { value: "consumed", label: "Eaten" },
  { value: "wasted", label: "Wasted" },
];

export function InventoryFilters(props: InventoryFiltersProps) {
  const { search, onSearch, status, onStatus, category, onCategory, priority, onPriority, onClear, hasFilters } = props;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-[1fr_12rem_11rem]">
        <div className="relative col-span-2 md:col-span-1">
          <label htmlFor="inventory-search" className="sr-only">Search your food</label>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            id="inventory-search"
            type="search"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Search by name or barcode"
            maxLength={120}
            className="block h-11 w-full rounded-xl border-0 bg-white pl-10 pr-10 text-[0.9375rem] shadow-sm ring-1 ring-inset ring-line placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-500 [&::-webkit-search-cancel-button]:hidden"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearch("")}
              className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-slate-100 hover:text-ink"
              aria-label="Clear search"
            >
              <X className="size-4" aria-hidden />
            </button>
          )}
        </div>
        <SelectField
          label={<span className="sr-only">Category</span>}
          className="space-y-0 [&>label]:sr-only"
          value={category}
          onChange={(e) => onCategory(e.target.value as FoodCategory | "")}
          options={[{ value: "", label: "All categories" }, ...FOOD_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c] }))]}
        />
        <SelectField
          label={<span className="sr-only">Priority</span>}
          className="space-y-0 [&>label]:sr-only"
          value={priority}
          onChange={(e) => onPriority(e.target.value as PriorityLevel | "")}
          options={[{ value: "", label: "Any priority" }, ...PRIORITY_LEVELS.map((p) => ({ value: p, label: PRIORITY_STYLES[p].label }))]}
        />
      </div>
      <div className="flex items-center justify-between gap-3">
        <SegmentedControl<StatusFilter> label="Status" value={status} onChange={onStatus} options={STATUS_OPTIONS} size="sm" />
        {hasFilters && (
          <button type="button" onClick={onClear} className="shrink-0 text-sm font-semibold text-brand-700 hover:underline">
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}
