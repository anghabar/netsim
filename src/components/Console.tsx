import { currentInterfaceName, isIosStyle, viewName } from '../utils/viewText';
import { FEW_COMMANDS_LABEL, hasFewCommands } from '../utils/fewCommands';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNetworkStore } from '../store/useNetworkStore';
import { getVendorBaseSuggestions, getVendorProfile } from '../utils/cliProfiles';
import { UiIcon } from './UI/Icon';
import { consoleWidth } from '../utils/consoleWidth';
import { cn } from '../utils/cn';
import { enterTakesSuggestion, recallHistory } from '../utils/consoleKeys';
import { pickedIndex, type PickedLine } from '../utils/consoleLine';
import { useMediaQuery } from '../hooks/useResponsive';

// Syntax highlighting for CLI output
function highlightSyntax(text: string): React.ReactNode {
  // Keywords
  const keywords = /\b(interface|vlan|ip|address|mask|enable|disable|shutdown|no|display|system-view|quit|return|ospf|area|network|router-id|stp|port|trunk|access|hybrid|pvid|allowed|pass|vrrp|priority|preempt|eth-trunk|mode|lacp|commit|abort|candidate-configuration|running-config|current-configuration)\b/gi;

  // IP addresses
  const ipPattern = /\b(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}(?:\/\d{1,2})?)\b/g;

  // Interface names
  const interfaces = /\b(GigabitEthernet|GE|XGigabitEthernet|XGE|Vlanif|Eth-Trunk|LoopBack|Ethernet|FastEthernet|Serial)\d*\/?\d*\/?\d*/gi;

  // Status words
  const statusUp = /\b(up|enabled|active|forwarding|master|ESTABLISHED|FULL)\b/gi;
  const statusDown = /\b(down|disabled|inactive|discarding|backup|blocked|INIT|EXSTART|DOWN)\b/gi;

  // Split by lines for processing
  const lines = text.split('\n');

  return lines.map((line, lineIndex) => {
    // Simple token-based highlighting
    const tokens = line.split(/(\s+)/);

    return (
      <div key={lineIndex} className="leading-snug break-words whitespace-pre-wrap py-0.5">
        {tokens.map((token, tokenIndex) => {
          if (!token) return null;
          if (/^\s+$/.test(token)) return <span key={tokenIndex}>{token}</span>;
          // A word or a number goes to the next line whole, at its hyphens and dots too.
          const whole = (className: string) => (
            <span key={tokenIndex} className={cn('inline-block max-w-full', className)}>{token}</span>
          );

          if (keywords.test(token)) {
            return whole('text-straw font-medium');
          }
          if (ipPattern.test(token)) {
            return whole('text-sky');
          }
          if (interfaces.test(token)) {
            return whole('text-[var(--sky-light)]');
          }
          if (statusUp.test(token)) {
            return whole('text-[var(--green-light)] font-medium underline underline-offset-4');
          }
          if (statusDown.test(token)) {
            return whole('text-[var(--red-light)] font-medium');
          }
          if (token.startsWith('#') || token.startsWith('!')) {
            return whole('text-sky italic');
          }
          if (token.toLowerCase().includes('error')) {
            return whole('text-cream font-medium bg-[var(--red-dark)] px-1');
          }
          if (token.toLowerCase().includes('warning')) {
            return whole('text-orange');
          }
          return whole('text-screen-fg');
        })}
      </div>
    );
  });
}

interface AutocompleteItem {
  command: string;
  description?: string;
  category?: string;
}

const commandDescriptions: Record<string, string> = {
  'display ip interface brief': 'IP interface summary',
  'display vlan': 'VLAN list',
  'display stp brief': 'STP status',
  'display ospf peer': 'OSPF neighbors',
  'display current-configuration': 'Current configuration',
  'display ip routing-table': 'Routing table',
  'system-view': 'Enter configuration',
  'quit': 'Go back',
  'commit': 'Confirm changes (Candidate)',
  'abort': 'Discard changes (Candidate)',
  'display candidate-configuration': 'View pending changes',
  'interface': 'Configure interface'
};

/** The saved command history of one console; a missing or unreadable entry is an empty history. */
function readConsoleHistory(key: string | null): string[] {
  if (!key) return [];
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export default function Console() {
  const {
    activeConsoleId, openConsoleIds, devices,
    executeCommand, openConsole, closeConsole,
    setActiveVendorProfile, clearConsoleLogs
  } = useNetworkStore();

  const [input, setInput] = useState('');
  const [matchIndex, setMatchIndex] = useState(0);
  const [matchInput, setMatchInput] = useState('');
  const [picked, setPicked] = useState(false);
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);
  // The dropdown is shown for the typed text unless the learner closed it for that text.
  const [dismissed, setDismissed] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [historyLoadedFor, setHistoryLoadedFor] = useState<string | null | undefined>(undefined);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [panelWidth, setPanelWidth] = useState(() => consoleWidth(window.innerWidth));
  const [isResizing, setIsResizing] = useState(false);
  const [isFullHeight, setIsFullHeight] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const tabStripRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // Without a pointer that hovers, a line is picked first and one button copies it.
  const noHover = useMediaQuery('(hover: none)');
  const [pickedLine, setPickedLine] = useState<PickedLine | null>(null);
  const copyRef = useRef<HTMLButtonElement>(null);
  // Picked with the keyboard: the focus moves on to the button.
  const focusCopy = useRef(false);

  useEffect(() => {
    if (!focusCopy.current) return;
    focusCopy.current = false;
    copyRef.current?.focus();
  }, [pickedLine]);

  const activeDevice = devices.find(d => d.id === activeConsoleId);

  const historyKey = useMemo(() => activeConsoleId ? `netsim - cli - history - ${activeConsoleId} ` : null, [activeConsoleId]);

  // Auto-scroll
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [activeDevice?.consoleLogs]);

  // Each console has its own history, loaded when the console changes.
  if (historyKey !== historyLoadedFor) {
    setHistoryLoadedFor(historyKey);
    setHistory(readConsoleHistory(historyKey));
    setHistoryIndex(null);
  }

  // On a narrow screen the tab of the open console may be off the strip.
  useEffect(() => {
    const strip = tabStripRef.current;
    const tab = strip?.querySelector<HTMLElement>('[data-active]');
    if (!strip || !tab) return;
    const left = tab.offsetLeft - strip.offsetLeft;
    if (left < strip.scrollLeft) strip.scrollLeft = left;
    else if (left + tab.offsetWidth > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = left + tab.offsetWidth - strip.clientWidth;
  }, [activeConsoleId, openConsoleIds]);

  // Sync profile
  useEffect(() => {
    if (activeDevice) {
      const profile = getVendorProfile(activeDevice.vendor, activeDevice.model);
      setActiveVendorProfile(profile.id);
    }
  }, [activeDevice, setActiveVendorProfile]);

  const vendorProfile = useMemo(() =>
    activeDevice ? getVendorProfile(activeDevice.vendor, activeDevice.model) : null,
    [activeDevice]
  );

  const activeView = activeDevice?.cliState.view;
  const interfaceName = activeDevice ? currentInterfaceName(activeDevice) : undefined;
  const baseSuggestions = useMemo(() => {
    if (!vendorProfile || !activeView) return [];
    return getVendorBaseSuggestions(vendorProfile, activeView);
  }, [vendorProfile, activeView]);

  // Autocomplete: derived from the typed text.
  const matches = useMemo<AutocompleteItem[]>(() => {
    if (!input.trim()) return [];
    const prefix = input.toLowerCase();
    return baseSuggestions
      .filter(cmd => cmd.toLowerCase().startsWith(prefix))
      .slice(0, 8)
      .map(cmd => ({
        command: cmd,
        description: commandDescriptions[cmd]
      }));
  }, [input, baseSuggestions]);

  // A new text starts with the first suggestion and an open dropdown.
  if (input !== matchInput) {
    setMatchInput(input);
    setMatchIndex(0);
    setDismissed(false);
  }

  const showDropdown = matches.length > 0 && input.length > 2 && !dismissed;
  const ghostSuggestion = useMemo<string | null>(() => {
    const first = matches[0]?.command;
    if (first === undefined || !first.toLowerCase().startsWith(input.toLowerCase())) return null;
    const rest = first.slice(input.length);
    return rest.length > 0 ? rest : null;
  }, [matches, input]);


  useEffect(() => {
    if (!isResizing) return;
    const handleMouseMove = (e: MouseEvent) => {
      const newWidth = window.innerWidth - e.clientX;
      setPanelWidth(Math.max(400, Math.min(1000, newWidth)));
    };
    const handleMouseUp = () => setIsResizing(false);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing]);

  if (!activeConsoleId && openConsoleIds.length === 0) return null;

  const persistHistory = (next: string[]) => {
    setHistory(next);
    if (historyKey) localStorage.setItem(historyKey, JSON.stringify(next.slice(-50)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    executeCommand(input);
    persistHistory([...(history || []), input]);
    setHistoryIndex(null);
    setPicked(false);
    setInput('');
    setDismissed(true);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Escape hides the suggestions first; the next one closes the console.
    if (e.key === 'Escape' && showDropdown) {
      e.preventDefault();
      setDismissed(true);
      setPicked(false);
    } else if (e.key === 'Tab' || e.key === 'ArrowRight') {
      if (ghostSuggestion) {
        e.preventDefault();
        setInput(input + ghostSuggestion);
      } else if (matches.length > 0) {
        e.preventDefault();
        setInput(matches[matchIndex].command);
        setDismissed(true);
      }
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const step = e.key === 'ArrowUp' ? -1 : 1;
      // An empty line, or a recalled one, walks the history; a typed one walks the suggestions.
      if (showDropdown && historyIndex === null) {
        setPicked(true);
        setMatchIndex(prev => (prev + step + matches.length) % matches.length);
      } else {
        const recalled = recallHistory(history, historyIndex, step);
        setHistoryIndex(recalled.index);
        setInput(recalled.line);
      }
    } else if (e.key === 'Enter' && enterTakesSuggestion(showDropdown, picked)) {
      e.preventDefault();
      setInput(matches[matchIndex].command);
      setDismissed(true);
      setPicked(false);
    } else if (e.key === 'l' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      clearLogs();
    } else if (e.key === 'c' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      setInput('');
    }
  };

  const selected = noHover ? pickedIndex(pickedLine, activeConsoleId, activeDevice?.consoleLogs ?? []) : null;

  const copyLine = (index: number, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const toggleLine = (index: number, text: string) => {
    if (!activeConsoleId) return;
    setPickedLine(selected === index ? null : { device: activeConsoleId, index, text });
  };

  const clearLogs = () => {
    setPickedLine(null);
    if (activeConsoleId) {
      clearConsoleLogs(activeConsoleId);
    }
  };

  const downloadConfig = () => {
    if (!activeDevice) return;
    const blob = new Blob([activeDevice.consoleLogs.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeDevice.hostname} _session.log`;
    a.click();
  };

  const handleResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
  };

  const prompt = activeDevice
    ? isIosStyle(activeDevice) ? '#' : activeDevice.cliState.view === 'user-view' ? '>' : ']'
    : '';

  return (
    <div
      className="relative flex h-full min-w-0 max-w-full flex-col gap-0 bg-screen font-mono text-screen-fg text-[13px]"
      style={{ width: isFullHeight ? '100vw' : panelWidth, maxWidth: '100%' }}
    >
      {/* Resize handle */}
      <div
        className={cn('absolute bottom-0 left-0 top-0 z-50 w-2 cursor-ew-resize hover:bg-blue', isResizing && 'bg-blue')}
        onMouseDown={handleResizeStart}
        title="Drag to change the width"
      />

      {/* One tab for each open console */}
      <div ref={tabStripRef} className="no-scrollbar flex shrink-0 items-end gap-1 overflow-x-auto border-b border-screen-raised pl-2 font-sans">
        {openConsoleIds.map(id => {
          const dev = devices.find(d => d.id === id);
          if (!dev) return null;
          const isActive = id === activeConsoleId;

          return (
            <div
              key={id}
              data-active={isActive || undefined}
              onClick={() => openConsole(id)}
              className={cn(
                'flex min-h-[40px] max-w-[200px] shrink-0 cursor-pointer items-center gap-1 pl-3 pr-1 max-md:min-h-[44px]',
                isActive ? 'text-screen-fg shadow-[inset_0_-2px_0_var(--blue-light)]' : 'text-screen-fg hover:bg-screen-raised',
              )}
            >
              <button type="button" className="min-w-0 self-stretch truncate font-bold" aria-current={isActive || undefined}>
                {dev.hostname}
              </button>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); closeConsole(id); }}
                aria-label={`Close console of ${dev.hostname}`}
                className="btn-icon !min-h-[32px] !min-w-[32px] max-md:!min-h-[44px] max-md:!min-w-[44px]"
              >
                <UiIcon name="close" size={14} />
              </button>
            </div>
          );
        })}
      </div>

      <div className="flex min-h-0 flex-1 flex-col bg-screen text-screen-fg">
        {/* Where the console is, and what can be done with it */}
        {activeDevice && (
          <div className={cn('flex shrink-0 items-center justify-between gap-x-2 gap-y-1 border-b border-screen-raised px-3 py-1 font-sans text-[13px]', noHover ? 'flex-nowrap' : 'flex-wrap')}>
            <div className="flex min-w-0 flex-wrap items-center gap-x-2">
              <span className="font-bold">{activeDevice.hostname}</span>
              <span className="text-sky" aria-hidden="true">/</span>
              <span className="text-straw">{viewName(activeDevice, activeDevice.cliState.view)}</span>
              {interfaceName && (
                <>
                  <span className="text-sky" aria-hidden="true">/</span>
                  <span className="text-sky">{interfaceName}</span>
                </>
              )}
              <span className="ml-1 border border-screen-raised px-1.5 text-[12px]">
                {activeDevice.vendor === 'PC' ? 'PC terminal' : (vendorProfile?.label ?? 'Console')}
              </span>
            </div>
            <div className="ml-auto flex items-center">
              {noHover && (
                // Hidden rather than removed: the header keeps its height when a line is picked.
                <button
                  ref={copyRef}
                  type="button"
                  onClick={() => { if (selected !== null) copyLine(selected, activeDevice.consoleLogs[selected]); }}
                  className={cn('btn-icon !min-h-[44px] !min-w-[44px] !transition-none border border-straw text-straw', selected === null && 'invisible')}
                  title="Copy the selected line"
                  aria-label="Copy the selected line"
                >
                  <UiIcon name={selected !== null && copiedIndex === selected ? 'check' : 'copy'} />
                </button>
              )}
              <button type="button" onClick={clearLogs} className="btn-icon" title="Clear session" aria-label="Clear session">
                <UiIcon name="trash" />
              </button>
              <button type="button" onClick={() => setIsFullHeight(!isFullHeight)} className="btn-icon max-md:hidden" title="Full screen" aria-label="Full screen" aria-pressed={isFullHeight}>
                <UiIcon name={isFullHeight ? 'square' : 'grow'} />
              </button>
              <button type="button" onClick={downloadConfig} className="btn-icon" title="Export logs" aria-label="Export logs">
                <UiIcon name="download" />
              </button>
            </div>
          </div>
        )}

        {/* Output */}
        <div ref={scrollRef} className="custom-scrollbar relative min-h-0 flex-1 overflow-y-auto px-3 py-2">
          {!activeDevice ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-center font-sans">
              <UiIcon name="terminal" size={42} />
              <p className="title text-lg">No console open</p>
              <p className="text-[14px]">Press the terminal button of a device to open its console</p>
            </div>
          ) : (
            <div>
              <div className="mb-3 border border-screen-raised p-2 text-[12px] leading-relaxed">
                <p className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-straw">NETSIM CONSOLE</span>
                  <span>{activeDevice.vendor.toUpperCase()} PLATFORM</span>
                </p>
                {hasFewCommands(activeDevice) && (
                  <p className="text-orange">{FEW_COMMANDS_LABEL}: this console accepts only a few commands. Use a Huawei or Cisco device to practise.</p>
                )}
                <p>CONNECTED: <span>{new Date().toLocaleString()}</span></p>
                <p className="text-sky">Type &quot;?&quot; for help.</p>
              </div>

              {activeDevice.consoleLogs.map((log, i) => (
                <div key={i} className="group relative">
                  {!noHover && (
                    <button
                      type="button"
                      aria-label="Copy this output"
                      onClick={() => copyLine(i, log)}
                      className="absolute right-0 top-0 flex items-center justify-center bg-screen-raised p-1.5 text-screen-fg opacity-0 pointer-events-none max-md:h-11 max-md:w-11 focus-visible:pointer-events-auto focus-visible:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100"
                    >
                      <UiIcon name={copiedIndex === i ? 'check' : 'copy'} />
                    </button>
                  )}
                  <div
                    {...(noHover && {
                      role: 'button',
                      tabIndex: 0,
                      'aria-pressed': selected === i,
                      onClick: () => toggleLine(i, log),
                      onKeyDown: (e: React.KeyboardEvent) => {
                        if (e.key !== 'Enter' && e.key !== ' ') return;
                        e.preventDefault();
                        focusCopy.current = selected !== i;
                        toggleLine(i, log);
                      },
                    })}
                    className={cn(
                      'border-l py-0.5 pl-2',
                      log.toLowerCase().includes('error') ? 'border-red' : 'border-transparent',
                      selected === i && 'bg-screen-raised outline outline-1 outline-straw',
                    )}
                  >
                    {highlightSyntax(log)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Command line */}
        {activeDevice && (
          <form onSubmit={handleSubmit} className="relative flex shrink-0 items-center gap-2 p-2">
            <span className="min-w-[1ch] text-[16px] font-medium text-straw">{prompt}</span>
            <div className="relative flex min-w-0 flex-1 items-center bg-screen-raised">
              <input
                ref={inputRef}
                autoFocus
                aria-label="Command"
                className="min-h-[44px] w-full min-w-0 border-none bg-transparent px-2 text-[14px] text-screen-fg placeholder:text-screen-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-straw"
                placeholder="Type a command, or ? for help"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  setHistoryIndex(null);
                  setPicked(false);
                }}
                onKeyDown={handleKeyDown}
                autoComplete="off"
              />
              {ghostSuggestion && (
                <div aria-hidden="true" className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 whitespace-pre px-2 text-[14px] text-sky">
                  <span className="invisible">{input}</span>
                  <span>{ghostSuggestion}</span>
                  <span className="ml-3 border border-line-strong px-1 text-[11px]">TAB</span>
                </div>
              )}
            </div>

            {showDropdown && (
              <div className="absolute bottom-full left-2 right-2 z-50 border border-screen-raised bg-screen">
                <div className="flex flex-wrap justify-between gap-x-3 bg-screen-raised px-3 py-1 text-[11px]">
                  <span className="font-medium text-straw">Command Matches</span>
                  <span>Arrows to select, then Enter • Tab completes</span>
                </div>
                <div className="custom-scrollbar max-h-[240px] overflow-y-auto">
                  {matches.map((m, idx) => (
                    <div
                      key={idx}
                      className={cn(
                        'flex min-h-[40px] cursor-pointer flex-wrap items-center justify-between gap-2 px-3 py-1',
                        idx === matchIndex ? 'bg-select text-fg' : 'text-screen-fg hover:bg-screen-raised',
                      )}
                      onClick={() => {
                        setInput(m.command);
                        setDismissed(true);
                        inputRef.current?.focus();
                      }}
                    >
                      <span className="flex items-center gap-2">
                        {idx === matchIndex && <UiIcon name="right" />}
                        <span className="font-medium">{m.command}</span>
                      </span>
                      <span className="font-sans text-[12px]">{m.description || 'Native'}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </form>
        )}

        {/* Status line */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 border-t border-screen-raised px-3 py-1 text-[11px]">
          <span>Session in this browser</span>
          <span>Buffer: {activeDevice?.consoleLogs.length || 0} / 1000</span>
          <span className="hidden md:inline">Ctrl+L Clear</span>
        </div>
      </div>
    </div>
  );
}
