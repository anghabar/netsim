import { lab4 } from './lab4_static_routing.js';
import { lab6 } from './lab6_ospf.js';
import { lab11 } from './lab11_ospf_advanced.js';
import { lab18 } from './lab18_lacp_tuning.js';
import { lab21 } from './lab21_ospf_processes.js';
import { lab22 } from './lab22_ospf_redistribution.js';
import { lab29 } from './lab29_rip.js';

/**
 * The scenario labs that can be finished by typing their own listed commands
 * (checked by src/tests/features/labs/oldLabSweep.test.ts). Other scenario labs
 * were removed: they could not be completed.
 */
export const ALL_LABS = [
    lab4,
    lab6,
    lab11,
    lab18,
    lab21,
    lab22,
    lab29,
];
