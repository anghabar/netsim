import { Command, CommandContext, CommandResult } from '../base/Command.js';
import { validateCliView } from '../../validators/index.js';
import { bgpPeerState } from '../../../../../utils/bgpSession';

export class DisplayBgpCommand extends Command {
    readonly name = 'display-bgp';
    readonly description = 'Display BGP information';
    readonly requiredView = ['user-view', 'system-view', 'bgp-view'];

    canHandle(context: CommandContext): boolean {
        const cmd = context.args[0]?.toLowerCase();
        return cmd === 'display' && context.args[1]?.toLowerCase() === 'bgp';
    }

    validate(context: CommandContext): { valid: boolean; error?: string } {
        return validateCliView(context.device, this.requiredView!);
    }

    execute(context: CommandContext): CommandResult {
        const { device, devices, cables, args } = context;
        const subCommand = args[2]?.toLowerCase();

        if (!device.bgpConfig) {
            return this.createOutput(['BGP not configured'], device);
        }

        if (subCommand === 'peer') {
            const peers = device.bgpConfig.neighbors.map((neighbor) => ({
                neighbor,
                state: bgpPeerState(device, neighbor, devices, cables),
            }));
            const output = [
                'BGP local router ID : ' + (device.bgpConfig.routerId || '0.0.0.0'),
                'Local AS number : ' + device.bgpConfig.asNumber,
                '',
                ' Total number of peers : ' + peers.length,
                ' Peers established : ' + peers.filter((peer) => peer.state === 'Established').length,
                '',
                ' Peer            AS     State',
                peers.map(({ neighbor, state }) => {
                    const ip = neighbor.ip.padEnd(15);
                    const as = neighbor.remoteAs.toString().padEnd(5);
                    return ` ${ip} ${as}  ${state}`;
                }).join('\n')
            ];
            return this.createOutput(output, device);
        }

        if (subCommand === 'routing-table') {
            const bgpRoutes = (device.routingTable || []).filter(r => r.proto === 'BGP');
            const output = [
                ' BGP Local router ID is ' + (device.bgpConfig.routerId || '0.0.0.0'),
                ' Status codes: * - valid, > - best, d - damped,',
                '               h - history,  i - internal, s - suppressed, S - Stale',
                '               Origin : i - IGP, e - EGP, ? - incomplete',
                '',
                '      Network            NextHop        MED        LocPrf Path/Ogn',
                '',
                bgpRoutes.map(r => {
                    const dest = `${r.destination}/${r.mask}`.padEnd(18);
                    const nextHop = r.nextHop.padEnd(15);
                    const med = (r.bgpAttributes?.med || 0).toString().padStart(10);
                    const locPrf = (r.bgpAttributes?.localPref || 100).toString().padStart(10);
                    const path = (r.bgpAttributes?.asPath || []).join(' ') + ' i';
                    return ` *>   ${dest} ${nextHop} ${med} ${locPrf} ${path}`;
                }).join('\n')
            ];
            return this.createOutput(output, device);
        }

        return this.createOutput(['Usage: display bgp <peer | routing-table>'], device);
    }
}
