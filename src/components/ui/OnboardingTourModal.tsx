import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Dimensions,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { colors, fonts, radius, space } from "../../theme/colors";
import { Mascot, MascotPose } from "./Mascot";

export interface SpotlightRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TourStep<T extends string = string> {
  id: T;
  pose: MascotPose;
  title: string;
  body: string;
}

export const HOME_TOUR_STEPS: TourStep<"hero" | "settings" | "goal" | "library" | "journey">[] = [
  {
    id: "hero",
    pose: "welcome",
    title: "Mulai Membaca di Sini",
    body: "Ketuk kartu ini untuk langsung mulai membaca Alkitab. Posisi baca terakhirmu akan tersimpan otomatis.",
  },
  {
    id: "settings",
    pose: "readyToRead",
    title: "Fitur & Pengaturan",
    body: "Ketuk tombol ini kapan saja untuk mengatur target pasal harian, pengingat baca, dan kunci aplikasi.",
  },
  {
    id: "goal",
    pose: "encouraging",
    title: "Pantau Target Aktifmu",
    body: "Target harian dan catatan komitmenmu muncul di sini supaya kamu selalu ingat tujuanmu hari ini.",
  },
  {
    id: "library",
    pose: "happy",
    title: "Jelajahi 66 Kitab",
    body: "Mau langsung membuka kitab atau pasal tertentu? Ketuk kartu ini untuk memilih dari seluruh Kitab Suci.",
  },
  {
    id: "journey",
    pose: "proud",
    title: "Lanjut ke Tab Kemajuan",
    body: "Sekarang yuk lihat halaman Kemajuan untuk melihat pohon kebiasaan dan lencana pencapaianmu!",
  },
];

export const PROGRESS_TOUR_STEPS: TourStep<"tree" | "summary" | "badges">[] = [
  {
    id: "tree",
    pose: "encouraging",
    title: "Pohon Kebiasaanmu",
    body: "Setiap pasal yang kamu selesaikan menumbuhkan pohon ini dari benih hingga berbuah lebat!",
  },
  {
    id: "summary",
    pose: "happy",
    title: "Ringkasan Bacaan",
    body: "Di sini tercatat total pasal selesai, jumlah hari membaca, dan penanda perjalananmu.",
  },
  {
    id: "badges",
    pose: "proud",
    title: "Lencana Koleksi Prestasi",
    body: "Kumpulkan lencana saat mencapai milestone baru. Sekarang yuk mulai membaca firman!",
  },
];

export function OnboardingTourModal<T extends string>({
  visible,
  steps,
  stepOffset = 0,
  totalSteps,
  finishLabel = "Mulai!",
  userName,
  measureTarget,
  onFinish,
  onSkip,
}: {
  visible: boolean;
  steps: TourStep<T>[];
  stepOffset?: number;
  totalSteps?: number;
  finishLabel?: string;
  userName?: string;
  measureTarget: (stepId: T) => Promise<SpotlightRect | null>;
  onFinish: () => void;
  onSkip: () => void;
}) {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null);
  const [prevVisible, setPrevVisible] = useState(visible);
  const overlayRef = useRef<View>(null);
  const [overlayOffset, setOverlayOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });

  if (prevVisible !== visible) {
    setPrevVisible(visible);
    if (!visible) {
      setStepIndex(0);
      setTargetRect(null);
    }
  }

  const step = steps[stepIndex] ?? steps[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;
  const overallCurrent = stepOffset + stepIndex + 1;
  const overallTotal = totalSteps ?? steps.length;

  const updateMeasurement = useCallback(
    async (id: T) => {
      const rect = await measureTarget(id);
      if (overlayRef.current) {
        overlayRef.current.measureInWindow((ox, oy) => {
          setOverlayOffset({ x: ox, y: oy });
          setTargetRect(rect);
        });
      } else {
        setTargetRect(rect);
      }
    },
    [measureTarget],
  );

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      if (!cancelled && steps[stepIndex]) {
        void updateMeasurement(steps[stepIndex].id);
      }
    }, 100);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [visible, stepIndex, steps, updateMeasurement]);

  const { width: screenW, height: screenH } = Dimensions.get("window");
  const pad = 6;
  const rawHole = targetRect
    ? {
        x: Math.max(4, targetRect.x - overlayOffset.x - pad),
        y: Math.max(4, targetRect.y - overlayOffset.y - pad),
        width: Math.min(screenW - 8, targetRect.width + pad * 2),
        height: targetRect.height + pad * 2,
      }
    : null;

  const hole = rawHole
    ? {
        x: rawHole.x,
        y: rawHole.y,
        width: rawHole.width,
        height: Math.min(rawHole.height, Math.max(48, screenH - rawHole.y - 16)),
      }
    : null;

  const CARD_ESTIMATED_HEIGHT = 230;
  const spaceBelow = hole ? screenH - (hole.y + hole.height) - 24 : 0;
  const spaceAbove = hole ? hole.y - 44 : 0;

  let placement: "below" | "above" | "floatingBottom" = "floatingBottom";
  if (hole) {
    if (spaceBelow >= CARD_ESTIMATED_HEIGHT) {
      placement = "below";
    } else if (spaceAbove >= CARD_ESTIMATED_HEIGHT) {
      placement = "above";
    } else {
      placement = "floatingBottom";
    }
  }

  const pointerLeft = hole
    ? Math.min(Math.max(hole.x + hole.width / 2 - 10, 28), screenW - 48)
    : screenW / 2 - 10;

  const title =
    stepOffset === 0 && isFirst && userName ? `Halo ${userName}! ${step.title}` : step.title;

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onSkip}
    >
      <View ref={overlayRef} style={styles.root} collapsable={false}>
        {hole ? (
          <>
            <View
              style={[
                styles.dim,
                { top: 0, left: 0, right: 0, height: Math.max(0, hole.y) },
              ]}
            />
            <View
              style={[
                styles.dim,
                {
                  top: hole.y,
                  left: 0,
                  width: Math.max(0, hole.x),
                  height: hole.height,
                },
              ]}
            />
            <View
              style={[
                styles.dim,
                {
                  top: hole.y,
                  left: hole.x + hole.width,
                  right: 0,
                  height: hole.height,
                },
              ]}
            />
            <View
              style={[
                styles.dim,
                {
                  top: hole.y + hole.height,
                  left: 0,
                  right: 0,
                  bottom: 0,
                },
              ]}
            />
            <View
              pointerEvents="none"
              style={[
                styles.spotlightRing,
                {
                  top: hole.y,
                  left: hole.x,
                  width: hole.width,
                  height: hole.height,
                },
              ]}
            />
          </>
        ) : (
          <View style={[styles.dim, StyleSheet.absoluteFill]} />
        )}

        <View
          style={[
            styles.coachmarkContainer,
            hole
              ? placement === "above"
                ? { bottom: Math.max(24, screenH - hole.y + 12) }
                : placement === "below"
                  ? { top: Math.min(hole.y + hole.height + 12, screenH - CARD_ESTIMATED_HEIGHT - 24) }
                  : { bottom: 28 }
              : { top: screenH * 0.3 },
          ]}
        >
          {hole && placement === "below" ? (
            <View
              style={[styles.arrowUp, { marginLeft: pointerLeft - 20 }]}
            />
          ) : null}

          <View style={styles.card}>
            <View style={styles.topRow}>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>
                  Tur Meno · {overallCurrent}/{overallTotal}
                </Text>
              </View>
              <Pressable
                onPress={onSkip}
                accessibilityRole="button"
                accessibilityLabel="Lewati tur"
                style={({ pressed }) => [styles.skipBtn, pressed && styles.pressed]}
              >
                <Text style={styles.skipText}>Lewati</Text>
              </Pressable>
            </View>

            <View style={styles.contentRow}>
              <View style={styles.mascotBox}>
                <Mascot pose={step.pose} size={64} />
              </View>
              <View style={styles.textBox}>
                <Text style={styles.title}>{title}</Text>
                <Text style={styles.body}>{step.body}</Text>
              </View>
            </View>

            <View style={styles.footerRow}>
              <View style={styles.dotsRow}>
                {Array.from({ length: overallTotal }).map((_, idx) => (
                  <View
                    key={idx}
                    style={[
                      styles.dot,
                      idx === overallCurrent - 1 && styles.dotActive,
                    ]}
                  />
                ))}
              </View>

              <View style={styles.actionsRow}>
                {!isFirst ? (
                  <Pressable
                    onPress={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                    style={({ pressed }) => [
                      styles.secondaryBtn,
                      pressed && styles.pressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Langkah sebelumnya"
                  >
                    <Text style={styles.secondaryBtnText}>Kembali</Text>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => {
                    if (isLast) {
                      onFinish();
                    } else {
                      setStepIndex((prev) =>
                        Math.min(steps.length - 1, prev + 1),
                      );
                    }
                  }}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    pressed && styles.pressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={isLast ? finishLabel : "Langkah berikutnya"}
                >
                  <Text style={styles.primaryBtnText}>
                    {isLast ? finishLabel : "Lanjut"}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>

          {hole && placement === "above" ? (
            <View
              style={[styles.arrowDown, { marginLeft: pointerLeft - 20 }]}
            />
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  dim: {
    position: "absolute",
    backgroundColor: "rgba(16, 18, 48, 0.74)",
  },
  spotlightRing: {
    position: "absolute",
    borderRadius: radius.lg,
    borderWidth: 2.5,
    borderColor: colors.gold,
    backgroundColor: "transparent",
  },
  coachmarkContainer: {
    position: "absolute",
    left: 20,
    right: 20,
  },
  arrowUp: {
    width: 0,
    height: 0,
    borderLeftWidth: 10,
    borderRightWidth: 10,
    borderBottomWidth: 10,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderBottomColor: colors.surface,
  },
  arrowDown: {
    width: 0,
    height: 0,
    borderLeftWidth: 10,
    borderRightWidth: 10,
    borderTopWidth: 10,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: colors.surface,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.lg,
    borderWidth: 2,
    borderColor: colors.gold,
    shadowColor: colors.indigoDeep,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 12,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: space.sm,
  },
  badge: {
    backgroundColor: colors.goldTint,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  badgeText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    color: colors.goldText,
  },
  skipBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  skipText: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.inkMuted,
  },
  contentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    marginBottom: space.md,
  },
  mascotBox: {
    alignItems: "center",
    justifyContent: "center",
  },
  textBox: {
    flex: 1,
  },
  title: {
    fontFamily: fonts.extrabold,
    fontSize: 16,
    lineHeight: 22,
    color: colors.indigo,
    marginBottom: 4,
  },
  body: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: colors.inkMuted,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
  },
  dotsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.divider,
  },
  dotActive: {
    width: 14,
    backgroundColor: colors.indigo,
  },
  actionsRow: {
    flexDirection: "row",
    gap: space.xs,
  },
  secondaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.divider,
    backgroundColor: colors.ivory,
  },
  secondaryBtnText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.indigo,
  },
  primaryBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: radius.md,
    backgroundColor: colors.indigo,
  },
  primaryBtnText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.ivory,
  },
  pressed: {
    opacity: 0.85,
  },
});
