# Keyboard access

This note lists what a keyboard can and cannot do in the simulator, after the small fixes on this branch.

## Fixed

- The port security switches in the inspector are switches a keyboard can focus and change. They show a focus ring.
- Each port on a device card is a button. Tab reaches it, and Enter or Space selects it, the same as a click. Two selected ports can still be joined only after both have been chosen.
- The command line of the console shows a focus ring.
- The shared tab buttons show a focus ring.
- Arrow keys move the focus from one device on the map to the next when the focus is on the map and the focused card is not selected. Enter on a focused device opens its console. Escape closes the exam result.
- A selected device card moves with the arrow keys.
- A box selection moves with the arrow keys when that selection has the focus.
- Closing the console puts the focus back on the device card.
- Ctrl+Z undoes the last map change and Ctrl+Y redoes it. Cmd does the same on a Mac. Neither key acts while a field is being typed in. Console configuration is not undone.
- Dragging a device, a box selection, or moving the selection with the arrow keys is one undo step.

## Still out of reach, or only partly reachable

- Drawing a cable by dragging from one port to another needs a pointer. Selecting two ports in turn is the keyboard path, once both ports can be focused.
- The minimap moves the map from a pointer gesture. The canvas controls for zoom and fit stay available as buttons.
- A few inspector fields hide the browser outline and only change the border colour. The border change is visible, but weaker than the focus ring used elsewhere.

## How focus is shown

The page stylesheet draws a cyan outline on `:focus-visible`. A control that sets `outline-none` or `focus:outline-none` must draw its own ring, or the focus disappears.
