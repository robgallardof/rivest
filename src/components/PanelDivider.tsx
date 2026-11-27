import { useState } from "react";
import { useTranslation } from "react-i18next";

const minimum = 25;
const maximum = 75;
const clamp = (value: number) => Math.round(Math.max(minimum, Math.min(maximum, value)));

export default function PanelDivider({ columns, value, onChange }: {
  columns: boolean;
  value: number;
  onChange: (value: number) => void;
}) {
  const { t } = useTranslation();
  const [preview, setPreview] = useState<number | null>(null);

  return (
    <div
      className="panel-divider"
      role="separator"
      tabIndex={0}
      aria-label={t("resizePanels")}
      aria-controls="request-panel"
      aria-orientation={columns ? "vertical" : "horizontal"}
      aria-valuemin={minimum}
      aria-valuemax={maximum}
      aria-valuenow={preview ?? value}
      onKeyDown={(event) => {
        const increase = columns ? "ArrowRight" : "ArrowDown";
        const decrease = columns ? "ArrowLeft" : "ArrowUp";
        const next = { [increase]: value + 5, [decrease]: value - 5, Home: minimum, End: maximum }[event.key];
        if (next === undefined) return;
        event.preventDefault();
        onChange(clamp(next));
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.focus();
      }}
      onPointerMove={(event) => {
        const divider = event.currentTarget;
        if (!divider.hasPointerCapture(event.pointerId) || !divider.parentElement) return;
        const bounds = divider.parentElement.getBoundingClientRect();
        const fraction = columns ? (event.clientX - bounds.left) / bounds.width : (event.clientY - bounds.top) / bounds.height;
        const next = clamp(fraction * 100);
        divider.parentElement.style.setProperty("--request-share", `${next}%`);
        setPreview(next);
      }}
      onLostPointerCapture={(event) => {
        if (preview !== null && preview !== value) onChange(preview);
        else event.currentTarget.parentElement?.style.setProperty("--request-share", `${value}%`);
        setPreview(null);
      }}
    />
  );
}
