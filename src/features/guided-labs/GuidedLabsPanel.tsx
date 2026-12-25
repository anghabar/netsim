import { useEffect, useState } from 'react';
import { CheckCircle2, Circle, XCircle } from 'lucide-react';
import type { FeaturePanelProps } from '../featureRegistry';
import { useNetworkStore } from '../../store/useNetworkStore';
import { isLabInProgress } from '../../store/topologyAutosave';
import { getActiveLab, setActiveLab, subscribeActiveLab } from './domain/activeLab';
import { describeLoadError, LAB_LISTINGS, loadGuidedLab, type LabFetcher } from './domain/catalog';
import { labMatchesSearch } from './domain/labSearch';
import { evaluateLab } from './domain/criteria';
import { COMMAND_STYLE_LABEL, commandStylesOf, type CommandStyle } from './domain/commandStyle';
import { ALL_LABS } from '../../data/labs/index';
import { openScenarioLab } from './openScenarioLab';
import { loadActiveLab, loadProgress, recordCheck, saveActiveLab, saveProgress, type GuidedProgress } from './domain/progress';
import { buildGuidedLabTopology } from './domain/setup';
import type { GuidedLab, LabCheckResult } from './domain/types';

const browserFetch: LabFetcher = (url, init) => fetch(url, init);

const LEVEL_LABEL = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' } as const;

function ResultMark({ pass }: { pass: boolean | null }) {
  if (pass === null) return <Circle className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />;
  return pass ? (
    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
  ) : (
    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
  );
}

export default function GuidedLabsPanel({ onClose }: FeaturePanelProps) {
  const [progress, setProgress] = useState<GuidedProgress>(() => loadProgress(useNetworkStore.getState().runtime.storage));
  const [lab, setLab] = useState<GuidedLab | null>(
    () => getActiveLab() ?? loadActiveLab(useNetworkStore.getState().runtime.storage),
  );

  const [result, setResult] = useState<LabCheckResult | null>(null);
  const [hints, setHints] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const labRunning = useNetworkStore((state) => isLabInProgress(state.currentLabSession));
  const [styles, setStyles] = useState<Record<string, CommandStyle[]>>({});
  const [styleFilter, setStyleFilter] = useState<'all' | CommandStyle>('all');
  const [query, setQuery] = useState('');
  const visibleListings = LAB_LISTINGS.filter(
    (item) => (styleFilter === 'all' || (styles[item.id] ?? []).includes(styleFilter)) && labMatchesSearch(item, query),
  );

  // The empty-canvas button can start a lab while this panel is already open.
  useEffect(() => subscribeActiveLab(() => {
    const next = getActiveLab();
    setLab(next);
    if (next !== null) {
      setResult(null);
      setHints({});
      setNotice(null);
      setConfirmId(null);
    }
  }), []);

  // Each lab's command style comes from its own device models; the lab files stay neutral.
  useEffect(() => {
    let cancelled = false;
    void Promise.all(
      LAB_LISTINGS.map(async (item) => {
        const loaded = await loadGuidedLab(item.id, browserFetch, import.meta.env.BASE_URL);
        return [item.id, loaded.ok ? commandStylesOf(loaded.value) : []] as const;
      }),
    ).then((entries) => {
      if (!cancelled) setStyles(Object.fromEntries(entries));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const start = async (id: string): Promise<void> => {
    const state = useNetworkStore.getState();
    // The canvas is read at click time: replacing a non-empty canvas needs a second click.
    if ((state.devices.length > 0 || state.cables.length > 0) && confirmId !== id) {
      setConfirmId(id);
      setNotice(null);
      return;
    }
    setConfirmId(null);
    setBusy(true);
    setNotice(null);
    const loaded = await loadGuidedLab(id, browserFetch, import.meta.env.BASE_URL);
    if (!loaded.ok) {
      setBusy(false);
      setNotice(describeLoadError(loaded.error));
      return;
    }
    const { ids, random } = state.runtime;
    const built = buildGuidedLabTopology(loaded.value, { ids, random });
    if (!built.ok) {
      setBusy(false);
      setNotice('The lab topology could not be built.');
      return;
    }
    const replaced = state.replaceTopology(built.value);
    setBusy(false);
    if (!replaced.ok) {
      setNotice(
        replaced.error === 'lab-in-progress'
          ? 'Finish or reset the current lab before starting a guided lab.'
          : 'The lab topology was rejected by validation.',
      );
      return;
    }
    setActiveLab(loaded.value);
    saveActiveLab(state.runtime.storage, loaded.value);
    setLab(loaded.value);
    setResult(null);
    setHints({});
  };

  const startScenario = (id: string): void => {
    const { devices, cables } = useNetworkStore.getState();
    // Same rule as the guided labs: replacing a non-empty canvas needs a second click.
    if ((devices.length > 0 || cables.length > 0) && confirmId !== `scenario:${id}`) {
      setConfirmId(`scenario:${id}`);
      return;
    }
    setConfirmId(null);
    openScenarioLab(id);
    onClose();
  };

  const check = (): void => {
    if (lab === null) return;
    const { devices, cables, runtime } = useNetworkStore.getState();
    const checked = evaluateLab(lab, devices, cables);
    setResult(checked);
    const next = recordCheck(progress, checked);
    setProgress(next);
    // Progress stays in this browser; a full or disabled store only loses it after the visit.
    saveProgress(runtime.storage, next);
  };

  const leave = (): void => {
    setActiveLab(null);
    saveActiveLab(useNetworkStore.getState().runtime.storage, null);
    setLab(null);
    setResult(null);
    setNotice(null);
  };

  if (lab === null) {
    return (
      <div className="min-w-0 space-y-3 p-1">
        <p className="text-xs leading-snug text-zinc-400">
          Short hands-on labs. Each one loads a topology onto the canvas; you configure it in the consoles and press
          Check. Progress is kept only in this browser.
        </p>
        {labRunning && (
          <p className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            A lab is in progress. Finish or reset it to start a guided lab.
          </p>
        )}
        {notice !== null && (
          <p role="status" className="rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
            {notice}
          </p>
        )}
        <label className="flex flex-col gap-1 text-xs text-zinc-300">
          Search labs
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Command, topic or level"
            aria-label="Search labs by command, topic or level"
            className="rounded-lg border border-white/20 bg-black/60 px-2 py-1 text-xs text-white"
          />
        </label>
        <label className="flex items-center gap-2 text-xs text-zinc-300">
          Show
          <select
            value={styleFilter}
            onChange={(event) => setStyleFilter(event.target.value as 'all' | CommandStyle)}
            className="rounded-lg border border-white/20 bg-black/60 px-2 py-1 text-xs text-white"
          >
            <option value="all">All labs</option>
            <option value="ios">{COMMAND_STYLE_LABEL.ios} only</option>
            <option value="vrp">{COMMAND_STYLE_LABEL.vrp} only</option>
          </select>
        </label>
        <ul className="space-y-2">
          {visibleListings.map((item) => {
            const entry = Object.prototype.hasOwnProperty.call(progress, item.id) ? progress[item.id] : undefined;
            const awaiting = confirmId === item.id;
            const labStyles = styles[item.id] ?? [];
            return (
              <li key={item.id} className="min-w-0 rounded-xl border border-white/10 bg-black/30 p-3">
                <div className="flex flex-wrap items-center gap-x-2 text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                  <span>{LEVEL_LABEL[item.level]}</span>
                  <span>{item.minutes} min</span>
                  {labStyles.map((style) => (
                    <span key={style} className="rounded bg-sky-500/15 px-1.5 py-0.5 text-sky-200">
                      {COMMAND_STYLE_LABEL[style]}
                    </span>
                  ))}
                  {entry?.completed === true && <span className="text-emerald-400">Completed</span>}
                </div>
                <p className="mt-1 break-words text-sm font-semibold text-white">{item.title}</p>
                <p className="mt-1 break-words text-xs text-zinc-300">{item.summary}</p>
                {awaiting && (
                  <p className="mt-2 text-xs text-amber-200">
                    This replaces everything on the canvas. Press the button again to continue.
                  </p>
                )}
                <button
                  type="button"
                  disabled={busy || labRunning}
                  onClick={() => void start(item.id)}
                  className="mt-2 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-50"
                >
                  {awaiting ? 'Replace canvas and start' : entry !== undefined ? 'Start again' : 'Start'}
                </button>
              </li>
            );
          })}
        </ul>
        {query.trim() !== '' && visibleListings.length === 0 && (
          <p role="status" className="text-xs text-zinc-400">No lab matches that search.</p>
        )}
        {ALL_LABS.length > 0 && (
          <section aria-labelledby="scenario-labs-heading" className="space-y-2 border-t border-white/10 pt-3">
            <h3 id="scenario-labs-heading" className="text-xs font-bold uppercase tracking-widest text-zinc-400">
              Scenario labs
            </h3>
            <p className="text-xs leading-snug text-zinc-400">
              Older labs that you finish by typing commands in the consoles. Each one loads its topology and shows its steps.
            </p>
            <ul className="space-y-2">
              {ALL_LABS.map((scenario) => (
                <li key={scenario.id} className="min-w-0 rounded-xl border border-white/10 bg-black/30 p-3">
                  <p className="break-words text-sm font-semibold text-white">{scenario.title}</p>
                  <p className="mt-1 break-words text-xs text-zinc-300">{scenario.description}</p>
                  <button
                    type="button"
                    disabled={labRunning}
                    onClick={() => startScenario(scenario.id)}
                    className="mt-2 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-50"
                  >
                    {confirmId === `scenario:${scenario.id}` ? 'Replace canvas and start' : 'Open scenario lab'}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  }

  const resultFor = (taskId: string) => result?.tasks.find((t) => t.taskId === taskId);

  return (
    <div className="min-w-0 space-y-3 p-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="min-w-0 break-words text-sm font-bold text-white">{lab.title}</h3>
        <button type="button" onClick={leave} className="text-xs text-zinc-300 underline hover:text-white">
          All labs
        </button>
      </div>
      <p className="break-words text-xs text-zinc-300">{lab.summary}</p>
      <ul className="list-disc space-y-1 pl-4 text-xs text-zinc-300">
        {lab.objectives.map((objective) => (
          <li key={objective} className="break-words">
            {objective}
          </li>
        ))}
      </ul>

      <ol className="space-y-3">
        {lab.tasks.map((task, index) => {
          const taskResult = resultFor(task.id);
          const shown = hints[task.id] ?? 0;
          return (
            <li key={task.id} className="min-w-0 rounded-xl border border-white/10 bg-black/30 p-3">
              <p className="break-words text-sm font-semibold text-white">
                {index + 1}. {task.title}
              </p>
              <p className="mt-1 break-words text-xs text-zinc-300">{task.description}</p>
              <ul className="mt-2 space-y-1">
                {task.criteria.map((criterion, i) => {
                  const r = taskResult?.results[i];
                  return (
                    <li key={`${criterion.type}-${i}`} className="flex min-w-0 items-start gap-2 text-xs text-zinc-200">
                      <ResultMark pass={r === undefined ? null : r.pass} />
                      <span className="min-w-0 break-words">
                        {criterion.label}
                        {r !== undefined && !r.pass && <span className="block text-red-300">{r.detail}</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {task.hints.slice(0, shown).map((hint) => (
                <p key={hint} className="mt-2 break-words rounded-lg bg-sky-500/10 px-2 py-1 text-xs text-sky-200">
                  Hint: {hint}
                </p>
              ))}
              {shown < task.hints.length && (
                <button
                  type="button"
                  onClick={() => setHints((current) => ({ ...current, [task.id]: shown + 1 }))}
                  className="mt-2 text-xs text-sky-300 underline hover:text-white"
                >
                  {shown === 0 ? 'Show a hint' : 'Show another hint'}
                </button>
              )}
            </li>
          );
        })}
      </ol>

      <button
        type="button"
        onClick={check}
        className="w-full rounded-lg bg-emerald-500/90 px-3 py-2 text-sm font-bold text-black hover:bg-emerald-400"
      >
        Check
      </button>
      {result !== null && (
        <p role="status" className={`text-xs font-semibold ${result.pass ? 'text-emerald-300' : 'text-amber-200'}`}>
          {result.pass
            ? 'Lab complete. Every check passes.'
            : `${result.tasks.filter((t) => t.pass).length} of ${result.tasks.length} tasks done.`}
        </p>
      )}
    </div>
  );
}
