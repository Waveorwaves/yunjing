"use client";

import { useRef, useState } from "react";
import type { Dashboard, Position, SemanticLayer } from "@yunjing/core";
import { GRID_COLUMNS } from "@yunjing/core";
import { WidgetView } from "./Preview";

const ROW_HEIGHT = 80;
const GAP = 12;

const clamp = (v: number, min: number, max: number) =>
  Math.min(Math.max(v, min), max);

interface DragState {
  name: string;
  mode: "move" | "resize";
  startX: number;
  startY: number;
  origin: Position;
  current: Position;
}

/**
 * Editable dashboard canvas (M5c). Dragging the header moves a widget;
 * the corner handle resizes it. Cell-snapped feedback is local state while
 * dragging; on release the new position is committed upstream, which writes
 * it back into the dashboard YAML (comment-preserving).
 */
export function GridCanvas({
  layer,
  dashboard,
  selected,
  editable,
  onSelect,
  onConfigure,
  onPositionChange,
}: {
  layer: SemanticLayer;
  dashboard: Dashboard;
  selected: string | null;
  /** false = preview mode: no handles, rings, or selection — the exported look. */
  editable: boolean;
  onSelect: (name: string) => void;
  onConfigure: (name: string) => void;
  onPositionChange: (name: string, position: Position) => void;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);

  const cellWidth = () => {
    const width = gridRef.current?.getBoundingClientRect().width ?? 1200;
    return (width - GAP * (GRID_COLUMNS - 1)) / GRID_COLUMNS;
  };

  const startDrag = (
    e: React.PointerEvent,
    name: string,
    mode: DragState["mode"],
  ) => {
    const origin = dashboard.widgets[name]!.position;
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    onSelect(name);
    setDrag({ name, mode, startX: e.clientX, startY: e.clientY, origin, current: origin });
  };

  const moveDrag = (e: React.PointerEvent) => {
    if (!drag) return;
    const dx = Math.round((e.clientX - drag.startX) / (cellWidth() + GAP));
    const dy = Math.round((e.clientY - drag.startY) / (ROW_HEIGHT + GAP));
    const { origin } = drag;
    const current: Position =
      drag.mode === "move"
        ? {
            ...origin,
            x: clamp(origin.x + dx, 0, GRID_COLUMNS - origin.w),
            y: Math.max(0, origin.y + dy),
          }
        : {
            ...origin,
            w: clamp(origin.w + dx, 1, GRID_COLUMNS - origin.x),
            h: Math.max(1, origin.h + dy),
          };
    setDrag((d) => (d ? { ...d, current } : d));
  };

  const endDrag = () => {
    if (!drag) return;
    const { name, origin, current } = drag;
    setDrag(null);
    if (JSON.stringify(origin) !== JSON.stringify(current)) {
      onPositionChange(name, current);
    }
  };

  return (
    <div
      ref={gridRef}
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${GRID_COLUMNS}, 1fr)`,
        gridAutoRows: ROW_HEIGHT,
        gap: GAP,
      }}
    >
      {Object.entries(dashboard.widgets).map(([name, widget]) => {
        const pos = drag?.name === name ? drag.current : widget.position;
        const isSelected = editable && selected === name;
        return (
          <div
            key={name}
            className={`canvas-cell${isSelected ? " selected" : ""}${drag?.name === name ? " dragging" : ""}`}
            style={{
              gridColumn: `${pos.x + 1} / span ${pos.w}`,
              gridRow: `${pos.y + 1} / span ${pos.h}`,
            }}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
          >
            {editable && (
              <div
                className="cell-handle"
                title="Drag to move"
                onPointerDown={(e) => startDrag(e, name, "move")}
              />
            )}
            {isSelected && (
              <button
                className="cell-gear"
                title="Configure widget"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onConfigure(name);
                }}
              >
                ⚙
              </button>
            )}
            <div
              className="cell-body"
              onClick={editable ? () => onSelect(name) : undefined}
            >
              <WidgetView layer={layer} widget={widget} />
            </div>
            {editable && (
              <div
                className="cell-resize"
                title="Drag to resize"
                onPointerDown={(e) => startDrag(e, name, "resize")}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
