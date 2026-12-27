/** One circle: private. Two overlapping circles: shared by both. */
export function SharingMark({ shared, withLabel = false }: { shared: boolean; withLabel?: boolean }) {
  const label = shared ? "Compartido" : "Solo tú";
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-ink-soft" title={label}>
      <svg width={shared ? 20 : 13} height="13" viewBox={shared ? "0 0 20 13" : "0 0 13 13"} aria-hidden>
        <circle cx="6.5" cy="6.5" r="5.5" fill="var(--person-1)" fillOpacity=".75" />
        {shared && <circle cx="13.5" cy="6.5" r="5.5" fill="var(--person-2)" fillOpacity=".75" />}
      </svg>
      <span className={withLabel ? "" : "sr-only"}>{label}</span>
    </span>
  );
}
