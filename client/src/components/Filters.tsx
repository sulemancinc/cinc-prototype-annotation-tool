import type { Dispatch, SetStateAction } from "react";

export interface FilterState {
  search: string;
  draftStatus: "all" | "Sent" | "Discarded";
  edited: "all" | "edited" | "unedited";
  annotationStatus: "all" | "unreviewed" | "reviewed" | "flagged";
  failureMode: string;
  sort: "newest" | "oldest";
}

export const INITIAL_FILTERS: FilterState = {
  search: "",
  draftStatus: "all",
  edited: "all",
  annotationStatus: "all",
  failureMode: "",
  sort: "newest",
};

export function Filters({
  filters,
  setFilters,
  tags,
}: {
  filters: FilterState;
  setFilters: Dispatch<SetStateAction<FilterState>>;
  tags: string[];
}) {
  const allTags = tags;

  return (
    <div className="border-b border-[var(--color-border)] bg-white px-4 py-3">
      <input
        type="search"
        placeholder="Search messages…"
        value={filters.search}
        onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
        className="mb-3 w-full rounded-md border border-[var(--color-border-strong)] bg-white px-3 py-1.5 text-sm outline-none focus:border-[var(--color-cinc-green)]"
      />
      <div className="grid grid-cols-2 gap-2 text-xs">
        <Select
          label="Status"
          value={filters.draftStatus}
          onChange={(v) => setFilters((f) => ({ ...f, draftStatus: v as FilterState["draftStatus"] }))}
          options={[
            { value: "all", label: "All statuses" },
            { value: "Sent", label: "Sent" },
            { value: "Discarded", label: "Discarded" },
          ]}
        />
        <Select
          label="Edited"
          value={filters.edited}
          onChange={(v) => setFilters((f) => ({ ...f, edited: v as FilterState["edited"] }))}
          options={[
            { value: "all", label: "All" },
            { value: "edited", label: "Edited" },
            { value: "unedited", label: "Unedited" },
          ]}
        />
        <Select
          label="Annotation"
          value={filters.annotationStatus}
          onChange={(v) =>
            setFilters((f) => ({ ...f, annotationStatus: v as FilterState["annotationStatus"] }))
          }
          options={[
            { value: "all", label: "All" },
            { value: "unreviewed", label: "Unreviewed" },
            { value: "reviewed", label: "Reviewed" },
            { value: "flagged", label: "Flagged" },
          ]}
        />
        <Select
          label="Failure mode"
          value={filters.failureMode}
          onChange={(v) => setFilters((f) => ({ ...f, failureMode: v }))}
          options={[
            { value: "", label: "Any" },
            ...allTags.map((t) => ({ value: t, label: t })),
          ]}
        />
        <Select
          label="Sort"
          value={filters.sort}
          onChange={(v) => setFilters((f) => ({ ...f, sort: v as FilterState["sort"] }))}
          options={[
            { value: "newest", label: "Newest" },
            { value: "oldest", label: "Oldest" },
          ]}
        />
      </div>
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-[var(--color-border-strong)] bg-white px-2 py-1.5 text-xs outline-none focus:border-[var(--color-cinc-green)]"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
