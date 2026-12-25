import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import type { FeaturePanelProps } from '../featureRegistry';
import { useNetworkStore } from '../../store/useNetworkStore';
import { isLabInProgress } from '../../store/topologyAutosave';
import { getActiveLab, setActiveLab } from './domain/activeLab';
import { describeLoadError, LAB_LISTINGS, loadGuidedLab, type LabFetcher } from './domain/catalog';
import { evaluateLab } from './domain/criteria';
import { COMMAND_STYLE_LABEL, commandStylesOf, type CommandStyle } from './domain/commandStyle';
import { ALL_LABS } from '../../data/labs/index';
import { PixelIcon } from '../../components/UI/PixelIcon';
import { cn } from '../../utils/cn';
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
        met ? 'border-2 border-ink bg-green text-ink' : failed ? 'border-2 border-ink bg-bad text-page' : 'border-4 border-mauve',
      )}
      role="img"
      aria-label={met ? 'met' : failed ? 'not met' : 'not met yet'}
    >
      {met && <PixelIcon name="check" />}
      {!met && failed && <PixelIcon name="close" size={7} />}
    </span>
  );
}

/** The place of a lab on the map: a small house. */
function House() {
  return (
    <svg width="48" height="48" viewBox="0 0 48 48" shapeRendering="crispEdges" aria-hidden="true" className="relative shrink-0">
      <path fill="var(--ink)" d="M4 20h40v28h-40zM0 12h48v12h-48zM8 4h32v8h-32z" />
      <path fill="var(--cream)" d="M8 24h32v20h-32z" />
      <path fill="var(--red)" d="M4 16h40v4h-40zM12 8h24v8h-24z" />
      <path fill="var(--plum)" d="M20 32h8v12h-8z" />
    </svg>
  );
}

const GROUND = {
  green: 'bg-green',
  straw: 'bg-straw',
  sky: 'bg-sky',
  orange: 'bg-orange',
  brick: 'bg-brick',
} as const;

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
    const shownLabs = LAB_LISTINGS.filter((item) => styleFilter === 'all' || (styles[item.id] ?? []).includes(styleFilter));
    return (
      <div data-lab-map className="min-w-0 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0 max-w-[62ch]">
            <p className="title text-[28px]">{LAB_LISTINGS.length} guided labs, one map</p>
            <p className="text-[15px] leading-snug text-dim">
              Short hands-on labs. Each one loads a topology onto the canvas; you configure it in the consoles and press
              Check. Progress is kept only in this browser. One star is beginner, two intermediate, three advanced.
            </p>
          </div>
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
        {labRunning && <p className="note">A lab is in progress. Finish or reset it to start a guided lab.</p>}
        {notice !== null && (
          <p role="status" className="card font-bold text-bad">
            {notice}
          </p>
        )}

        {LAB_TOPICS.map((topic) => {
          const inTopic = shownLabs.filter((item) => topicOfLab(item.id) === topic.id);
          if (inTopic.length === 0) return null;
          return (
            <section key={topic.id} aria-label={topic.title} className={cn('border-4 border-ink p-3', GROUND[topic.ground])}>
              <h3 className="mb-3 inline-block bg-ink px-3 py-1 font-bold text-cream">{topic.title}</h3>
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
                {inTopic.map((item) => {
                  const entry = Object.prototype.hasOwnProperty.call(progress, item.id) ? progress[item.id] : undefined;
                  const awaiting = confirmId === item.id;
                  const labStyles = styles[item.id] ?? [];
                  return (
                    <li key={item.id} className="flex min-w-0 flex-col items-center">
                      {/* The dashed path runs behind the houses. */}
                      <div className="flex w-full items-center">
                        <span className="h-1 flex-1 border-t-4 border-dashed border-ink" />
                        <House />
                        <span className="h-1 flex-1 border-t-4 border-dashed border-ink" />
                      </div>
                      <div className="flex w-full flex-1 flex-col gap-1 border-4 border-ink bg-cream p-3 text-ink [--line:var(--ink)]">
                        <p className="break-words text-[16px] font-bold leading-tight">{item.title}</p>
                        <p className="flex flex-wrap items-center gap-x-2 text-[14px]">
                          <span className="flex gap-0.5 text-red" role="img" aria-label={LEVEL_LABEL[item.level]}>
                            {Array.from({ length: LEVEL_STARS[item.level] }, (_, i) => (
                              <PixelIcon key={i} name="star" />
                            ))}
                          </span>
                          <span>
                            {item.minutes} min{labStyles.map((style) => `, ${COMMAND_STYLE_LABEL[style]}`).join('')}
                          </span>
                        </p>
                        {entry?.completed === true && (
                          <p className="flex items-center gap-1 text-[14px] font-bold">
                            <PixelIcon name="check" /> Completed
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
                          className="btn btn-go"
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

        {ALL_LABS.length > 0 && (
          <section aria-labelledby="scenario-labs-heading" className="space-y-3 border-t-4 border-line pt-3">
            <h3 id="scenario-labs-heading" className="title text-2xl">
              Scenario labs
            </h3>
            <p className="text-[15px] leading-snug text-dim">
              Older labs that you finish by typing commands in the consoles. Each one loads its topology and shows its steps.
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

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="title min-w-0 break-words text-[22px]">{lab.title}</h3>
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
            <li key={task.id} className="min-w-0 border-t-4 border-dotted border-mauve py-2">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpened((value) => ({ ...value, [`${lab.id}:${task.id}`]: !open }))}
                className="flex min-h-[32px] w-full items-start justify-between gap-2 text-left font-bold leading-snug max-md:min-h-[44px]"
              >
                <span className="flex min-w-0 items-start gap-2">
                  <PixelIcon name={open ? 'down' : 'right'} className="mt-1" />
                  <span className="break-words">
                    {index + 1}. {task.title}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1 text-[14px] font-normal">
                  {done ? (
                    <>
                      <PixelIcon name="star" /> done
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
