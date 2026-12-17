import type { ReactElement } from "react";
import { Text, TextInput, type TextInputProps, View } from "react-native";

type TextFieldProps = Readonly<
  {
    label: string;
    accessibilityLabel: string;
    value: string;
    onChangeText: (value: string) => void;
  } & Pick<TextInputProps, "autoCapitalize" | "autoComplete" | "keyboardType" | "secureTextEntry">
>;

export const TextField = ({ label, ...input }: TextFieldProps): ReactElement => (
  <View className="gap-2">
    <Text className="px-5 font-display text-xs tracking-widest text-muted-foreground uppercase">{label}</Text>
    <TextInput
      className="min-h-12 rounded-full border border-input bg-card px-5 py-3 font-body text-lg text-card-foreground focus:border-ring"
      selectionColorClassName="accent-primary"
      {...input}
    />
  </View>
);
