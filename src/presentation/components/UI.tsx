import React, { PropsWithChildren } from "react";
import {
  Pressable,
  PressableProps,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextStyle,
  TextInputProps,
  View,
  ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { theme } from "../theme";

export function Screen({ children }: PropsWithChildren) {
  return (
    <SafeAreaView edges={["top", "bottom"]} style={s.screen}>
      {children}
    </SafeAreaView>
  );
}
export function Title({ children }: PropsWithChildren) {
  return <Text style={s.title}>{children}</Text>;
}
export function SectionTitle({ children }: PropsWithChildren) {
  return <Text style={s.section}>{children}</Text>;
}
export function Card({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[s.card, style]}>{children}</View>;
}
export function Body({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<TextStyle> }>) {
  return <Text style={[s.body, style]}>{children}</Text>;
}
export function Muted({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<TextStyle> }>) {
  return <Text style={[s.muted, style]}>{children}</Text>;
}
export function Button({
  title,
  variant = "primary",
  ...props
}: PressableProps & {
  title: string;
  variant?: "primary" | "secondary" | "danger" | "text";
}) {
  return (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [
        s.button,
        variant === "secondary" && s.secondary,
        variant === "danger" && s.danger,
        variant === "text" && s.textButton,
        props.disabled && s.buttonDisabled,
        pressed && !props.disabled && s.buttonPressed,
      ]}
      {...props}
    >
      <Text
        style={[
          s.buttonText,
          variant === "secondary" && s.secondaryText,
          variant === "danger" && s.dangerText,
          variant === "text" && s.textButtonText,
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}
export function Field({
  label,
  leadingIcon,
  trailing,
  style,
  ...props
}: TextInputProps & {
  label: string;
  leadingIcon?: string;
  trailing?: React.ReactNode;
}) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <View
        style={[
          s.inputWrap,
          props.multiline && s.inputWrapMultiline,
          props.editable === false && s.inputWrapDisabled,
        ]}
      >
        {leadingIcon && <Text style={s.leadingIcon}>{leadingIcon}</Text>}
        <TextInput
          placeholderTextColor={theme.colors.muted}
          selectionColor={theme.colors.primary}
          style={[s.input, props.multiline && s.inputMultiline, style]}
          {...props}
        />
        {trailing}
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.canvas,
    paddingHorizontal: 18,
    paddingTop: 10,
  },
  title: {
    fontSize: 29,
    fontWeight: "800",
    letterSpacing: -0.7,
    color: theme.colors.primary,
    marginVertical: 8,
  },
  section: {
    fontSize: 20,
    fontWeight: "700",
    color: theme.colors.ink,
    marginTop: 24,
    marginBottom: 12,
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 22,
    padding: 18,
    marginBottom: 12,
    shadowColor: theme.colors.primaryDark,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.045,
    shadowRadius: 10,
    elevation: 1,
  },
  body: { fontSize: 15, lineHeight: 22, color: theme.colors.ink },
  muted: { fontSize: 13, lineHeight: 19, color: theme.colors.muted },
  button: {
    backgroundColor: theme.colors.primary,
    borderRadius: 16,
    paddingVertical: 13,
    paddingHorizontal: 15,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 50,
    shadowColor: theme.colors.primaryDark,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 6,
    elevation: 2,
  },
  secondary: {
    backgroundColor: theme.colors.soft,
    borderColor: theme.colors.border,
    borderWidth: 1,
    shadowOpacity: 0,
    elevation: 0,
  },
  danger: { backgroundColor: theme.colors.dangerBg },
  textButton: {
    backgroundColor: "transparent",
    minHeight: 40,
    paddingVertical: 8,
    paddingHorizontal: 8,
    shadowOpacity: 0,
    elevation: 0,
  },
  buttonPressed: { opacity: 0.86, transform: [{ scale: 0.99 }] },
  buttonDisabled: { opacity: 0.55 },
  buttonText: {
    color: "white",
    fontWeight: "700",
    fontSize: 15,
    letterSpacing: 0.15,
  },
  secondaryText: { color: theme.colors.primaryDark },
  dangerText: { color: theme.colors.danger },
  textButtonText: { color: theme.colors.primary, fontWeight: "700" },
  field: { marginBottom: 13 },
  label: {
    fontSize: 13,
    fontWeight: "700",
    color: theme.colors.ink,
    marginBottom: 7,
    letterSpacing: 0.15,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: 15,
    paddingHorizontal: 13,
    minHeight: 52,
  },
  inputWrapMultiline: { alignItems: "flex-start", paddingTop: 7 },
  inputWrapDisabled: { opacity: 0.6 },
  leadingIcon: {
    fontSize: 16,
    color: theme.colors.muted,
    width: 25,
    textAlign: "center",
    marginRight: 5,
  },
  input: {
    flex: 1,
    backgroundColor: "transparent",
    paddingHorizontal: 0,
    paddingVertical: 13,
    color: theme.colors.ink,
    fontSize: 16,
    minHeight: 50,
  },
  inputMultiline: { minHeight: 90, paddingVertical: 8 },
});
export const styles = s;
