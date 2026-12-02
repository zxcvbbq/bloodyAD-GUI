import { useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

const MIN_SIZE = 24;
const MAX_SIZE = 70;
const STEP = 5;
const DEFAULT_SIZE = 40;
const STORAGE_KEY = "bloodyad.output-size";

// Each view mounts its own pane, so the height lives outside the component and
// every view opens at the size last chosen.
let savedSize = readSavedSize();

function readSavedSize() {
  try {
    const n = Number(localStorage.getItem(STORAGE_KEY));
    return Number.isFinite(n) && n >= MIN_SIZE && n <= MAX_SIZE ? Math.round(n) : DEFAULT_SIZE;
  } catch {
    return DEFAULT_SIZE;
  }
}

export function OutputPane({ children }: { children: ReactNode }) {
  const id = useId();
  const pane = useRef<HTMLElement>(null);
  const drag = useRef<{ y: number; size: number; height: number } | null>(null);
  const [size, setSize] = useState(savedSize);

  const resize = (next: number) => {
    const rounded = Math.round(Math.max(MIN_SIZE, Math.min(MAX_SIZE, next)));
    savedSize = rounded;
    setSize(rounded);
    try {
      localStorage.setItem(STORAGE_KEY, String(rounded));
    } catch {
      // The pane still resizes for this session.
    }
  };

  return (
    <section className="result-pane" ref={pane} aria-label="Output" style={{ height: `${size}%` }}>
      <div className="output-divider">
        <div
          className="output-handle"
          role="separator"
          tabIndex={0}
          aria-label="Resize output"
          aria-orientation="horizontal"
          aria-controls={id}
          aria-valuemin={MIN_SIZE}
          aria-valuemax={MAX_SIZE}
          aria-valuenow={size}
          aria-valuetext={`${size}% of workspace`}
          onPointerDown={(event) => {
            const height = pane.current && pane.current.getBoundingClientRect().height * 100 / size;
            if (!event.isPrimary || event.button !== 0 || !height) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { y: event.clientY, size, height };
          }}
          onPointerMove={(event) => {
            const start = drag.current;
            if (!start || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
            resize(start.size + ((start.y - event.clientY) / start.height) * 100);
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
          onKeyDown={(event) => {
            switch (event.key) {
              case "ArrowUp": resize(size + STEP); break;
              case "ArrowDown": resize(size - STEP); break;
              case "Home": resize(MIN_SIZE); break;
              case "End": resize(MAX_SIZE); break;
              default: return;
            }
            event.preventDefault();
          }}
        />
        <button type="button" className="output-adjust" aria-controls={id} title="Increase output height"
          aria-label="Increase output height" onClick={() => resize(size + STEP)}>
          <ChevronUp size={15} />
        </button>
        <button type="button" className="output-adjust" aria-controls={id} title="Decrease output height"
          aria-label="Decrease output height" onClick={() => resize(size - STEP)}>
          <ChevronDown size={15} />
        </button>
      </div>
      <div className="output-content" id={id}>{children}</div>
    </section>
  );
}
