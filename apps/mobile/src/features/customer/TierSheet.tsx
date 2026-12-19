import { Text, View } from 'react-native';
import type { CustomerTrust } from '@/data/customer-types';
import { Sheet } from '@/ui/Sheet';
import { color, spacing, text } from '@/ui/tokens';
import { customerScreenStrings } from './strings';

const a = customerScreenStrings.account;

/** Sheet giải thích bậc (K10, BR-78): cách lên bậc + tiến độ; không hiện tên thợ. */
export function TierSheet({
  visible,
  trust,
  onClose,
}: {
  visible: boolean;
  trust: CustomerTrust;
  onClose: () => void;
}) {
  return (
    <Sheet visible={visible} title={a.tier} onClose={onClose}>
      <View style={{ gap: spacing[3], paddingBottom: spacing[2] }}>
        <Text style={text.cardTitle}>{a.tierNames[trust.level]}</Text>
        {trust.level === 'restricted' ? (
          <Text style={text.body}>{a.tierRestricted}</Text>
        ) : (
          <>
            <Text style={text.body}>{a.tierExplain}</Text>
            <Text style={[text.secondary, text.numeric, { color: color.neutral[600] }]}>
              {a.tierProgress(trust.completedCount, trust.distinctOwners)}
            </Text>
          </>
        )}
      </View>
    </Sheet>
  );
}
