import { useMemo } from "react";
import { marked } from "marked";
import DOMPurify from "dompurify";

type Multi = string | string[] | undefined;
const join = (v: Multi) => (Array.isArray(v) ? v.join("") : v ?? "");
const stripAnsi = (s: string) => s.replace(/\u001b\[[0-9;]*m/g, "");

interface Output {
  output_type: string;
  name?: string;
  text?: Multi;
  data?: Record<string, Multi>;
  traceback?: string[];
  ename?: string;
  evalue?: string;
}
interface Cell {
  cell_type: "markdown" | "code" | "raw";
  source: Multi;
  outputs?: Output[];
  execution_count?: number | null;
}

function Markdown({ source }: { source: string }) {
  const html = useMemo(() => DOMPurify.sanitize(marked.parse(source, { async: false }) as string), [source]);
  return <div className="nb-md" dangerouslySetInnerHTML={{ __html: html }} />;
}

function OutputView({ out }: { out: Output }) {
  if (out.output_type === "stream") {
    return <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-[12.5px] leading-5">{join(out.text)}</pre>;
  }
  if (out.output_type === "error") {
    return (
      <pre className="overflow-x-auto whitespace-pre-wrap rounded border border-red-400/20 bg-red-400/10 p-3 font-mono text-[12.5px] text-red-300">
        {stripAnsi((out.traceback || [`${out.ename}: ${out.evalue}`]).join("\n"))}
      </pre>
    );
  }
  const data = out.data || {};
  if (data["image/png"]) {
    return <img alt="Chart output" className="max-w-full" src={`data:image/png;base64,${join(data["image/png"]).replace(/\n/g, "")}`} />;
  }
  if (data["image/svg+xml"]) {
    return <img alt="Chart output" className="max-w-full" src={`data:image/svg+xml;utf8,${encodeURIComponent(join(data["image/svg+xml"]))}`} />;
  }
  if (data["text/html"]) {
    const html = join(data["text/html"]);
    if (/<script/i.test(html)) {
      // Interactive output (e.g. Plotly): isolated in a sandboxed frame.
      return <iframe title="Interactive output" sandbox="allow-scripts" srcDoc={html} className="h-[460px] w-full rounded border border-line bg-white" />;
    }
    return <div className="nb-out nb-out-html" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(html) }} />;
  }
  if (data["text/plain"]) {
    return <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-[12.5px] leading-5">{join(data["text/plain"])}</pre>;
  }
  return null;
}

export default function NotebookRenderer({ notebook }: { notebook: { cells: Cell[] } }) {
  return (
    <div className="space-y-4">
      {notebook.cells.map((cell, i) => {
        const source = join(cell.source);
        if (cell.cell_type === "markdown") {
          return (
            <div key={i} className="panel px-5 py-3">
              <Markdown source={source} />
            </div>
          );
        }
        if (cell.cell_type !== "code") return null;
        const outputs = (cell.outputs || []).filter((o) => o.output_type !== "execute_result" || o.data);
        return (
          <div key={i} className="panel overflow-hidden">
            <div className="flex">
              <span className="w-14 shrink-0 bg-paper pt-3 text-center font-mono text-[11px] text-ink-faint">[{cell.execution_count ?? " "}]</span>
              <pre className="flex-1 overflow-x-auto bg-[#080B12] p-3 font-mono text-[12.5px] leading-5 text-slate-100">{source}</pre>
            </div>
            {outputs.length > 0 && (
              <div className="nb-out space-y-2 border-t border-line px-4 py-3">
                {outputs.map((o, j) => <OutputView key={j} out={o} />)}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
