/**
 * One map move per held arrow key. It starts on the first press while something
 * is selected, and ends on the key's release or when the window loses focus,
 * since a key released outside the window never reaches the page.
 */
export function createArrowMove(begin: (ids: string[]) => void, end: () => void) {
    let moving = false;
    const stop = () => {
        if (!moving) return;
        moving = false;
        end();
    };
    return {
        press(ids: string[]) {
            if (moving || ids.length === 0) return;
            moving = true;
            begin(ids);
        },
        release: stop,
        blur: stop,
    };
}
