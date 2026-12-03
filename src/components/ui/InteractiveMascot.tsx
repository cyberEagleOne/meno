import React, { useState } from "react";
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, View } from "react-native";

import { colors, fonts, radius, space } from "../../theme/colors";
import { Mascot, MascotPose } from "./Mascot";

const QUOTES = [
  { text: "Halo! Senang bisa menemanimu membaca firman hari ini! ✨", pose: "happy" as MascotPose },
  { text: "Satu pasal saja sudah cukup menyiram benih rohanimu. 🌱", pose: "encouraging" as MascotPose },
  { text: "Pelan-pelan saja ya, yang penting firman-Nya meresap. 🕊️", pose: "calm" as MascotPose },
  { text: "Meno bangga kamu meluangkan waktu tenang hari ini! 🌟", pose: "proud" as MascotPose },
  { text: "Tarik napas dalam-dalam, mari kita baca bersama! 📖", pose: "readyToRead" as MascotPose },
];

export function InteractiveMascot({
  defaultPose = "welcome",
  size = 88,
  onOpenTour,
}: {
  defaultPose?: MascotPose;
  size?: number;
  onOpenTour?: () => void;
}) {
  const [quoteIndex, setQuoteIndex] = useState<number | null>(null);
  const [currentPose, setCurrentPose] = useState<MascotPose>(defaultPose);

  const [scaleAnim] = useState(() => new Animated.Value(1));

  const bounce = () => {
    Animated.sequence([
      Animated.timing(scaleAnim, {
        toValue: 1.18,
        duration: 120,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnim, {
        toValue: 0.94,
        duration: 100,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnim, {
        toValue: 1,
        duration: 120,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();
  };

  const handlePress = () => {
    const nextIdx = quoteIndex === null ? 0 : (quoteIndex + 1) % QUOTES.length;
    setQuoteIndex(nextIdx);
    setCurrentPose(QUOTES[nextIdx].pose);
    bounce();
  };

  const handleNextQuote = () => {
    const nextIdx = quoteIndex === null ? 0 : (quoteIndex + 1) % QUOTES.length;
    setQuoteIndex(nextIdx);
    setCurrentPose(QUOTES[nextIdx].pose);
  };

  const closePopup = () => {
    setQuoteIndex(null);
  };

  return (
    <View style={styles.wrapper}>
      <Pressable
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLabel="Meno si Maskot. Ketuk untuk menyapa Meno."
        style={styles.pressable}
      >
        <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
          <Mascot pose={currentPose} size={size} />
        </Animated.View>
        <View style={styles.tapPill}>
          <Text style={styles.tapPillText}>Ketuk Meno</Text>
        </View>
      </Pressable>

      <Modal
        visible={quoteIndex !== null}
        transparent
        animationType="fade"
        onRequestClose={closePopup}
      >
        <Pressable style={styles.backdrop} onPress={closePopup}>
          <Pressable style={styles.popupCard} onPress={(e) => e.stopPropagation()}>
            <View style={styles.popupMascot}>
              <Mascot pose={currentPose} size={88} />
            </View>
            <Text style={styles.popupEyebrow}>Sapaan dari Meno</Text>
            <Text style={styles.popupText}>
              {quoteIndex !== null ? QUOTES[quoteIndex].text : ""}
            </Text>
            <View style={styles.popupActions}>
              <Pressable
                onPress={handleNextQuote}
                style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel="Lihat pesan Meno berikutnya"
              >
                <Text style={styles.secondaryBtnText}>Sapa lagi</Text>
              </Pressable>
              <Pressable
                onPress={closePopup}
                style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel="Tutup pesan Meno"
              >
                <Text style={styles.primaryBtnText}>Tutup</Text>
              </Pressable>
            </View>
            {onOpenTour ? (
              <Pressable
                onPress={() => {
                  closePopup();
                  onOpenTour();
                }}
                style={({ pressed }) => [styles.tourLink, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel="Buka panduan Meno"
              >
                <Text style={styles.tourLinkText}>Butuh panduan? Mulai tur Meno</Text>
              </Pressable>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: "center",
    position: "relative",
  },
  pressable: {
    alignItems: "center",
  },
  tapPill: {
    marginTop: -4,
    backgroundColor: colors.goldTint,
    paddingHorizontal: space.xs + 2,
    paddingVertical: 1,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.gold,
  },
  tapPillText: {
    fontFamily: fonts.semibold,
    fontSize: 9,
    color: colors.goldText,
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(20, 22, 58, 0.55)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  popupCard: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.xxl,
    alignItems: "center",
    borderWidth: 2,
    borderColor: colors.divider,
    shadowColor: colors.indigoDeep,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 16,
    elevation: 8,
  },
  popupMascot: {
    marginBottom: space.sm,
  },
  popupEyebrow: {
    fontFamily: fonts.bold,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.goldText,
    marginBottom: space.xs,
  },
  popupText: {
    fontFamily: fonts.semibold,
    fontSize: 16,
    lineHeight: 24,
    color: colors.indigo,
    textAlign: "center",
    marginBottom: space.lg,
  },
  popupActions: {
    flexDirection: "row",
    gap: space.sm,
    width: "100%",
  },
  secondaryBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.divider,
    backgroundColor: colors.ivory,
    alignItems: "center",
  },
  secondaryBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.indigo,
  },
  primaryBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: radius.md,
    backgroundColor: colors.indigo,
    alignItems: "center",
  },
  primaryBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.ivory,
  },
  tourLink: {
    marginTop: space.md,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  tourLinkText: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.lavenderInk,
  },
  pressed: {
    opacity: 0.85,
  },
});
