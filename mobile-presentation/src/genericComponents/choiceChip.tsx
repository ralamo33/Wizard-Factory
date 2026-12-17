import type { ReactElement } from "react";
import { Pressable, Text } from "react-native";

type ChoiceChipProps = Readonly<{ label: string; isSelected: boolean; onPress: () => void }>;

export const ChoiceChip = ({ label, isSelected, onPress }: ChoiceChipProps): ReactElement => (
  <Pressable
    accessibilityRole="checkbox"
    accessibilityLabel={label}
    accessibilityState={{ checked: isSelected }}
    className={`min-h-11 justify-center rounded-full border px-4 py-2 active:opacity-80 ${isSelected ? "border-primary bg-primary" : "border-border bg-card"}`}
    onPress={onPress}
  >
    <Text className={`font-display text-sm tracking-wider ${isSelected ? "text-primary-foreground" : "text-card-foreground"}`}>{label}</Text>
  </Pressable>
);
