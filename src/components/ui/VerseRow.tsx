import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { Verse } from "../../domain/types";
import { colors, fonts, radius } from "../../theme/colors";
import { IconStar } from "./Icons";

interface VerseRowProps {
  verse: Verse;
  fontSize?: number;
  lineHeight?: number;
  highlighted?: boolean;
  favorited?: boolean;
  onPress?: () => void;
  onToggleFavorite?: () => void;
}

function VerseRowComponent({
  verse,
  fontSize = 19,
  lineHeight = 35,
  highlighted = false,
  favorited = false,
  onPress,
  onToggleFavorite,
}: VerseRowProps) {
  const label = `Ayat ${verse.number}${highlighted ? ", sudah dibaca" : ""}${favorited ? ", ayat favorit" : ""}. ${verse.text}`;

  const verseText = (
    <Text
      style={[
        styles.verse,
        (highlighted || favorited) && styles.highlightedVerse,
        { fontSize, lineHeight },
      ]}
      accessibilityLabel={onPress ? undefined : label}
    >
      <Text
        style={[
          styles.number,
          favorited
            ? styles.favoritedNumber
            : highlighted
              ? styles.highlightedNumber
              : null,
          { fontSize: Math.max(10, fontSize - 7) },
        ]}
      >
        {verse.number}{" "}
      </Text>
      {verse.text}
    </Text>
  );

  const badges = (
    <>
      {highlighted ? (
        <View style={styles.highlightBadge}>
          <Text style={styles.highlightBadgeText}>Dibaca</Text>
        </View>
      ) : null}
      {favorited ? (
        <View style={styles.favoriteBadge}>
          <Text style={styles.favoriteBadgeText}>★ Favorit</Text>
        </View>
      ) : null}
    </>
  );

  const containerStyle = [
    styles.container,
    highlighted && styles.highlightedContainer,
    favorited && styles.favoritedContainer,
  ];

  if (!onPress && !onToggleFavorite) {
    return (
      <View style={containerStyle}>
        {highlighted || favorited ? <View style={styles.badgesRow}>{badges}</View> : null}
        {verseText}
      </View>
    );
  }

  return (
    <View style={containerStyle}>
      {highlighted || favorited || onToggleFavorite ? (
        <View style={styles.topMetaRow}>
          <View style={styles.badgesRow}>{badges}</View>
          {onToggleFavorite ? (
            <Pressable
              onPress={onToggleFavorite}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={
                favorited
                  ? `Hapus ayat ${verse.number} dari favorit`
                  : `Tandai ayat ${verse.number} sebagai favorit`
              }
              accessibilityState={{ selected: favorited }}
              style={({ pressed }) => [
                styles.starBtn,
                favorited && styles.starBtnActive,
                pressed && styles.pressed,
              ]}
            >
              <IconStar
                size={16}
                color={favorited ? colors.gold : colors.stone}
                filled={favorited}
              />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {onPress ? (
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ selected: highlighted }}
          accessibilityHint="Ketuk untuk menandai atau menghapus tanda ayat"
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          {verseText}
        </Pressable>
      ) : (
        verseText
      )}
    </View>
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
    backgroundColor: colors.mintTint,
    borderLeftWidth: 4,
    borderLeftColor: colors.mint,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  favoritedContainer: {
    backgroundColor: colors.goldTint,
    borderLeftWidth: 4,
    borderLeftColor: colors.gold,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  topMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  badgesRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  highlightBadge: {
    alignSelf: "flex-start",
    backgroundColor: colors.mintInk,
    borderRadius: radius.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  highlightBadgeText: {
    fontFamily: fonts.extrabold,
    fontSize: 10,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.ivory,
  },
  favoriteBadge: {
    alignSelf: "flex-start",
    backgroundColor: colors.gold,
    borderRadius: radius.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  favoriteBadgeText: {
    fontFamily: fonts.extrabold,
    fontSize: 10,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.ivory,
  },
  starBtn: {
    padding: 4,
    borderRadius: radius.full,
    backgroundColor: "rgba(255,255,255,0.65)",
  },
  starBtnActive: {
    backgroundColor: colors.surface,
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
    color: colors.mintInk,
  },
  favoritedNumber: {
    color: colors.goldText,
  },
  pressed: {
    opacity: 0.8,
  },
});
