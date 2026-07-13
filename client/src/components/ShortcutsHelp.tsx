export function ShortcutsHelp({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">Keyboard shortcuts</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[var(--color-border-strong)] px-2 py-0.5 text-xs hover:bg-[var(--color-light-gray)]"
          >
            Esc
          </button>
        </div>
        <ul className="space-y-2 text-sm">
          <Row keys={["j", "↓"]} desc="Next conversation" />
          <Row keys={["k", "↑"]} desc="Previous conversation" />
          <Row keys={["d"]} desc="Toggle diff" />
          <Row keys={["⌘", "↵"]} desc="Save & jump to next unreviewed" />
          <Row keys={["1", "…", "9"]} desc="Toggle nth failure-mode tag" />
          <Row keys={["?"]} desc="Show this help" />
        </ul>
      </div>
    </div>
  );
}

function Row({ keys, desc }: { keys: string[]; desc: string }) {
  return (
    <li className="flex items-center justify-between gap-4">
      <div className="flex gap-1">
        {keys.map((k, i) => (
          <kbd key={i}>{k}</kbd>
        ))}
      </div>
      <span className="text-[var(--color-text-muted)]">{desc}</span>
    </li>
  );
}
