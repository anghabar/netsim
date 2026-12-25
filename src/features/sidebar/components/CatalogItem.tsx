import { Plus } from 'lucide-react';
import type { DeviceModelMeta } from '../../../data/deviceCatalog';

interface CatalogItemProps {
  model: DeviceModelMeta;
  onSelect: () => void;
  disabled?: boolean;
}

export function CatalogItem({ model, onSelect, disabled }: CatalogItemProps) {
  const portBadges: string[] = [];
  if (model.ports?.ge) portBadges.push(`${model.ports.ge}x GE`);
  if (model.ports?.xge) portBadges.push(`${model.ports.xge}x XGE`);
  if (model.power) portBadges.push(model.power);

  return (
    <button
      onClick={disabled ? undefined : onSelect}
      disabled={disabled}
      aria-label={`Add ${model.displayName}`}
      aria-describedby={`catalog-${model.model}-desc`}
      aria-disabled={disabled}
      className={`w-full flex items-start gap-4 bg-panel border rounded-2xl px-4 py-3 transition ${disabled
          ? 'border-line opacity-60 cursor-not-allowed'
          : 'border-line hover:border-line hover:-translate-y-[1px] focus-visible:ring-2 focus-visible:ring-[var(--focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--panel)]'
        }`}
    >
      <div className="flex-1 space-y-1 text-left">
        <div className="flex items-center gap-2 text-[13px] text-dim">
          <span>{model.category}</span>
          <span className="font-mono text-[13px] text-dim">{model.model}</span>
        </div>
        <div className="text-sm font-semibold text-fg">{model.displayName}</div>
        <p id={`catalog-${model.model}-desc`} className="text-[13px] text-fg leading-snug">
          {model.description}
        </p>
        <div className="flex flex-wrap gap-1">
          {portBadges.map(badge => (
            <span key={badge} className="text-[13px] text-fg bg-raised border border-line px-2 py-0.5 rounded-full">
              {badge}
            </span>
          ))}
          {(model.features || []).map(feature => (
            <span key={feature} className="text-[13px] text-ok bg-raised border border-ok px-2 py-0.5 rounded-full">
              {feature}
            </span>
          ))}
        </div>
      </div>
      <div
        className={`h-10 w-10 rounded-2xl border flex items-center justify-center ${disabled
            ? 'border-line text-dim'
            : 'border-ok text-ok hover:bg-raised'
          }`}
        aria-hidden="true"
      >
        <Plus size={18} />
      </div>
    </button>
  );
}
