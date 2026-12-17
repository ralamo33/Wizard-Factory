import type { ReactElement } from "react";
import { Text, View } from "react-native";

type SectionHeadingProps = Readonly<{ eyebrow: string; title: string }>;

export const SectionHeading = ({ eyebrow, title }: SectionHeadingProps): ReactElement => (
  <View className="items-center gap-3">
    <Text className="font-display text-xs tracking-[0.4em] text-primary uppercase">{eyebrow}</Text>
    <Text accessibilityRole="header" className="text-center font-title text-3xl text-foreground">
      {title}
    </Text>
    <View className="h-px w-32 bg-accent" />
  </View>
);
