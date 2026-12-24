# Share links

A link can carry a whole network, or point to a guided lab. There is no server
and no account: everything after `#` stays in the browser and is not sent to
the site that serves the app.

## Copy a link

Open **Tools > Workspace** and press **Copy link** (next to "Export current",
or on a saved snapshot).

The person who opens it is told how many devices and links it has, and can
cancel. Nothing on their canvas is replaced before they accept.

## Open in NetSim

For a README or a course page, link to a guided lab by its id (the file names
in [`public/labs/`](../public/labs)):

```markdown
[Open in NetSim](https://app.netsim.dev/#lab=vlans-and-trunks)
```

```html
<a href="https://app.netsim.dev/#lab=vlans-and-trunks">Open in NetSim</a>
```

To share a network of your own, use the copied link as the address:

```markdown
[Open in NetSim](https://app.netsim.dev/#t=1.PASTE-THE-REST-OF-YOUR-LINK)
```

## What a link holds

- Devices, their positions and configuration, and the cables.
- Not passwords or similar secrets, container settings, console output, DHCP
  leases, LLDP neighbours, LACP negotiation data, NAT sessions or QoS history.
- Names and descriptions are included. A link is compressed, not encrypted:
  anyone who has it can read it.

## Size

A link is at most 32,000 characters. Chrome accepts addresses up to 2 MB but
shows about 32 kB of them in the address bar
([Chromium URL display guidelines](https://chromium.googlesource.com/chromium/src/+/main/docs/security/url_display_guidelines/url_display_guidelines.md)),
and Slack cuts messages above 40,000 characters
([`chat.postMessage`](https://docs.slack.dev/reference/methods/chat.postMessage)).
Some apps allow less: a Discord message holds 2,000 characters
([message reference](https://docs.discord.com/developers/resources/message)).
For a network that does not fit, export the file and send that.

## Format

| Address | Meaning |
|---|---|
| `#lab=<id>` | A guided lab of the running version. Only listed ids are accepted. |
| `#t=1.<payload>` | Version 1: base64url of raw DEFLATE of the JSON `{ "devices": [...], "cables": [...] }`. |

A link is treated as untrusted input: its size is limited before and while it
is unpacked (2 MB at most), and every field is checked and rebuilt from a list
of known names.
