/** The window around the page, laid out as a word processor in the browser. What works: the app launcher leaves the view, the
 *  search box and the magnifier open Find, the marker highlights the selected words, and the zoom. The rest is there to look right.
 *  Every button sits where it does in the window this copies, hence the fixed places. No product's own logo or name. */
import { DOC_NAME } from "@/lib/doc-view";
import { AppMark, Icon, type IconName } from "./icons";

export function TopBar({ onClose, onFind, onHighlight, style }: { onClose: () => void; onFind: () => void; onHighlight: () => void; style: { name: string; font: string; size: number } }) {
  return (
    <div className="doc-top">
      <div className="doc-title">
        <button type="button" className="doc-waffle" onClick={onClose} title="Close (Ctrl+`)" aria-label="Leave the doc view">
          {Array.from({ length: 9 }, (_, i) => (
            <i key={i} />
          ))}
        </button>
        <span className="doc-at" style={{ left: 58 }}>
          <AppMark />
        </span>
        <span className="doc-file">
          {DOC_NAME}
          <span aria-hidden className="doc-saved">
            <Icon name="shield" />
            <span className="doc-cloud">
              <Icon name="cloud" />
              <b>✓</b>
            </span>
          </span>
        </span>
        <button type="button" className="doc-search" onClick={onFind} aria-label="Find in the document">
          <Icon name="search" /> <span>Search for tools, help, and more (Alt + Q)</span>
        </button>
        <span className="doc-me" aria-hidden>
          <Icon name="gear" size={20} />
          <span className="doc-avatar">
            <Icon name="person" />
          </span>
        </span>
      </div>

      <div className="doc-tabs" aria-hidden>
        {TABS.map(([name, left]) => (
          <span key={name} className={name === "Home" ? "doc-tab on" : "doc-tab"} style={{ left }}>
            {name}
          </span>
        ))}
        <span className="doc-pills">
          <span className="doc-pill">
            <Icon name="comment" size={15} /> Comments
          </span>
          <span className="doc-pill">
            <Icon name="pulse" size={15} /> Catch up
          </span>
          <span className="doc-pill">
            <Icon name="pencil" size={15} /> Editing <Icon name="chevron" size={13} />
          </span>
          <span className="doc-pill share">
            <Icon name="people" size={15} /> Share <Icon name="chevron" size={13} />
          </span>
        </span>
      </div>

      <div className="doc-ribbon">
        <Tool at={30} icon="undo" />
        <Down at={53} />
        <Tool at={82} icon="paste" />
        <Down at={101} />
        <Tool at={128} icon="painter" color="#c87f0a" />
        <Sep at={148} />
        <span className="doc-field" style={{ left: 147, width: 128 }} aria-hidden>
          <span>{style.font}</span>
          <Icon name="chevron" size={13} />
        </span>
        <span className="doc-field" style={{ left: 275, width: 57 }} aria-hidden>
          <span>{style.size}</span>
          <Icon name="chevron" size={13} />
        </span>
        <span className="doc-tool" style={{ left: 356 }} aria-hidden>
          <span className="doc-grow">
            A<sup>˄</sup>
          </span>
        </span>
        <span className="doc-tool" style={{ left: 388 }} aria-hidden>
          <span className="doc-grow small">
            A<sup>˅</sup>
          </span>
        </span>
        <Tool at={420} icon="bold" />
        <Tool at={452} icon="italic" />
        <Tool at={484} icon="underline" />
        <button type="button" className="doc-tool" style={{ left: 516 }} title="Highlight the selected words (H)" aria-label="Highlight the selection" onMouseDown={(e) => e.preventDefault()} onClick={onHighlight}>
          <span className="doc-swatch" style={{ borderColor: "#ffe600" }}>
            <Icon name="marker" size={16} />
          </span>
        </button>
        <Down at={539} />
        <span className="doc-tool" style={{ left: 568 }} aria-hidden>
          <span className="doc-swatch" style={{ borderColor: "#e00000" }}>
            <Icon name="color" size={16} />
          </span>
        </span>
        <Down at={591} />
        <Sep at={608} />
        <Tool at={630} icon="bullets" />
        <Down at={652} />
        <Tool at={681} icon="numbers" />
        <Down at={704} />
        <Tool at={733} icon="align" />
        <Down at={752} />
        <Sep at={768} />
        <span className="doc-style" aria-hidden>
          <span>{style.name}</span>
          <i>
            <Icon name="chevron" size={13} />
          </i>
        </span>
        <Sep at={927} />
        <button type="button" className="doc-tool" style={{ left: 947 }} title="Find (Ctrl+F)" aria-label="Find" onClick={onFind}>
          <Icon name="search" />
        </button>
        <Down at={970} />
        <Sep at={988} />
        <Tool at={1007} icon="mic" color="#185abd" />
        <Down at={1031} />
        <Sep at={1049} />
        <Tool at={1068} icon="styles" />
        <Down at={1088} />
        <Sep at={1104} />
        <Tool at={1123} icon="editor" color="#185abd" />
        <Sep at={1145} />
        <span className="doc-tool more far3" style={{ left: 1164 }} aria-hidden>
          ⋯
        </span>
        <Sep at={1186} />
        <span className="doc-collapse" aria-hidden>
          <Icon name="chevron" size={15} />
        </span>
      </div>
    </div>
  );
}

const TABS: [string, number][] = [
  ["File", 19],
  ["Home", 60],
  ["Insert", 121],
  ["Layout", 179],
  ["References", 245],
  ["Review", 335],
  ["View", 401],
  ["Help", 454],
];

/** What a narrower ribbon leaves out whole, so that nothing is cut in half (the widths are in doc-view.css). */
const far = (at: number) => (at > 1095 ? "far3" : at > 1020 ? "far2" : at > 960 ? "far1" : "");

/** `at` is the middle of the button, counted from the left of the ribbon. */
const Tool = ({ at, icon, color }: { at: number; icon: IconName; color?: string }) => (
  <span className={`doc-tool ${far(at)}`} style={{ left: at }} aria-hidden>
    <Icon name={icon} color={color} size={19} />
  </span>
);
const Down = ({ at }: { at: number }) => (
  <span className={`doc-down ${far(at)}`} style={{ left: at }} aria-hidden>
    <Icon name="chevron" size={13} />
  </span>
);
const Sep = ({ at }: { at: number }) => <span className={`doc-sep ${far(at)}`} style={{ left: at }} aria-hidden />;

/** As far as the slider goes; 100 % sits where it does in the window this copies. */
export const MIN_ZOOM = 10;
export const MAX_ZOOM = 400;

export function StatusBar({ words, zoom, onZoom, onFit }: { words: number | null; zoom: number; onZoom: (percent: number) => void; onFit: () => void }) {
  const to = (percent: number) => onZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, percent)));
  return (
    <div className="doc-status">
      {words !== null && (
        <span>
          {words.toLocaleString("en-US")} {words === 1 ? "word" : "words"}
        </span>
      )}
      <span aria-hidden>English (U.S.)</span>
      <span aria-hidden>Editor Suggestions: Showing</span>
      <span className="doc-status-end">
        <span aria-hidden className="doc-focus-icon">
          <Icon name="page" size={14} />
        </span>
        <button type="button" onClick={() => to(zoom - 10)} aria-label="Zoom out" className="doc-minus">
          −
        </button>
        <input
          type="range"
          min={MIN_ZOOM}
          max={MAX_ZOOM}
          step={10}
          value={zoom}
          onChange={(e) => to(Number(e.target.value))}
          aria-label="Zoom"
          style={{ "--at": `${((zoom - MIN_ZOOM) / (MAX_ZOOM - MIN_ZOOM)) * 100}%` } as React.CSSProperties}
        />
        <button type="button" onClick={() => to(zoom + 10)} aria-label="Zoom in" className="doc-plus">
          +
        </button>
        <button type="button" onClick={() => to(100)} title="Back to 100%" className="doc-percent">
          {zoom}%
        </button>
        <button type="button" onClick={onFit} title="Fit the page to the window" className="doc-fit">
          <Icon name="fit" size={14} /> Fit
        </button>
        <span aria-hidden className="doc-feedback">
          Give Feedback
        </span>
      </span>
    </div>
  );
}
