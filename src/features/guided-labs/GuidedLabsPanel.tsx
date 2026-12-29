import { useDeferredValue, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { FeaturePanelProps } from '../featureRegistry';
import { useNetworkStore } from '../../store/useNetworkStore';
import { isLabInProgress } from '../../store/topologyAutosave';
import { getActiveLab, setActiveLab, subscribeActiveLab } from './domain/activeLab';
import { describeLoadError, LAB_LISTINGS, loadGuidedLab, type LabFetcher } from './domain/catalog';
import { labMatchesSearch } from './domain/labSearch';
import { evaluateLab } from './domain/criteria';
import { COMMAND_STYLE_LABEL, commandStylesOf, type CommandStyle } from './domain/commandStyle';
import { ALL_LABS } from '../../data/labs/index';
import { UiIcon } from '../../components/UI/Icon';
import { cn } from '../../utils/cn';
import { labSheetOnPhone } from '../../utils/labSheet';
import { useLabSheet } from '../../utils/labSheetStore';
import { LAB_TOPICS, topicOfLab } from './domain/labMap';
import { metCount, nextStep } from './domain/nextStep';
import { openScenarioLab } from './openScenarioLab';
import { loadActiveLab, loadProgress, recordCheck, saveActiveLab, saveProgress, type GuidedProgress } from './domain/progress';
import { buildGuidedLabTopology } from './domain/setup';
import type { GuidedLab, LabCheckResult } from './domain/types';

const browserFetch: LabFetcher = (url, init) => fetch(url, init);

const LEVEL_LABEL = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' } as const;

const LEVEL_STARS = { beginner: 1, intermediate: 2, advanced: 3 } as const;

/** Met, not met yet, or failed at the last check: three shapes, not only three colours. */
function ResultMark({ met, failed }: { met: boolean; failed: boolean }) {
  return (
    <span
      className={cn(
        'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center',
        met ? 'border border-line-strong bg-green text-ink' : failed ? 'border border-line-strong bg-bad text-page' : 'border border-line-strong',
      )}
      role="img"
      aria-label={met ? 'met' : failed ? 'not met' : 'not met yet'}
    >
      {met && <UiIcon name="check" />}
      {!met && failed && <UiIcon name="close" size={14} />}
    </span>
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

  // The checks are read from the network as it is, so the card shows what is already met.
  const devices = useNetworkStore((state) => state.devices);
  const cables = useNetworkStore((state) => state.cables);
  const seenDevices = useDeferredValue(devices);
  const seenCables = useDeferredValue(cables);
  const live = useMemo(
    () => (lab === null ? null : evaluateLab(lab, seenDevices, seenCables)),
    [lab, seenDevices, seenCables],
  );
  const openConsole = useNetworkStore((state) => state.openConsole);
  const closeToolPanel = useNetworkStore((state) => state.closeToolPanel);
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const folded = useLabSheet((state) => state.folded);
  const setLine = useLabSheet((state) => state.setLine);
  const phone = useSyncExternalStore(
    (onStoreChange) => {
      if (typeof window === 'undefined') return () => undefined;
      window.addEventListener('resize', onStoreChange);
      return () => window.removeEventListener('resize', onStoreChange);
    },
    () => typeof window !== 'undefined' && labSheetOnPhone(window.innerWidth, lab !== null, window.innerHeight),
    () => false,
  );
  const sheetLine = useMemo(() => {
    if (lab === null) return '';
    const stepNow = live === null ? null : nextStep(lab, live);
    if (stepNow !== null) return `Next step: ${stepNow.label}`;
    if (result?.pass === true) return 'Lab complete. Every check passes.';
    return 'Every check is met. Press Check to confirm the lab.';
  }, [lab, live, result]);

  useEffect(() => {
    setLine(sheetLine);
  }, [sheetLine, setLine]);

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
      <div data-lab-map className="min-w-0 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0 max-w-[62ch]">
            <p className="title text-[22px]">{LAB_LISTINGS.length} guided labs</p>
            <p className="text-[15px] leading-snug text-dim">
              Short hands-on labs. Each one loads a topology onto the canvas; you configure it in the consoles and press
              Check. Progress is kept only in this browser. One star is beginner, two intermediate, three advanced.
            </p>
          </div>
          <div className="flex min-w-0 flex-wrap items-end gap-3 max-md:w-full">
          <label className="flex min-w-0 flex-col gap-1 font-bold max-md:w-full">
            Search labs
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Command, topic or level"
              aria-label="Search labs by command, topic or level"
              className="field w-64 max-w-full font-normal max-md:w-full"
            />
          </label>
          <label className="flex items-center gap-2 font-bold">
            Show
            <select
              value={styleFilter}
              onChange={(event) => setStyleFilter(event.target.value as 'all' | CommandStyle)}
              className="field w-auto"
            >
              <option value="all">All labs</option>
              <option value="ios">{COMMAND_STYLE_LABEL.ios} only</option>
              <option value="vrp">{COMMAND_STYLE_LABEL.vrp} only</option>
            </select>
          </label>
          </div>
        </div>
        {labRunning && <p className="note">A lab is in progress. Finish or reset it to start a guided lab.</p>}
        {notice !== null && (
          <p role="status" className="card font-bold text-bad">
            {notice}
          </p>
        )}

        {LAB_TOPICS.map((topic) => {
          const inTopic = visibleListings.filter((item) => topicOfLab(item.id) === topic.id);
          if (inTopic.length === 0) return null;
          return (
            <section key={topic.id} aria-label={topic.title} className="border-t border-line pt-3">
              <h3 className="mb-2 font-bold">{topic.title}</h3>
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
                {inTopic.map((item) => {
                  const entry = Object.prototype.hasOwnProperty.call(progress, item.id) ? progress[item.id] : undefined;
                  const awaiting = confirmId === item.id;
                  const labStyles = styles[item.id] ?? [];
                  return (
                    <li key={item.id} className="flex min-w-0 flex-col items-center">
                      <div className="flex w-full flex-1 flex-col gap-1 rounded border border-line bg-panel p-3 text-fg">
                        <p className="break-words text-[16px] font-bold leading-tight">{item.title}</p>
                        <p className="flex flex-wrap items-center gap-x-2 text-[14px]">
                          <span className="flex gap-0.5 text-warn" role="img" aria-label={LEVEL_LABEL[item.level]}>
                            {Array.from({ length: LEVEL_STARS[item.level] }, (_, i) => (
                              <UiIcon key={i} name="star" size={14} />
                            ))}
                          </span>
                          <span>
                            {item.minutes} min{labStyles.map((style) => `, ${COMMAND_STYLE_LABEL[style]}`).join('')}
                          </span>
                        </p>
                        {entry?.completed === true && (
                          <p className="flex items-center gap-1 text-[14px] font-bold">
                            <UiIcon name="check" /> Completed
                          </p>
                        )}
                        <p className="break-words text-[14px] leading-snug">{item.summary}</p>
                        {awaiting && (
                          <p className="text-[14px] font-bold">This replaces everything on the canvas. Press the button again to continue.</p>
                        )}
                        <div className="mt-auto flex flex-col pt-3">
                        <button
                          type="button"
                          disabled={busy || labRunning}
                          onClick={() => void start(item.id)}
                          className="btn"
                        >
                          {awaiting ? 'Replace canvas and start' : entry !== undefined ? 'Start again' : 'Start'}
                        </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}

        {query.trim() !== '' && visibleListings.length === 0 && (
          <p role="status" className="text-dim">No guided lab matches that search.</p>
        )}

        {ALL_LABS.length > 0 && (
          <section aria-labelledby="scenario-labs-heading" className="space-y-3 border-t border-line pt-3">
            <h3 id="scenario-labs-heading" className="title text-xl">
              Scenario labs
            </h3>
            <p className="text-[15px] leading-snug text-dim">
              Optional older labs. Start with a guided lab above. Each one loads its topology and shows its steps.
            </p>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
              {ALL_LABS.map((scenario) => (
                <li key={scenario.id} className="card flex min-w-0 flex-col gap-1">
                  <p className="break-words font-bold">{scenario.title}</p>
                  <p className="break-words text-[14px] leading-snug">{scenario.description}</p>
                  <button type="button" disabled={labRunning} onClick={() => startScenario(scenario.id)} className="btn mt-auto">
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
  const liveFor = (taskId: string) => live?.tasks.find((t) => t.taskId === taskId);
  const step = live === null ? null : nextStep(lab, live);
  const count = live === null ? null : metCount(lab, live);
  const stepDevice = step === null ? undefined : devices.find((device) => device.hostname === step.device);
  const labStyles = commandStylesOf(lab);

  if (phone && folded) {
    return null;
  }

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="title min-w-0 break-words text-lg">{lab.title}</h3>
        <button type="button" onClick={leave} className="btn">
          All labs
        </button>
      </div>
      <p className="text-[14px] text-dim">
        {[LEVEL_LABEL[lab.level], `${lab.minutes} min`, ...labStyles.map((style) => COMMAND_STYLE_LABEL[style])].join(' · ')}
        {count !== null && (
          <>
            {' · '}
            <b>
              {count.met} of {count.all}
            </b>{' '}
            met
          </>
        )}
      </p>

      <div className="note mx-1 space-y-2">
        {step !== null ? (
          <>
            <p className="text-[14px]">Next step: {step.taskTitle}</p>
            <p className="break-words font-bold leading-snug" aria-live="polite">
              {step.label}
            </p>
            {stepDevice !== undefined && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  openConsole(stepDevice.id);
                  // On a phone this window covers the console.
                  if (window.innerWidth < 768) closeToolPanel();
                }}
              >
                Open {stepDevice.hostname} console
              </button>
            )}
          </>
        ) : (
          <p className="font-bold" aria-live="polite">
            {result?.pass === true ? 'Lab complete. Every check passes.' : 'Every check is met. Press Check to confirm the lab.'}
          </p>
        )}
      </div>

      <details className="text-[14px]">
        <summary className="min-h-[28px] cursor-pointer font-bold max-md:min-h-[44px]">About this lab</summary>
        <p className="mt-1 break-words leading-snug">{lab.summary}</p>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          {lab.objectives.map((objective) => (
            <li key={objective} className="break-words">
              {objective}
            </li>
          ))}
        </ul>
      </details>

      <ol>
        {lab.tasks.map((task, index) => {
          const taskResult = resultFor(task.id);
          const now = liveFor(task.id);
          const met = task.criteria.filter((_c, i) => now?.results[i]?.pass === true).length;
          const done = met === task.criteria.length;
          const current = step?.taskId === task.id;
          const open = opened[`${lab.id}:${task.id}`] ?? (current || (taskResult !== undefined && !taskResult.pass));
          const shown = hints[task.id] ?? 0;
          return (
            <li key={task.id} className="min-w-0 border-t border-line-strong py-2">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpened((value) => ({ ...value, [`${lab.id}:${task.id}`]: !open }))}
                className="flex min-h-[32px] w-full items-start justify-between gap-2 text-left font-bold leading-snug max-md:min-h-[44px]"
              >
                <span className="flex min-w-0 items-start gap-2">
                  <UiIcon name={open ? 'down' : 'right'} className="mt-1" />
                  <span className="break-words">
                    {index + 1}. {task.title}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1 text-[14px] font-normal">
                  {done ? (
                    <>
                      <UiIcon name="star" /> done
                    </>
                  ) : (
                    `${met} of ${task.criteria.length}`
                  )}
                </span>
              </button>
              {open && (
                <div className="space-y-2 pt-1">
                  <p className="break-words text-[14px] leading-snug">{task.description}</p>
                  <ul className="space-y-1">
                    {task.criteria.map((criterion, i) => {
                      const r = taskResult?.results[i];
                      const pass = now?.results[i]?.pass === true;
                      return (
                        <li key={`${criterion.type}-${i}`} className="flex min-w-0 items-start gap-2 text-[14px] leading-snug">
                          <ResultMark met={pass} failed={r !== undefined && !r.pass} />
                          <span className="min-w-0 break-words">
                            {criterion.label}
                            {r !== undefined && !r.pass && !pass && <span className="block text-bad">{r.detail}</span>}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  {task.hints.slice(0, shown).map((hint) => (
                    <p key={hint} className="card break-words text-[14px]">
                      Hint: {hint}
                    </p>
                  ))}
                  {shown < task.hints.length && (
                    <button
                      type="button"
                      onClick={() => setHints((currentHints) => ({ ...currentHints, [task.id]: shown + 1 }))}
                      className="min-h-[32px] text-[14px] font-bold text-link underline max-md:min-h-[44px]"
                    >
                      {shown === 0 ? 'Show a hint' : 'Show another hint'}
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>

      <button type="button" onClick={check} className="btn btn-go w-[calc(100%-8px)]">
        Check
      </button>
      {result !== null && (
        <p role="status" className={cn('font-bold', result.pass ? 'text-ok' : 'text-warn')}>
          {result.pass
            ? 'Lab complete. Every check passes.'
            : `${result.tasks.filter((t) => t.pass).length} of ${result.tasks.length} tasks done.`}
        </p>
      )}
    </div>
  );
}
