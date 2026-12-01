import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, fonts } from "../../theme/colors";
import { IconCheck } from "./Icons";

interface ChapterCellProps {
  n: number;
  done: boolean;
  current: boolean;
  readVerses?: number;
  totalVerses?: number;
  onPress: () => void;
}

// Circular chapter node. State is shown by fill, ring, number AND a badge/marker,
// never colour alone.
export function ChapterCell({
  n,
  done,
  current,
  readVerses = 0,
  totalVerses = 0,
  onPress,
}: ChapterCellProps) {
  const partial = !done && readVerses > 0;
  const verseSummary = partial
    ? totalVerses > 0
      ? `, ${readVerses} dari ${totalVerses} ayat dibaca`
      : `, ${readVerses} ayat dibaca`
    : "";
  const label = `Pasal ${n}${done ? ", selesai" : ""}${verseSummary}${current ? ", terakhir dibaca" : ""}`;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.wrap, pressed && styles.pressed]}
    >
      <View
        style={[
          styles.cell,
          done && styles.done,
          current && !done && styles.current,
          partial && !current && styles.partial,
          done && current && styles.currentDoneRing,
          !done && !current && !partial && styles.upcoming,
        ]}
      >
        <Text
          style={[
            styles.number,
            partial && !current && styles.numberPartial,
            (done || current) && styles.numberContrast,
          ]}
        >
          {n}
        </Text>
        {done ? (
          <View style={styles.badge}>
            <IconCheck size={11} color={colors.gold} />
          </View>
        ) : null}
        {current ? (
          <View style={[styles.marker, done ? styles.markerDone : styles.markerCurrent]} />
        ) : null}
      </View>
      {partial ? (
        <Text style={styles.verseProgress}>
          {totalVerses > 0 ? `${readVerses}/${totalVerses}` : `${readVerses} ay`}
        </Text>
      ) : null}
    </Pressable>
  );
}

const SIZE = 56;

const styles = StyleSheet.create({
  wrap: {
    width: "18%",
    marginHorizontal: "1%",
    marginBottom: 14,
    alignItems: "center",
  },
  cell: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  upcoming: {
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.divider,
  },
  partial: {
    backgroundColor: colors.mintTint,
    borderWidth: 2,
    borderColor: colors.mint,
  },
  done: {
    backgroundColor: colors.gold,
  },
  current: {
    backgroundColor: colors.indigo,
    borderWidth: 4,
    borderColor: colors.gold,
  },
  currentDoneRing: {
    borderWidth: 4,
    borderColor: colors.indigo,
  },
  number: {
    fontFamily: fonts.extrabold,
    fontSize: 17,
    color: colors.indigo,
  },
  numberPartial: {
    color: colors.mintInk,
  },
  numberContrast: {
    color: colors.ivory,
  },
  verseProgress: {
    marginTop: 4,
    fontFamily: fonts.bold,
    fontSize: 10,
    lineHeight: 12,
    color: colors.mintInk,
  },
  badge: {
    position: "absolute",
    top: -2,
    right: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.indigo,
    borderWidth: 2,
    borderColor: colors.ivory,
    alignItems: "center",
    justifyContent: "center",
  },
  marker: {
    position: "absolute",
    bottom: -2,
    width: 16,
    height: 6,
    borderRadius: 3,
  },
  markerDone: {
    backgroundColor: colors.indigo,
  },
  markerCurrent: {
    backgroundColor: colors.gold,
  },
  pressed: {
    opacity: 0.7,
  },
});
