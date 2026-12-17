import styles from "./Dash.module.css";
import local from "./Pager.module.css";

/**
 * The page numbers to show under a list: the first, the last, and the ones around the current page, with
 * "…" where some are left out. Few pages are all shown. (1 2 3 … 9, then 1 … 4 5 6 … 9, then 1 … 7 8 9.)
 */
function pageButtons(page: number, count: number): (number | "gap")[] {
  const wanted = new Set([1, count, page - 1, page, page + 1]);
  const numbers = [...wanted].filter((number) => number >= 1 && number <= count).sort((a, b) => a - b);
  const items: (number | "gap")[] = [];
  numbers.forEach((number, index) => {
    const before = numbers[index - 1];
    if (before !== undefined && number - before === 2) items.push(before + 1);
    else if (before !== undefined && number - before > 2) items.push("gap");
    items.push(number);
  });
  return items;
}

/**
 * Under a list that has more than one page: which items are shown ("9–16 of 23"), and the way to the other
 * pages. Nothing when everything fits on one page.
 */
export default function Pager({
  page,
  pageCount,
  from,
  count,
  total,
  label,
  onPage,
}: {
  /** The page shown, counted from 1. */
  page: number;
  pageCount: number;
  /** The position of the first item shown, counted from 0. */
  from: number;
  /** How many items are shown on this page. */
  count: number;
  /** How many items the whole list has. */
  total: number;
  /** What the pages are of, for screen readers ("Pages of requests"). */
  label: string;
  onPage: (page: number) => void;
}) {
  if (pageCount <= 1) return null;

  return (
    <nav className={local.pager} aria-label={label}>
      <p className={local.range} aria-live="polite">
        {from + 1}–{from + count} of {total}
      </p>
      <div className={local.pages}>
        <button type="button" className={`${styles.btn} ${styles.btnSmall}`} disabled={page === 1} onClick={() => onPage(page - 1)}>
          Previous
        </button>
        {pageButtons(page, pageCount).map((item, index) =>
          item === "gap" ? (
            <span key={`gap-${index}`} className={local.gap} aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              className={`${styles.btn} ${styles.btnSmall} ${local.pageNumber}`}
              aria-current={item === page ? "page" : undefined}
              aria-label={`Page ${item}`}
              onClick={() => onPage(item)}
            >
              {item}
            </button>
          ),
        )}
        <button type="button" className={`${styles.btn} ${styles.btnSmall}`} disabled={page === pageCount} onClick={() => onPage(page + 1)}>
          Next
        </button>
      </div>
    </nav>
  );
}
