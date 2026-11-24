import { useState, type FormEvent } from "react";
import { formatExamDate, sheetProblem, type Sheet } from "./sheets";

interface SheetFormProps {
  sheets: Sheet[];
  /** The sheet being edited, or undefined for a new one. */
  editing?: Sheet;
  onSubmit: (name: string, examDate: string) => void;
  /** Omitted when there's nothing to go back to, as when no sheet exists yet. */
  onCancel?: () => void;
}

/** A sheet's name and exam date, for a new sheet or an existing one. */
export function SheetForm({ sheets, editing, onSubmit, onCancel }: SheetFormProps) {
  const [name, setName] = useState(editing?.name ?? "");
  const [examDate, setExamDate] = useState(editing?.examDate ?? "");
  const [problem, setProblem] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const found = sheetProblem(sheets, name, examDate, editing?.id);
    if (found !== null) {
      setProblem(found);
      return;
    }
    onSubmit(name, examDate);
  }

  return (
    <form className="sheet-form" onSubmit={submit}>
      <label>
        Sheet name
        <input
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setProblem(null);
          }}
          placeholder="Midterm 3"
          aria-invalid={problem !== null && name.trim() === ""}
          autoFocus
        />
      </label>
      <label>
        Exam date
        <input
          type="date"
          value={examDate}
          onChange={(event) => {
            setExamDate(event.target.value);
            setProblem(null);
          }}
        />
      </label>
      <div className="sheet-form-actions">
        <button type="submit" className="primary">
          {editing ? "Save" : "Create sheet"}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
      {problem && (
        <p className="error sheet-form-problem" role="alert">
          {problem}
        </p>
      )}
    </form>
  );
}

interface SheetPickerProps {
  sheets: Sheet[];
  active: Sheet;
  onSelect: (sheetId: string) => void;
  onCreate: (name: string, examDate: string) => void;
  onEdit: (name: string, examDate: string) => void;
  onDelete: () => void;
}

/** Which saved sheet is open, with ways to make, edit and delete sheets. */
export function SheetPicker({
  sheets,
  active,
  onSelect,
  onCreate,
  onEdit,
  onDelete,
}: SheetPickerProps) {
  const [mode, setMode] = useState<"viewing" | "creating" | "editing">("viewing");

  if (mode === "creating") {
    return (
      <div className="sheet-picker">
        <h3>New sheet</h3>
        <SheetForm
          sheets={sheets}
          onSubmit={(name, examDate) => {
            onCreate(name, examDate);
            setMode("viewing");
          }}
          onCancel={() => setMode("viewing")}
        />
      </div>
    );
  }

  if (mode === "editing") {
    return (
      <div className="sheet-picker">
        <h3>Edit "{active.name}"</h3>
        <SheetForm
          sheets={sheets}
          editing={active}
          onSubmit={(name, examDate) => {
            onEdit(name, examDate);
            setMode("viewing");
          }}
          onCancel={() => setMode("viewing")}
        />
      </div>
    );
  }

  return (
    <div className="sheet-picker">
      <div className="sheet-picker-row">
        <label className="sheet-picker-select">
          Sheet
          <select value={active.id} onChange={(event) => onSelect(event.target.value)}>
            {sheets.map((sheet) => (
              <option key={sheet.id} value={sheet.id}>
                {sheet.name}
              </option>
            ))}
          </select>
        </label>
        <button onClick={() => setMode("creating")}>+ New sheet</button>
      </div>
      <div className="sheet-picker-row">
        <span>Exam: {formatExamDate(active.examDate)}</span>
        <button onClick={() => setMode("editing")}>Edit name or date</button>
        <button
          className="danger-outline"
          onClick={() => {
            if (
              window.confirm(`Delete the sheet "${active.name}"? Your blocks and libraries stay.`)
            ) {
              onDelete();
            }
          }}
        >
          Delete sheet
        </button>
      </div>
    </div>
  );
}
