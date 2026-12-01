import React, { useEffect, useState } from "react";

export default function ParameterInput({
  value,
  onChange,
  label,
  suffix,
  min,
  max,
  step = "any",
  disabled = false,
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <span className="input-wrap">
        <input
          type="number"
          value={draft}
          min={min ?? undefined}
          max={max ?? undefined}
          step={step}
          disabled={disabled}
          onChange={(e) => {
            const raw = e.target.value;
            setDraft(raw);
            if (raw !== "" && Number.isFinite(Number(raw)))
              onChange(Number(raw));
          }}
          onBlur={() => {
            if (draft === "" || !Number.isFinite(Number(draft)))
              setDraft(String(value));
          }}
        />
        {suffix && <span className="input-unit">{suffix}</span>}
      </span>
    </label>
  );
}
