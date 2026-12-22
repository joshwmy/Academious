/**
 * The search filters.
 *
 * Holds no filter state of its own. Every change is reported to the page, which
 * writes it into the address, so a filtered list can be linked to and there is
 * one place a filter can be read from. Changes apply at once: a filter that
 * waits for a second click is one people set and then wonder about.
 */

import { useId } from "react";
import {
  FIELDS,
  PREPRINT_POLICIES,
  SOURCES,
  type FieldSlug,
  type PaperFilters,
  type SourceKey,
} from "../lib/filters";
import "./FilterPanel.css";

const SEVERAL = "several";

export function FilterPanel({ filters, onChange }: { filters: PaperFilters; onChange: (next: PaperFilters) => void }) {
  const stage = useId();
  const toggleSource = (key: SourceKey, on: boolean) =>
    onChange({
      ...filters,
      sources: SOURCES.map((source) => source.key).filter((other) =>
        other === key ? on : filters.sources.includes(other),
      ),
    });

  return (
    <div className="filters">
      <fieldset>
        <legend>Source</legend>
        {SOURCES.map((source) => (
          <label key={source.key}>
            <input type="checkbox" checked={filters.sources.includes(source.key)} onChange={(event) => toggleSource(source.key, event.target.checked)} />
            {source.label}
          </label>
        ))}
      </fieldset>
      <div>
        <label className="filters__field">
          Field
          <select
            className="input"
            value={filters.fields.length > 1 ? SEVERAL : (filters.fields[0] ?? "")}
            onChange={(event) => onChange({ ...filters, fields: event.target.value ? [event.target.value as FieldSlug] : [] })}
          >
            <option value="">All fields</option>
            {/* Only from a link made before this was a single choice. */}
            {filters.fields.length > 1 ? <option value={SEVERAL} disabled>{filters.fields.length} fields</option> : null}
            {FIELDS.map((field) => <option key={field.slug} value={field.slug}>{field.label}</option>)}
          </select>
        </label>
        {filters.fields.length > 0 ? (
          <p className="filters__note">Some papers come with no field. They’re hidden while you choose one.</p>
        ) : null}
      </div>
      <fieldset>
        <legend>Stage</legend>
        {PREPRINT_POLICIES.map((policy) => (
          <label key={policy.value}>
            <input type="radio" name={stage} checked={filters.preprints === policy.value} onChange={() => onChange({ ...filters, preprints: policy.value })} />
            {policy.label}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Show only</legend>
        <label>
          <input type="checkbox" checked={filters.peerReviewed} onChange={(event) => onChange({ ...filters, peerReviewed: event.target.checked })} />
          Peer reviewed
        </label>
        <label>
          <input type="checkbox" checked={filters.openAccess} onChange={(event) => onChange({ ...filters, openAccess: event.target.checked })} />
          Free to read
        </label>
      </fieldset>
    </div>
  );
}
