import { formatVnd } from '@shotbook/shared';
import { View, Text } from 'react-native';
import type { PublicPackage } from '@/data/customer-types';
import { formatDuration } from '@/lib/datetime';
import { PackageCard } from '@/ui/PackageCard';
import { color, spacing, text } from '@/ui/tokens';
import { customerScreenStrings } from './strings';

const s = customerScreenStrings.profile;

/** Danh sách `PackageCard` (K2 #8): chỉ gói đang nhận; "gồm gì" trống thì InclusionGrid tự ẩn. */
export function PackagesSection({
  packages,
  selectedId,
  onSelect,
  selectable,
}: {
  packages: readonly PublicPackage[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  selectable: boolean;
}) {
  return (
    <View style={{ gap: spacing[3] }}>
      {packages.map((p) => (
        <View key={p.id} style={{ gap: spacing[1] }}>
          <PackageCard
            name={p.name}
            {...(p.description ? { description: p.description } : {})}
            includes={p.includes}
            durationLabel={formatDuration(p.durationMin)}
            priceLabel={formatVnd(p.priceVnd)}
            depositLabel={p.depositVnd > 0 ? s.depositLabel(formatVnd(p.depositVnd)) : s.noDeposit}
            selected={p.id === selectedId}
            {...(selectable
              ? { selectLabel: s.select, selectedLabel: s.selected, onSelect: () => onSelect(p.id) }
              : {})}
          />
          {p.requiresApproval && p.depositVnd > 0 ? (
            <Text style={[text.caption, { color: color.neutral[600] }]}>{s.approvalNote}</Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}
