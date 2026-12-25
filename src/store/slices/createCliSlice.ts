// CLI Slice - Network Simulator Command Line Interface
import { dhcpConfigLines } from './cli/commands/pool/dhcpConfig';
import { StateCreator } from 'zustand';
import type {
  NetworkDevice,
  NetworkPort,
  PacketTrace
} from '../../types/NetworkTypes.js';
import {
  recomputeOspf,
  cleanDhcpLeases
} from './createTopologySlice.js';
import {
  CliVendorProfileId
} from '../../utils/cliProfiles.js';
import { getCliStrategy } from '../../plugins/cliParser.js';


// Import refactored CLI modules
import {
  initializeCommandRegistry,
  formatRunningConfig,
  executeCliCommand
} from './cli/index.js';

// Initialize registry once
initializeCommandRegistry();

// Interface for CliSlice
export interface CliSlice {
  commandUsage: Record<string, number>;
  activeVendorProfileId: CliVendorProfileId | null;
  currentCliStrategyId: string;
  activeCliStrategyDescription: string;
  executeCommand: (command: string) => void;
  setActiveVendorProfile: (profileId: CliVendorProfileId | null) => void;
  updateCliStrategy: (profileId: CliVendorProfileId | null) => void;
  exportRunningConfig: () => string;
  clearConsoleLogs: (id: string) => void;
  sessionHistory: Record<string, string[]>;
  addToHistory: (id: string, command: string) => void;
}

const defaultCliStrategy = getCliStrategy(null);

export const createCliSlice: StateCreator<any, [], [], CliSlice> = (set, get) => {
  let packetTraceTimer: ReturnType<typeof setTimeout> | null = null;
  const highlightTraffic = (path: string[], trace: PacketTrace | null) => {
    set({ activeTrafficParams: path, packetTrace: trace });
    if (path.length) {
      setTimeout(() => set({ activeTrafficParams: [] }), 900);
    }
    if (packetTraceTimer) {
      clearTimeout(packetTraceTimer);
    }
    if (trace) {
      packetTraceTimer = setTimeout(() => set({ packetTrace: null }), 4000);
    }
  };

  const buildDeviceRunningConfigSection = (dev: NetworkDevice): string[] => {
    const header = [`# Device ${dev.hostname} (${dev.model})`, `vendor ${dev.vendor}`];
    return [...header, ...formatRunningConfig(dev), ...dhcpConfigLines(dev)];
  };

  const buildRunningConfigText = (devices: NetworkDevice[]): string => {
    const sections: string[] = [];
    devices.forEach((dev, index) => {
      sections.push(...buildDeviceRunningConfigSection(dev));
      if (index < devices.length - 1) sections.push('');
    });
    const text = sections.join('\n').trim();
    return text ? `${text}\n` : '';
  };

  const syncCliStrategy = (profileId: CliVendorProfileId | null) => {
    const strategy = getCliStrategy(profileId);
    const description = strategy.describe(profileId);
    set({ currentCliStrategyId: strategy.id, activeCliStrategyDescription: description });
    return strategy;
  };

  return {
    commandUsage: {},
    sessionHistory: {},
    activeVendorProfileId: null,
    currentCliStrategyId: defaultCliStrategy.id,
    activeCliStrategyDescription: defaultCliStrategy.describe(null),

    addToHistory: (id, cmd) => {
      set((state: any) => {
        const prev = state.sessionHistory[id] || [];
        return {
          sessionHistory: {
            ...state.sessionHistory,
            [id]: [...prev, cmd].slice(-50) // Keep last 50
          }
        };
      });
    },

    setActiveVendorProfile: (profileId: CliVendorProfileId | null) => {
      set({ activeVendorProfileId: profileId });
      syncCliStrategy(profileId);
    },
    updateCliStrategy: syncCliStrategy,
    exportRunningConfig: () => {
      const { devices } = get();
      return buildRunningConfigText(devices);
    },
    executeCommand: (cmdInput: string) => {
      const { activeConsoleId, devices, cables } = get();

      if (!activeConsoleId) return;

      const currentDevice = (devices as NetworkDevice[]).find((d: NetworkDevice) => d.id === activeConsoleId);
      if (currentDevice) {
        // Helper for cloning
        const cloneDeviceHelper = (id: string) => {
          const dev = (get().devices as NetworkDevice[]).find((d: NetworkDevice) => d.id === id);
          return dev ? JSON.parse(JSON.stringify(dev)) : undefined;
        };

        // Simple highlight adapter
        const highlightTrafficHelper = (path: string[], trace: any) => {
          highlightTraffic(path, trace);
        };

        // ALL commands are now handled via Command Pattern
        const history = get().sessionHistory[activeConsoleId] || [];

        // The TypeScript command set is the simulator. The WebAssembly engine is not
        // consulted: it answers from its own copy of the topology, so the settings it
        // accepted never reached the devices on the canvas.
        executeCliCommand(
          cmdInput.trim(),
          currentDevice,
          devices,
          cables,
          cloneDeviceHelper,
          highlightTrafficHelper,
          history
        ).then(result => {
          // Add to history
          get().addToHistory(activeConsoleId, cmdInput.trim());

          set((state: any) => {
            const devIndex = state.devices.findIndex((d: NetworkDevice) => d.id === activeConsoleId);
            if (devIndex === -1) return state;

            let newDev: NetworkDevice;

            if (result.device) {
              newDev = { ...result.device };
              // Ensure we don't duplicate logs if the command already appended them.
              // Compare lengths: the same line can be on screen from an earlier command.
              if (newDev.consoleLogs.length <= state.devices[devIndex].consoleLogs.length) {
                newDev.consoleLogs = [...newDev.consoleLogs, ...result.output];
              }
            } else {
              newDev = { ...state.devices[devIndex] };
              newDev.consoleLogs = [...newDev.consoleLogs, ...result.output];
            }

            let newDevices = [...state.devices];
            newDevices[newDev.id === activeConsoleId ? devIndex : newDevices.findIndex(d => d.id === newDev.id)] = newDev;

            // Devices the command changed besides the console's own (a NAT table
            // filled by a ping, a DHCP server that gave out a lease).
            if (result.deviceUpdates) {
              newDevices = newDevices.map((d) => {
                const update = result.deviceUpdates?.get(d.id);
                return update && d.id !== newDev.id ? { ...update, consoleLogs: d.consoleLogs } : d;
              });
            }

            // Commands change ports in place, and a card draws a port again only when
            // it is a new object: without this a shut down port stayed lit.
            newDevices = newDevices.map((d) =>
              d.id === newDev.id || result.deviceUpdates?.has(d.id)
                ? { ...d, ports: d.ports.map((port: NetworkPort) => ({ ...port })) }
                : d,
            );

            // Apply global network logic
            newDevices = cleanDhcpLeases(newDevices);
            const recomputed = recomputeOspf(newDevices, state.cables);

            return {
              ...state,
              devices: recomputed.devices
            };
          });
        });
      }
    },
    clearConsoleLogs: (id: string) => {
      set((state: any) => ({
        devices: state.devices.map((d: any) =>
          d.id === id ? { ...d, consoleLogs: [] } : d
        )
      }));
    }
  };
};
