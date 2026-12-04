import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";

export default function PanelDivider({ columns, value, onChange, sidebar = false }: {
  columns: boolean;
  value: number;
  onChange: (value: number) => void;
  sidebar?: boolean;
}) {
  const { t } = useTranslation();
  const [preview, setPreview] = useState<number | null>(null);
  const latestPreview = useRef<number | null>(null);
  const grabOffset = useRef(0);
  const minimum = sidebar ? 200 : 25;
  const maximum = sidebar ? 480 : columns ? 75 : 90;
  const step = sidebar ? 16 : 5;
  const clamp = (next: number) => Math.round(Math.max(minimum, Math.min(maximum, next)));
  const currentValue = clamp(value);
  const setSize = (container: HTMLElement, next: number) => container.style.setProperty(
    sidebar ? "--sidebar-width" : "--request-share", sidebar ? `${next}px` : `${next}%`,
  );

  return (
    <div
      className={sidebar ? "panel-divider sidebar-divider" : "panel-divider"}
      role="separator"
      tabIndex={0}
      aria-label={t(sidebar ? "resizeSidebar" : "resizePanels")}
      aria-controls={sidebar ? "request-sidebar" : "request-panel"}
      aria-orientation={columns ? "vertical" : "horizontal"}
      aria-valuemin={minimum}
      aria-valuemax={maximum}
      aria-valuenow={preview ?? currentValue}
      onKeyDown={(event) => {
        const increase = columns ? "ArrowRight" : "ArrowDown";
        const decrease = columns ? "ArrowLeft" : "ArrowUp";
        const next = { [increase]: currentValue + step, [decrease]: currentValue - step, Home: minimum, End: maximum }[event.key];
        if (next === undefined) return;
        event.preventDefault();
        onChange(clamp(next));
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        grabOffset.current = columns ? 0 : event.clientY - event.currentTarget.getBoundingClientRect().top;
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.focus();
      }}
      onPointerMove={(event) => {
        const divider = event.currentTarget;
        if (!divider.hasPointerCapture(event.pointerId) || !divider.parentElement) return;
        const bounds = divider.parentElement.getBoundingClientRect();
        const fraction = columns ? (event.clientX - bounds.left) / bounds.width : (event.clientY - bounds.top - grabOffset.current) / bounds.height;
        const next = clamp(sidebar ? event.clientX - (divider.previousElementSibling?.getBoundingClientRect().left ?? bounds.left) : fraction * 100);
        setSize(divider.parentElement, next);
        latestPreview.current = next;
        setPreview(next);
      }}
      onLostPointerCapture={(event) => {
        if (latestPreview.current !== null && latestPreview.current !== value) onChange(latestPreview.current);
        else if (event.currentTarget.parentElement) setSize(event.currentTarget.parentElement, value);
        latestPreview.current = null;
        setPreview(null);
      }}
    />
  );
}
