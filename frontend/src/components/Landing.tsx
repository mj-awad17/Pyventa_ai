import { Link } from "react-router-dom";

function NotebookMock() {
  const bars = [62, 88, 47, 74, 95, 58];
  return (
    <div className="panel overflow-hidden shadow-[8px_8px_0_0_#0E1726]" aria-hidden="true">
      <div className="flex items-center gap-1.5 border-b border-line bg-paper px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-line" /><span className="h-2.5 w-2.5 rounded-full bg-line" /><span className="h-2.5 w-2.5 rounded-full bg-line" />
        <span className="ml-3 font-mono text-xs text-ink-faint">notebook_3fa9c2.ipynb</span>
      </div>
      <div className="space-y-3 p-4">
        <div className="rounded-md border-l-4 border-brand bg-brand-tint px-3 py-2 text-xs">
          This notebook was created with the help of <b>Pyventa.ai</b>
        </div>
        <div className="flex gap-3">
          <span className="w-10 shrink-0 pt-2 font-mono text-[11px] text-ink-faint">In [1]</span>
          <pre className="flex-1 overflow-hidden rounded-md bg-ink p-3 font-mono text-[11.5px] leading-5 text-slate-200">
{`df = pd.read_csv("sales.csv")
df.groupby("region")["revenue"].sum()
  .sort_values().plot(kind="barh")`}
          </pre>
        </div>
        <div className="flex gap-3">
          <span className="w-10 shrink-0 pt-2 font-mono text-[11px] text-ink-faint">Out [1]</span>
          <div className="flex h-28 flex-1 items-end gap-2 rounded-md border border-line px-3 pb-2">
            {bars.map((h, i) => (
              <div key={i} className={`flex-1 rounded-t ${i === 4 ? "bg-marker" : "bg-brand"}`} style={{ height: `${h}%` }} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const steps = [
  ["Upload your data", "CSV, Excel or JSON. Up to 5 files, 5 MB each."],
  ["Say what you want", "Plain language: “find what drives churn and compare three models”."],
  ["We write and run it", "The data is inspected, the notebook is written, and every cell is executed in an isolated environment."],
  ["Preview and download", "Check the code, tables and charts in your browser, then take the .ipynb."],
];

export default function Landing() {
  return (
    <div>
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-14 md:grid-cols-[1.05fr_1fr] md:pt-20">
        <div>
          <h1 className="text-4xl font-bold leading-[1.05] sm:text-5xl lg:text-6xl">
            Describe the analysis. Get a notebook that <span className="bg-marker px-1.5">already ran</span>.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-ink-soft">
            Upload a dataset, tell Pyventa.ai what you want to learn, and download a Jupyter notebook with code,
            explanations, tables and charts, with every cell executed.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/create" className="btn-primary !px-6 !py-3 text-base">Create notebook</Link>
            <a href="#how" className="btn-ghost !px-6 !py-3 text-base">See how it works</a>
          </div>
          <p className="mt-4 text-sm text-ink-faint">No account needed. Sign up only if you want to keep your notebooks.</p>
        </div>
        <NotebookMock />
      </section>

      <section id="how" className="border-y border-line bg-white/70">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <h2 className="text-3xl font-bold">From file to finished notebook in four steps</h2>
          <ol className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map(([title, body], i) => (
              <li key={title} className="panel p-5">
                <span className="font-mono text-sm text-brand">Step {i + 1}</span>
                <h3 className="mt-1 text-lg font-bold">{title}</h3>
                <p className="mt-2 text-sm text-ink-soft">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-10 px-5 py-16 md:grid-cols-2">
        <div>
          <h2 className="text-2xl font-bold">Exploratory analysis</h2>
          <p className="mt-2 text-ink-soft">Overview, data types, missing values, duplicates, statistics, univariate and bivariate views, correlations, visualisations and written findings.</p>
        </div>
        <div>
          <h2 className="text-2xl font-bold">Machine learning</h2>
          <p className="mt-2 text-ink-soft">Problem definition, preprocessing, feature engineering, train/test split, several models, evaluation and a side-by-side comparison.</p>
        </div>
        <p className="md:col-span-2 max-w-3xl text-ink-soft">
          The structure follows your instructions and your data rather than a fixed template. Guest notebooks are kept for a limited time;
          registered accounts keep a history you can reopen and download any time.
        </p>
      </section>

      <section className="bg-ink text-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-5 px-5 py-12 sm:flex-row sm:items-center">
          <h2 className="text-2xl font-bold sm:text-3xl">Have a dataset? Start with one file.</h2>
          <Link to="/create" className="btn bg-marker text-ink hover:bg-yellow-300 !px-6 !py-3 text-base">Create notebook</Link>
        </div>
      </section>
    </div>
  );
}
