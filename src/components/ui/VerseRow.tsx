import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { Verse } from "../../domain/types";
import { colors, fonts, radius } from "../../theme/colors";

interface VerseRowProps {
  verse: Verse;
  fontSize?: number;
  lineHeight?: number;
  highlighted?: boolean;
  onPress?: () => void;
}

function VerseRowComponent({
  verse,
  fontSize = 19,
  lineHeight = 35,
  highlighted = false,
  onPress,
}: VerseRowProps) {
  const label = `Ayat ${verse.number}${highlighted ? ", sudah dibaca" : ""}. ${verse.text}`;
  const content = (
    <View style={[styles.container, highlighted && styles.highlightedContainer]}>
      {highlighted ? (
        <View style={styles.highlightBadge}>
          <Text style={styles.highlightBadgeText}>Dibaca</Text>
        </View>
      ) : null}
      <Text
        style={[styles.verse, highlighted && styles.highlightedVerse, { fontSize, lineHeight }]}
        accessibilityLabel={onPress ? undefined : label}
      >
        <Text
          style={[
            styles.number,
            highlighted && styles.highlightedNumber,
            { fontSize: Math.max(10, fontSize - 7) },
          ]}
        >
          {verse.number}{" "}
        </Text>
        {verse.text}
      </Text>
    </View>
  );

  if (!onPress) return content;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: highlighted }}
      accessibilityHint="Ketuk untuk menandai atau menghapus tanda ayat"
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

export const VerseRow = memo(VerseRowComponent);

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
    borderRadius: radius.md,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  highlightedContainer: {
    backgroundColor: colors.goldTint,
    borderLeftWidth: 4,
    borderLeftColor: colors.gold,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  highlightBadge: {
    alignSelf: "flex-start",
    backgroundColor: colors.gold,
    borderRadius: radius.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginBottom: 4,
  },
  highlightBadgeText: {
    fontFamily: fonts.extrabold,
    fontSize: 10,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.ivory,
  },
  verse: {
    fontFamily: fonts.regular,
    fontSize: 19,
    lineHeight: 35,
    color: colors.indigo,
  },
  highlightedVerse: {
    fontFamily: fonts.medium,
  },
  number: {
    fontFamily: fonts.extrabold,
    fontSize: 11,
    color: colors.lavenderInk,
    marginRight: 2,
  },
  highlightedNumber: {
    color: colors.goldText,
  },
  pressed: {
    opacity: 0.8,
  },
});
