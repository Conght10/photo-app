import { Pressable, StyleSheet } from 'react-native';
import { ChevronLeftIcon, CloseIcon, HeartIcon, ShareIcon } from './icons';
import { color } from './tokens';

type Props = {
  action: 'back' | 'favorite' | 'share' | 'close';
  accessibilityLabel: string;
  onPress: () => void;
  selected?: boolean;
  disabled?: boolean;
};
export function PhotoButton({
  action,
  accessibilityLabel,
  onPress,
  selected = false,
  disabled = false,
}: Props) {
  const iconColor = color.neutral[900];
  const icon =
    action === 'back' ? (
      <ChevronLeftIcon size={22} color={iconColor} />
    ) : action === 'share' ? (
      <ShareIcon size={21} color={iconColor} />
    ) : action === 'close' ? (
      <CloseIcon size={21} color={iconColor} />
    ) : (
      <HeartIcon size={21} color={color.ink} filled={selected} />
    );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      {icon}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.glass.tintStrong,
  },
  pressed: { opacity: 0.7 },
});
