import { useState } from "react";
import { isReviewAfterDays, MAX_REVIEW_AFTER_DAYS, MIN_REVIEW_AFTER_DAYS } from "./review";

interface ReviewBannerProps {
  /** How many of the library's blocks haven't been opened in `days` days. */
  dueCount: number;
  days: number;
  onDaysChange: (days: number) => void;
  /** True while the list shows only the blocks due. */
  reviewing: boolean;
  onReviewingChange: (reviewing: boolean) => void;
}

/** The review nudge: how many blocks haven't been opened lately, and a way to list just those. */
export function ReviewBanner({
  dueCount,
  days,
  onDaysChange,
  reviewing,
  onReviewingChange,
}: ReviewBannerProps) {
  // What is typed, which may be briefly empty or out of range; only valid numbers are saved.
  const [draft, setDraft] = useState(String(days));
  const draftDays = Number(draft);
  const invalid = !isReviewAfterDays(draftDays);

  function change(text: string) {
    setDraft(text);
    const typed = Number(text);
    if (text.trim() !== "" && isReviewAfterDays(typed)) onDaysChange(typed);
  }

  const daysInput = (
    <input
      type="number"
      className="review-days"
      min={MIN_REVIEW_AFTER_DAYS}
      max={MAX_REVIEW_AFTER_DAYS}
      step={1}
      value={draft}
      onChange={(event) => change(event.target.value)}
      onBlur={() => setDraft(String(days))}
      aria-label="Days before a block needs review"
      aria-invalid={invalid}
    />
  );
  const blocks = dueCount === 1 ? "1 block" : `${dueCount} blocks`;

  return (
    <section
      className={dueCount > 0 || reviewing ? "review-banner due" : "review-banner"}
      aria-label="Review"
    >
      <span className="review-text">
        {dueCount === 0 ? (
          <>Every block opened in the last {daysInput} days.</>
        ) : (
          <>
            {reviewing ? `Showing the ${blocks}` : blocks} not opened in {daysInput} days.
          </>
        )}
      </span>
      {reviewing ? (
        <button onClick={() => onReviewingChange(false)}>Show all blocks</button>
      ) : (
        dueCount > 0 && (
          <button className="primary" onClick={() => onReviewingChange(true)}>
            Review them
          </button>
        )
      )}
      {invalid && (
        <span className="review-days-problem" role="alert">
          Use a whole number of days from {MIN_REVIEW_AFTER_DAYS} to {MAX_REVIEW_AFTER_DAYS}.
        </span>
      )}
    </section>
  );
}
