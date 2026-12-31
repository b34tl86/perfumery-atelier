import { Children, Fragment, isValidElement, type ReactElement, type ReactNode } from "react";

type Props = { children?: ReactNode; className?: string; k?: string };
/** One column that may be switched off: its place in a row, counted from 1, and the name its choice is kept under. */
export type Heading = { at: number; id: string; label: string; className: string };

const isElement = (n: ReactNode): n is ReactElement<Props> => isValidElement(n);

/** The words somebody sees in a heading. */
const textOf = (node: ReactNode): string =>
  Children.toArray(node).map((n) => (!isElement(n) ? String(n) : n.props.className?.includes("sr-only") ? "" : textOf(n.props.children))).join("");

const cellsOf = (node: ReactNode): ReactElement<Props>[] =>
  Children.toArray(node).filter(isElement).flatMap((n) => (n.type === Fragment ? cellsOf(n.props.children) : [n]));

/** The columns of a table that may be switched off, and the first with a name. That one says what the row is, and one without a name holds boxes or buttons: they stay. */
export function columnsOf(table: ReactNode, currency: string): { first?: Props; rest: Heading[] } {
  const head = cellsOf(table).find((n) => n.type === "thead");
  const row = cellsOf(head?.props.children)[0];
  const cells = cellsOf(row?.props.children);
  const [first, ...rest] = cells
    .map((cell, i) => {
      const label = textOf(cell.props.children).trim();
      // The currency can be changed in Settings, and the choice stays with the column.
      return { at: i + 1, id: cell.props.k ?? label.replace(currency, ""), label, className: cell.props.className ?? "" };
    })
    .filter(({ label }) => label);
  return { first: first && cells[first.at - 1].props, rest };
}
