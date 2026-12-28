"use client";

import { useEffect, useRef } from "react";
import { Icon } from "./icons";

export type PaneTab = "headings" | "find" | "replace";
export type Heading = { id: string; text: string; level: number };
export type Match = { before: string; hit: string; after: string };

type Props = {
  open: boolean;
  onOpen: (open: boolean) => void;
  tab: PaneTab;
  onTab: (tab: PaneTab) => void;
  /** null until they have been read from the page. */
  headings: Heading[] | null;
  current: string | null;
  onHeading: (id: string) => void;
  query: string;
  onQuery: (query: string) => void;
  matches: Match[];
  at: number;
  onAt: (index: number) => void;
  /** Counts up each time Find is asked for, so the box takes the cursor. */
  findAsked: number;
};

const TABS: [PaneTab, string, number][] = [
  ["headings", "Headings", 25],
  ["find", "Find", 107],
  ["replace", "Replace", 155],
];

export function NavPane(p: Props) {
  const box = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (p.findAsked) box.current?.select();
  }, [p.findAsked]);
  useEffect(() => {
    list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
  }, [p.at, p.matches]);

  // Both are always there and the CSS shows one, so that a reload needs no script to know which.
  return (
    <>
      <button type="button" className="doc-nav-open" onClick={() => p.onOpen(true)} title="Navigation" aria-label="Open navigation">
        <Icon name="panel" size={18} />
      </button>
      <aside className="doc-nav" aria-label="Navigation">
        <div className="doc-nav-head">
          <button type="button" onClick={() => p.onOpen(false)} aria-label="Close navigation" title="Close">
            <Icon name="back" />
          </button>
          <h2>Navigation</h2>
        </div>
        <div className="doc-nav-tabs" role="tablist">
          {TABS.map(([key, label, left]) => (
            <button key={key} type="button" role="tab" aria-selected={p.tab === key} style={{ left }} onClick={() => p.onTab(key)}>
              {label}
            </button>
          ))}
        </div>

        <label className="doc-nav-search">
          <Icon name="search" size={15} />
          <input
            ref={box}
            type="text"
            aria-label="Search in document"
            placeholder="Search in document"
            value={p.query}
            onChange={(e) => p.onQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && p.matches.length) {
                e.preventDefault();
                p.onAt((p.at + (e.shiftKey ? -1 : 1) + p.matches.length) % p.matches.length);
              }
              if (e.key === "Escape") p.onQuery("");
            }}
          />
        </label>

        {p.tab === "headings" &&
          p.headings &&
          (p.headings.length === 0 ? (
            <div className="doc-nav-card">
              This document doesn&apos;t have any headings. To add headings for creating an interactive outline, go to <b>Home&nbsp;&gt;&nbsp;Styles</b>. <span className="doc-link">Show me how</span>
            </div>
          ) : (
            <ul className="doc-headings">
              {p.headings.map((h) => (
                <li key={h.id}>
                  <button type="button" className={h.id === p.current ? "on" : undefined} aria-current={h.id === p.current ? "location" : undefined} style={{ paddingLeft: 8 + (h.level - 1) * 14 }} onClick={() => p.onHeading(h.id)}>
                    {h.text}
                  </button>
                </li>
              ))}
            </ul>
          ))}

        {p.tab === "find" && p.query.trim() !== "" && (
          <>
            <div className="doc-found">
              <span role="status">{p.matches.length === 0 ? "No results" : `Result ${p.at + 1} of ${p.matches.length}`}</span>
              <button type="button" aria-label="Previous result" disabled={p.matches.length === 0} onClick={() => p.onAt((p.at - 1 + p.matches.length) % p.matches.length)}>
                <Icon name="up" size={16} />
              </button>
              <button type="button" aria-label="Next result" disabled={p.matches.length === 0} onClick={() => p.onAt((p.at + 1) % p.matches.length)}>
                <Icon name="chevron" size={16} />
              </button>
            </div>
            <ul ref={list} className="doc-results">
              {p.matches.map((m, i) => (
                <li key={i}>
                  <button type="button" aria-current={i === p.at} onClick={() => p.onAt(i)}>
                    {m.before}
                    <b>{m.hit}</b>
                    {m.after}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        {p.tab === "replace" && (
          <div className="doc-replace">
            <input type="text" aria-label="Replace with" placeholder="Replace with" disabled />
            <p>This document is open for reading, so nothing in it can be replaced.</p>
          </div>
        )}
      </aside>
    </>
  );
}
