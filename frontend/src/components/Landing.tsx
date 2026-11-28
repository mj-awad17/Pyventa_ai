import { Link } from "react-router-dom";

const steps = [
  ["Upload your data", "Add CSV, Excel, or JSON files. Pyventa.ai inspects their structure before analysis."],
  ["Describe your objective", "Ask a specific question or leave the request open for data-led exploration."],
  ["Generate and execute", "The notebook is written, then its cells are run and checked."],
  ["Preview and download", "Review the executed notebook and download it in standard .ipynb format."],
];

const features = [
  ["01", "Advanced exploratory analysis", "Profile columns, missing values, distributions, relationships, and patterns."],
  ["02", "Dataset-led insights", "Focus analysis on what the uploaded data can actually support."],
  ["03", "KPI discovery", "Explore useful derived metrics when the available fields provide enough context."],
  ["04", "Machine learning", "Consider suitable modeling, preprocessing, validation, and evaluation when there is a meaningful task."],
  ["05", "Professional notebooks", "Get structured explanations alongside executable Python, tables, and visualizations."],
  ["06", "Preview and export", "Inspect the generated notebook in your browser and download the .ipynb file."],
];

const analysisLevels = [
  ["Beginner", "Step-by-step explanations and accessible code."],
  ["Intermediate", "Thorough EDA, derived metrics, and practical modeling."],
  ["Expert", "Technical interpretation and robust analysis methods."],
];

function ProductPreview() {
  return (
    <div className="relative animate-fade-up-delay" role="img" aria-label="Illustrative notebook interface preview">
      <div className="absolute -inset-5 -z-10 rounded-[28px] bg-brand/5 blur-2xl" />
      <div className="overflow-hidden rounded-2xl border border-line bg-[#111927] shadow-[0_24px_70px_rgba(0,0,0,.32)]">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <img src="/pyventa-logo.png" alt="" className="h-7 w-8 rounded-md object-contain" aria-hidden="true" />
            <div>
              <p className="text-xs font-semibold text-white">Notebook workspace</p>
              <p className="text-[10px] text-ink-faint">Illustrative interface</p>
            </div>
          </div>
          <span className="rounded-full border border-line px-2.5 py-1 text-[10px] font-medium text-ink-soft">.ipynb</span>
        </div>
        <div className="grid gap-3 p-4 sm:grid-cols-[0.8fr_1.2fr]">
          <div className="space-y-2">
            <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-ink-faint">Analysis outline</p>
            {["Dataset profile", "Data quality", "Relationships", "Findings"].map((item, index) => (
              <div key={item} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${index === 0 ? "border-brand/30 bg-brand/5 text-white" : "border-line bg-[#0D121C] text-ink-soft"}`}>
                <span className={`grid h-5 w-5 place-items-center rounded-md text-[10px] font-semibold ${index === 0 ? "bg-brand text-[#080B12]" : "bg-[#182233] text-ink-faint"}`}>{index + 1}</span>
                {item}
              </div>
            ))}
          </div>
          <div className="space-y-3">
            <div className="rounded-xl border border-line bg-[#0D121C] p-3">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-ink-faint">Executable Python</p>
              <pre className="overflow-hidden whitespace-pre-wrap font-mono text-[11px] leading-5 text-ink-soft">{`# Analysis is tailored to your dataset
profile = df.describe(include="all")
display(profile)`}</pre>
            </div>
            <div className="flex min-h-20 items-center justify-center rounded-xl border border-dashed border-line bg-[#0D121C] px-4 text-center">
              <p className="text-xs text-ink-faint">Visualizations are generated from your uploaded data</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  return (
    <div>
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-14 md:grid-cols-[1fr_1fr] md:pt-20">
        <div className="animate-fade-up">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-[#111927] px-3 py-1.5 text-xs font-semibold tracking-wide text-ink-soft">
            <span className="h-2 w-2 rounded-full bg-brand" />
            AI-POWERED DATA SCIENCE
          </div>
          <h1 className="text-5xl font-bold leading-[1.02] sm:text-6xl lg:text-[68px]">
            Your data.<br />
            <span className="gradient-text">Your question.</span>
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-ink-soft sm:text-lg">
            Upload your dataset, describe what you want to discover, and let Pyventa.ai turn your data into meaningful insights and executable Jupyter notebooks.
          </p>
          <p className="mt-3 max-w-xl text-sm leading-6 text-ink-faint">
            Get relevant analysis, visualizations, explanations, and machine learning workflows without building everything from scratch.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/create" className="btn-primary !rounded-[10px] !px-6">Create notebook <span aria-hidden="true">→</span></Link>
            <a href="#how" className="btn-ghost !rounded-[10px] !px-6">See how it works</a>
          </div>
          {/* <p className="mt-4 text-sm text-ink-faint">No account required. Sign up only if you want to save your notebooks and access your history.</p> */}
        </div>
        <ProductPreview />
      </section>

      {/* <section id="how" className="scroll-mt-24 border-y border-line bg-[#0D121C]">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Simple workflow</p>
          <h2 className="mt-3 max-w-2xl text-3xl font-bold sm:text-4xl">From raw data to meaningful insights in four steps.</h2>
          <p className="mt-3 max-w-2xl text-ink-soft">A straightforward workflow that transforms your dataset into a professional, executable notebook.</p>
          <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map(([title, body], index) => (
              <li key={title} className="panel min-h-48 p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#46536A]">
                <span className="font-display text-sm font-bold text-brand">STEP 0{index + 1}</span>
                <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-ink-soft">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="features" className="scroll-mt-24 mx-auto max-w-6xl px-5 py-16">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">What you can do</p>
          <h2 className="mt-3 text-3xl font-bold sm:text-4xl">Everything your data needs to tell its story.</h2>
          <p className="mt-3 leading-7 text-ink-soft">From understanding your dataset to evaluating predictive models, explore what is possible with AI-assisted data analysis.</p>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(([number, title, body]) => (
            <article key={number} className="panel min-h-48 p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#46536A]">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand/10 font-mono text-xs font-semibold text-brand">{number}</span>
              <h3 className="mt-4 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-ink-soft">{body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="border-y border-line bg-[#0D121C]">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Beyond basic EDA</p>
          <h2 className="mt-3 text-3xl font-bold sm:text-4xl">More than charts. Discover what matters.</h2>
          <p className="mt-3 max-w-3xl leading-7 text-ink-soft">Pyventa.ai adapts its analysis to your dataset and objectives. It can investigate relationships, explore statistical patterns, identify useful metrics, and consider suitable modeling opportunities.</p>
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            <article className="panel p-6">
              <h3 className="text-xl font-semibold">Exploratory intelligence</h3>
              <ul className="mt-4 grid gap-2 text-sm text-ink-soft sm:grid-cols-2">
                {["Dataset profiling", "Missing-value investigation", "Statistical summaries", "Variable relationships", "Segment and trend analysis", "Grounded findings"].map((item) => <li key={item} className="flex gap-2"><span className="text-brand">✓</span>{item}</li>)}
              </ul>
            </article>
            <article className="panel p-6">
              <h3 className="text-xl font-semibold">Predictive intelligence</h3>
              <ul className="mt-4 grid gap-2 text-sm text-ink-soft sm:grid-cols-2">
                {["Problem identification", "Feature preparation", "Leakage-aware validation", "Baseline models", "Model comparison", "Evaluation and interpretation"].map((item) => <li key={item} className="flex gap-2"><span className="text-brand">✓</span>{item}</li>)}
              </ul>
              <p className="mt-4 border-t border-line pt-3 text-xs leading-5 text-ink-faint">Machine learning is only included when the dataset and objective support a meaningful task.</p>
            </article>
          </div>
        </div>
      </section>

      <section id="about" className="scroll-mt-24 mx-auto max-w-6xl px-5 py-16">
        <div className="grid gap-10 md:grid-cols-[0.9fr_1.1fr]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Built around your data</p>
            <h2 className="mt-3 text-3xl font-bold sm:text-4xl">Your dataset determines the analysis.</h2>
            <p className="mt-4 leading-7 text-ink-soft">Each notebook adapts to the available data, your instructions, and the explanation level you choose. It does not force the same workflow onto every dataset.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {analysisLevels.map(([level, description]) => (
              <article key={level} className="panel p-4">
                <h3 className="font-semibold text-brand">{level}</h3>
                <p className="mt-2 text-sm leading-6 text-ink-soft">{description}</p>
              </article>
            ))}
          </div>
        </div>
        <div className="mt-12 grid gap-4 rounded-2xl border border-line bg-[#0D121C] p-6 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Simple and accessible</p>
            <h3 className="mt-2 text-2xl font-semibold">Start analyzing. No account required.</h3>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-ink-soft">Generate and download as a guest. Accounts let you access saved notebooks and history. Guest notebooks expire after a limited retention period.</p>
          </div>
          <Link to="/create" className="btn-primary !rounded-[10px]">Start analyzing <span aria-hidden="true">→</span></Link>
        </div>
      </section>

      <section className="px-5 pb-16">
        <div className="relative mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 overflow-hidden rounded-2xl border border-line bg-[#111927] px-7 py-9 sm:flex-row sm:items-center sm:px-10">
          <div className="pointer-events-none absolute -right-10 -top-20 h-56 w-56 rounded-full bg-brand/5 blur-3xl" />
          <div className="relative">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Ready when you are</p>
            <h2 className="mt-2 text-2xl font-bold sm:text-3xl">Have a dataset? Let’s discover what’s inside.</h2>
            <p className="mt-2 text-sm text-ink-soft">Start with one file and turn raw data into a clear, useful notebook.</p>
          </div>
          <Link to="/create" className="relative btn-primary !rounded-[10px] !px-6">Create your notebook <span aria-hidden="true">→</span></Link>
        </div>
      </section> */}
    </div>
  );
}
