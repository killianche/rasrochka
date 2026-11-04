// SearchField — поле поиска по правилам Apple HIG «Search fields» (из xtrud):
//  1. Кнопка очистки системная на iOS (`clearButtonMode`), на Android и вебе — своя.
//  2. Подсказка объясняет, что искать («Имя, телефон или товар»), а не «Поиск».
//  3. Лупа слева; клавиша Return — «Поиск», она же убирает клавиатуру.
//  4. Автозамена и заглавные выключены: мешают искать имена.
//  5. Капсула 48 pt на surface; текст по центру ставит контейнер, без высоты строки.

import { t } from "@rasrochka/texts";
import { fontFamily, radius, size, space, typography } from "@rasrochka/tokens";
import type { Ref } from "react";
import {
  Keyboard,
  Platform,
  Pressable,
  type StyleProp,
  TextInput,
  type TextInputInstance,
  type TextInputProps,
  type TextStyle,
  View,
  type ViewStyle,
} from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import { Icon } from "./Icon";
import { Search, X } from "./icons";

export interface SearchFieldProps
  extends Omit<TextInputProps, "style" | "value" | "onChangeText" | "placeholder"> {
  value: string;
  onChangeText: (next: string) => void;
  /** Что можно искать — обязательно. */
  placeholder: string;
  style?: StyleProp<ViewStyle>;
  ref?: Ref<TextInputInstance>;
}

const IOS_CLEAR = Platform.OS === "ios";

export function SearchField({
  value,
  onChangeText,
  placeholder,
  style,
  ref,
  ...props
}: SearchFieldProps) {
  const { colors, scheme, textScale } = useTheme();

  const fieldText: TextStyle = {
    flex: 1,
    // В узком ряду (крупный шрифт) поле сжимается, а не вылезает за экран.
    minWidth: 0,
    alignSelf: "stretch",
    paddingVertical: 0,
    fontFamily: fontFamily[typography.body.fontWeight],
    fontSize: typography.body.fontSize * textScale,
    color: colors.ink,
  };

  return (
    <View
      accessibilityRole="search"
      style={[
        {
          minHeight: size.button,
          borderRadius: radius.full,
          backgroundColor: colors.surface,
          paddingHorizontal: space.lg,
          flexDirection: "row",
          alignItems: "center",
          gap: space.sm,
        },
        style,
      ]}
    >
      <Icon icon={Search} tone="mute" size={size.iconMedium} />
      <TextInput
        ref={ref}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        aria-label={placeholder}
        placeholderTextColor={colors.mute}
        selectionColor={colors.brand}
        cursorColor={colors.brand}
        keyboardAppearance={scheme}
        clearButtonMode={IOS_CLEAR ? "while-editing" : "never"}
        returnKeyType="search"
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        inputMode="search"
        onSubmitEditing={() => Keyboard.dismiss()}
        {...props}
        style={fieldText}
      />
      {!IOS_CLEAR && value.length > 0 ? (
        <Pressable
          role="button"
          aria-label={t.native.clearSearch}
          hitSlop={space.md}
          onPress={() => onChangeText("")}
        >
          <Icon icon={X} tone="mute" size={size.iconMedium} />
        </Pressable>
      ) : null}
    </View>
  );
}
