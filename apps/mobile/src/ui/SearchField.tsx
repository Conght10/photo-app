import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { SearchIcon } from './icons';
import { color, minTouch, radius, spacing, text } from './tokens';

type Props = Omit<TextInputProps, 'style' | 'accessibilityLabel' | 'placeholder'> & {
  /** Dùng làm cả placeholder lẫn accessibilityLabel. */
  label: string;
};

/** Ô tìm kiếm một dòng: kính lúp nét bên trái, nền secondary bo pill, không nhãn riêng. */
export function SearchField({ label, ...input }: Props) {
  return (
    <View style={styles.wrap}>
      <SearchIcon size={18} color={color.neutral[600]} />
      <TextInput
        accessibilityLabel={label}
        placeholder={label}
        placeholderTextColor={color.disabledFg}
        returnKeyType="search"
        style={styles.input}
        {...input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    minHeight: minTouch + 4,
    paddingHorizontal: spacing[4],
    borderRadius: radius.pill,
    backgroundColor: color.secondary,
  },
  input: {
    ...text.body,
    flex: 1,
    minHeight: minTouch,
    paddingVertical: 0,
    color: color.neutral[900],
  },
});
