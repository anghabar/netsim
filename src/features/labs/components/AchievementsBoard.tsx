import { UiIcon, type IconName } from '../../../components/UI/Icon';
import { ACHIEVEMENTS, type AchievementId } from '../domain/achievements';

const ICONS: Record<AchievementId, IconName> = {
  'first-lab': 'star',
  'three-stars': 'trophy',
  'fast-finish': 'zap',
  'five-labs': 'check',
  'all-perfect': 'cap',
};

interface AchievementsBoardProps {
  unlockedIds: readonly AchievementId[];
  totalStars: number;
}

export function AchievementsBoard({ unlockedIds, totalStars }: AchievementsBoardProps) {
  return (
    <section aria-label="Achievements" className="space-y-4">
      <p className="text-sm text-dim">
        {unlockedIds.length} of {ACHIEVEMENTS.length} unlocked · {totalStars} stars earned
      </p>
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {ACHIEVEMENTS.map((achievement) => {
          const unlocked = unlockedIds.includes(achievement.id);
          return (
            <li
              key={achievement.id}
              className={`flex items-center gap-3 p-3 ${unlocked ? 'border border-line bg-raised' : 'border border-line-strong'}`}
            >
              <UiIcon name={ICONS[achievement.id]} size={21} className={unlocked ? 'text-warn' : 'text-dim'} />
              <div className="min-w-0">
                <h3 className="text-sm font-bold">
                  {achievement.title}
                </h3>
                <p className="text-sm text-dim">{achievement.description}</p>
              </div>
              {unlocked && (
                <UiIcon name="check" label="Unlocked" className="ml-auto text-ok" />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
