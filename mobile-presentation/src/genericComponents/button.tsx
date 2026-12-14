import type { ReactElement } from "react";
import { Pressable, Text } from "react-native";

type Variant = "primary" | "secondary" | "ghost";

const containerClass: Readonly<Record<Variant, string>> = {
  primary: "bg-primary shadow-lg shadow-primary/40 active:opacity-80",
  secondary: "border border-border bg-secondary active:bg-muted",
  ghost: "active:bg-muted",
};

const labelClass: Readonly<Record<Variant, string>> = {
  primary: "text-primary-foreground",
  secondary: "text-secondary-foreground",
  ghost: "text-primary",
};

type ButtonProps = Readonly<{
  label: string;
  accessibilityLabel?: string;
  variant?: Variant;
  disabled?: boolean;
  onPress: () => void;
}>;

export const Button = ({ label, accessibilityLabel = label, variant = "primary", disabled = false, onPress }: ButtonProps): ReactElement => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel}
    accessibilityState={{ disabled }}
    disabled={disabled}
    className={`min-h-12 items-center justify-center rounded-full px-6 py-3 disabled:opacity-50 ${containerClass[variant]}`}
    onPress={onPress}
  >
    <Text className={`font-display text-sm tracking-widest uppercase ${labelClass[variant]}`}>{label}</Text>
  </Pressable>
);
