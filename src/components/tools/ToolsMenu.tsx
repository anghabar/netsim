import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { listFeatureUi } from '../../features/featureRegistry';
import { useNetworkStore } from '../../store/useNetworkStore';
import { FLOATING_LAYER_ID } from '../../utils/inspectorLayout';
import { menuLeft } from '../../utils/menuPlace';
import { PixelIcon } from '../UI/PixelIcon';

/** One "Tools" button for the control hub; lists every registered feature panel. */
export function ToolsMenu() {
  const [open, setOpen] = useState(false);
  const openToolPanel = useNetworkStore((state) => state.openToolPanel);
  const features = listFeatureUi();
  const anchor = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState({ left: 0, top: 0 });
  const menu = useRef<HTMLUListElement>(null);

  // The list is drawn in the floating layer, so that no floating window covers it.
  useEffect(() => {
    if (!open) return undefined;
    const follow = () => {
      const box = anchor.current?.getBoundingClientRect();
      if (box) setPlace({ left: menuLeft(box.left, menu.current?.offsetWidth ?? 0, window.innerWidth), top: box.bottom });
    };
    follow();
    window.addEventListener('resize', follow);
    return () => window.removeEventListener('resize', follow);
  }, [open]);

  if (features.length === 0) return null;

  return (
    <div ref={anchor} className="relative flex items-center">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        aria-label="Tools"
        title="Tools"
        className="btn btn-bar"
      >
        <PixelIcon name="wrench" />
        <span className="hidden lg:inline">Tools</span>
      </button>
      {open && createPortal(
        <ul
          ref={menu}
          role="menu"
          style={place}
          className="fixed z-[4000] mt-2 min-w-[13rem] border-4 border-line bg-panel p-1 text-fg"
        >
          {features.map(({ id, title, Icon }) => (
            <li key={id} role="none">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  openToolPanel(id);
                }}
                className="flex min-h-[44px] w-full items-center gap-2 px-3 py-2 text-left font-bold text-fg hover:bg-straw hover:text-ink"
              >
                {Icon ? <Icon size={13} /> : null}
                {title}
              </button>
            </li>
          ))}
        </ul>,
        document.getElementById(FLOATING_LAYER_ID) ?? document.body
      )}
    </div>
  );
}
