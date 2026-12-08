import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Dimensions, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Chip } from "../../components/ui/Chip";
import { DailyVerseCard } from "../../components/ui/DailyVerseCard";
import { IconBook, IconChevron, IconGear, IconPlay, IconSpark } from "../../components/ui/Icons";
import { InteractiveMascot } from "../../components/ui/InteractiveMascot";
import {
  HOME_TOUR_STEPS,
  OnboardingTourModal,
  PROGRESS_TOUR_STEPS,
  type SpotlightRect,
} from "../../components/ui/OnboardingTourModal";
import { ProgressRing } from "../../components/ui/ProgressRing";
import { getBookById, TOTAL_CHAPTERS } from "../../data/canon";
import { useOptionalAccount } from "../../data/accountContext";
import { useBibleData } from "../../data/bibleContext";
import { getAppSetting } from "../../data/db";
import { getReadingGoal } from "../../data/goalRepository";
import { useProgress } from "../../data/progressContext";
import { useOptionalTour } from "../../data/tourContext";
import {
  loadChapterVerseProgress,
  type ChapterVerseProgress,
} from "../../data/verseHighlightRepository";
import type { ReadingGoal } from "../../domain/goal";
import { completedCount, localDayKey, nextMilestone } from "../../domain/progress";
import { colors, fonts, radius } from "../../theme/colors";
import { formatNumber as fmt, formatPercent } from "../../utils/formatters";

function greeting(): string {
  const h = new Date().getHours();
  if (h < 11) return "Selamat pagi";
  if (h < 15) return "Selamat siang";
  if (h < 19) return "Selamat sore";
  return "Selamat malam";
}

function relDate(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days <= 0) return "hari ini";
  if (days === 1) return "kemarin";
  return `${days} hari lalu`;
}

export default function HomeScreen() {
  const router = useRouter();
  const bible = useBibleData();
  const account = useOptionalAccount();
  const { lastRead, completed, status: progressStatus } = useProgress();
  const doneCount = completedCount(completed);
  const book = lastRead ? getBookById(bible, lastRead.bookId) : null;
  const next = nextMilestone(doneCount);
  const pct = formatPercent(doneCount, TOTAL_CHAPTERS);
  const firstName = account?.user?.name.trim().split(/\s+/)[0];
  const [lastReadVerses, setLastReadVerses] = useState<ChapterVerseProgress | null>(null);
  const [readingGoal, setReadingGoal] = useState<ReadingGoal | null>(null);
  const tour = useOptionalTour();
  const [localTourOpen, setLocalTourOpen] = useState(false);
  const tourVisible = tour ? tour.phase === "home" : localTourOpen;

  const scrollRef = useRef<ScrollView>(null);
  const heroRef = useRef<View>(null);
  const settingsRef = useRef<View>(null);
  const goalRef = useRef<View>(null);
  const libraryRef = useRef<View>(null);
  const journeyRef = useRef<View>(null);

  const todayKey = localDayKey(new Date());
  const todayCompleted = Object.values(completed).filter((iso) =>
    localDayKey(new Date(iso)) === todayKey,
  ).length;

  useFocusEffect(
    useCallback(() => {
      let active = true;

      getReadingGoal()
        .then((goal) => {
          if (active) setReadingGoal(goal);
        })
        .catch(() => {
          if (active) setReadingGoal(null);
        });

      if (progressStatus === "ready" && !lastRead && doneCount === 0) {
        getAppSetting("meno_tour_completed")
          .then((val) => {
            if (active && val !== "1") {
              if (tour) {
                tour.startTour();
              } else {
                setLocalTourOpen(true);
              }
            }
          })
          .catch(() => {});
      }

      if (!lastRead) {
        setLastReadVerses(null);
        return () => {
          active = false;
        };
      }
      loadChapterVerseProgress(lastRead.bookId, lastRead.chapter)
        .then((progress) => {
          if (active) setLastReadVerses(progress);
        })
        .catch(() => {
          if (active) setLastReadVerses(null);
        });
      return () => {
        active = false;
      };
    }, [lastRead, doneCount, progressStatus, tour]),
  );

  type HomeStepId = (typeof HOME_TOUR_STEPS)[number]["id"];
  const measureTarget = useCallback(
    async (stepId: HomeStepId): Promise<SpotlightRect | null> => {
      const refMap: Record<HomeStepId, React.RefObject<View | null>> = {
        hero: heroRef,
        settings: settingsRef,
        goal: goalRef,
        library: libraryRef,
        journey: journeyRef,
      };
      const targetRef = refMap[stepId];
      if (!targetRef.current) return null;

      const measure = () =>
        new Promise<SpotlightRect | null>((resolve) => {
          targetRef.current?.measureInWindow((x, y, width, height) => {
            if (width <= 0 || height <= 0) {
              resolve(null);
            } else {
              resolve({ x, y, width, height });
            }
          });
        });

      const rect = await measure();
      if (!rect) return null;

      const screenH = Dimensions.get("window").height;
      if (rect.y + rect.height > screenH - 120) {
        scrollRef.current?.scrollToEnd({ animated: true });
        await new Promise((r) => setTimeout(r, 320));
        return measure();
      }
      if (rect.y < 60) {
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        await new Promise((r) => setTimeout(r, 320));
        return measure();
      }
      return rect;
    },
    [],
  );

  const handleFinishHomeTour = useCallback(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
    if (tour) {
      tour.goToProgressPhase();
      router.navigate("/progress");
    } else {
      setLocalTourOpen(false);
    }
  }, [tour, router]);

  const handleSkipTour = useCallback(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
    if (tour) {
      tour.finishTour();
    } else {
      setLocalTourOpen(false);
    }
  }, [tour]);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.content} style={styles.scroll}>
        <View style={styles.topActionRow}>
          <View ref={settingsRef} collapsable={false}>
            <Pressable
              onPress={() => router.push("/settings" as any)}
              style={({ pressed }) => [styles.settingsButton, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Buka Pengaturan dan Fitur Lanjutan"
            >
              <IconGear size={16} color={colors.indigo} />
              <Text style={styles.settingsButtonText}>Fitur & Pengaturan</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.greeting}>
              {firstName ? `${greeting()}, ${firstName}!` : `${greeting()}!`}
            </Text>
            <Text style={styles.title}>{lastRead ? "Senang bertemu lagi." : "Yuk, mulai membaca."}</Text>
            <Text style={styles.subtitle}>
              {lastRead
                ? "Lanjutkan pelan-pelan, di mana pun kamu berhenti."
                : "Satu pasal saja sudah cukup untuk hari ini."}
            </Text>
          </View>
          <InteractiveMascot
            defaultPose="welcome"
            size={92}
            onOpenTour={() => {
              if (tour) {
                tour.startTour();
              } else {
                setLocalTourOpen(true);
              }
            }}
          />
        </View>

        <View ref={heroRef} collapsable={false}>
        {lastRead && book ? (
          <Card tone="indigo" style={styles.chunkyIndigo}>
            <View style={styles.circleLavender} importantForAccessibility="no-hide-descendants" />
            <View style={styles.circleGold} importantForAccessibility="no-hide-descendants" />
            <View style={styles.cardTop}>
              <View style={styles.cardText}>
                <Chip label="Lanjutkan membaca" tone="gold" icon={<IconPlay size={12} color={colors.goldText} />} />
                <Text style={styles.heroName}>{book.name}</Text>
                <Text style={styles.heroChapter}>
                  Pasal {lastRead.chapter}
                  {lastReadVerses
                    ? lastReadVerses.total > 0
                      ? ` · ${lastReadVerses.read}/${lastReadVerses.total} ayat dibaca`
                      : ` · ${lastReadVerses.read} ayat dibaca`
                    : ""}
                </Text>
                <Text style={styles.heroMeta}>Terakhir dibuka {relDate(lastRead.openedAt)}</Text>
              </View>
            </View>
            <Button
              variant="gold"
              onPress={() =>
                router.push({
                  pathname: "/reader/[book]/[chapter]",
                  params: { book: lastRead.bookId, chapter: String(lastRead.chapter) },
                })
              }
              accessibilityLabel={`Lanjutkan membaca ${book.name} ${lastRead.chapter}`}
            >
              Lanjutkan membaca
            </Button>
          </Card>
        ) : (
          <Card tone="indigo" style={styles.chunkyIndigo}>
            <View style={styles.circleLavender} importantForAccessibility="no-hide-descendants" />
            <View style={styles.circleGold} importantForAccessibility="no-hide-descendants" />
            <View style={styles.cardTop}>
              <View style={styles.cardText}>
                <Chip label="Mulai membaca" tone="gold" icon={<IconSpark size={12} color={colors.goldText} />} />
                <Text style={styles.heroEmptyTitle}>Belum ada bacaan terakhir.</Text>
                <Text style={styles.heroEmptyBody}>
                  Pilih kitab mana pun. Tempat terakhirmu tersimpan otomatis.
                </Text>
              </View>
            </View>
            <Button
              variant="gold"
              onPress={() => router.push("/library")}
              accessibilityLabel="Mulai membaca, pilih kitab"
            >
              Mulai membaca
            </Button>
          </Card>
        )}
        </View>

        <DailyVerseCard />

        <View ref={goalRef} collapsable={false}>
        <Pressable
          onPress={() => router.push("/settings" as any)}
          accessibilityRole="button"
          accessibilityLabel={
            readingGoal
              ? `Target aktif ${readingGoal.target} pasal per hari. Ketuk untuk ubah.`
              : "Belum ada target harian. Ketuk untuk mengatur target."
          }
          style={({ pressed }) => [styles.goalCard, pressed && styles.pressed]}
        >
          <View style={styles.goalHeader}>
            <Chip
              label={readingGoal ? "Target Aktif" : "Target Harian"}
              tone="mint"
              icon={<IconSpark size={12} color={colors.mintInk} />}
            />
            <Text style={styles.goalEditLink}>
              {readingGoal ? "Ubah" : "Atur Target"}
            </Text>
          </View>
          {readingGoal ? (
            <>
              <Text style={styles.goalTitle}>
                {fmt(todayCompleted)} / {fmt(readingGoal.target)} pasal hari ini
              </Text>
              {readingGoal.note ? (
                <Text style={styles.goalNote} numberOfLines={2}>
                  “{readingGoal.note}”
                </Text>
              ) : null}
            </>
          ) : (
            <Text style={styles.goalEmptyText}>
              Belum ada target bacaan harian. Ketuk untuk menentukan komitmenmu.
            </Text>
          )}
        </Pressable>
        </View>

        <Card tone="gold" style={styles.randomCard}>
          <View style={styles.randomIcon}>
            <IconSpark size={26} color={colors.goldText} />
          </View>
          <View style={styles.randomText}>
            <Text style={styles.randomTitle}>Pasal Acak</Text>
            <Text style={styles.randomBody}>Buka satu pasal secara spontan, atau kocok HP-mu.</Text>
          </View>
          <Button
            variant="gold"
            full={false}
            onPress={() => router.push("/random-chapter" as any)}
            accessibilityLabel="Pilih pasal acak"
          >
            Pilih
          </Button>
        </Card>

        <Card tone="surface" style={styles.randomCard}>
          <View style={styles.randomIcon}>
            <IconSpark size={26} color={colors.lavenderInk} />
          </View>
          <View style={styles.randomText}>
            <Text style={styles.randomTitle}>Catatan Refleksi (Online)</Text>
            <Text style={styles.randomBody}>Simpan doa dan perenunganmu ke cloud Supabase.</Text>
          </View>
          <Button
            variant="primary"
            full={false}
            onPress={() => router.push("/notes" as any)}
            accessibilityLabel="Buka catatan refleksi online"
          >
            Buka
          </Button>
        </Card>

        <View ref={journeyRef} collapsable={false}>
        <Pressable
          onPress={() => router.navigate("/progress")}
          accessibilityRole="button"
          accessibilityLabel="Lihat kemajuan"
          style={({ pressed }) => [styles.journey, pressed && styles.journeyPressed]}
        >
          <ProgressRing
            value={doneCount}
            max={TOTAL_CHAPTERS}
            size={84}
            stroke={10}
            trackColor="rgba(255,255,255,0.7)"
            barColor={colors.mintInk}
            decorative
          >
            <Text style={styles.journeyPct}>{pct}%</Text>
          </ProgressRing>
          <View style={styles.journeyText}>
            <Text style={styles.journeyTitle}>Perjalananmu</Text>
            <Text style={styles.journeyCount}>
              {fmt(doneCount)} dari {fmt(TOTAL_CHAPTERS)} pasal selesai
            </Text>
            <Text style={styles.journeyHint}>
              {doneCount === 0
                ? "Tandai pasal pertama yang kamu selesaikan."
                : next
                  ? `Tinggal ${fmt(next.at - doneCount)} pasal menuju “${next.label}”.`
                  : "Seluruh Kitab Suci sudah kamu selesaikan."}
            </Text>
          </View>
          <IconChevron size={22} color={colors.mintInk} />
        </Pressable>
        </View>

        <View ref={libraryRef} collapsable={false}>
        <Pressable
          onPress={() => router.push("/library")}
          accessibilityRole="button"
          accessibilityLabel="Pilih kitab"
          style={({ pressed }) => [styles.library, pressed && styles.libraryPressed]}
        >
          <View style={styles.libraryIcon}>
            <IconBook size={28} color={colors.lavenderInk} />
          </View>
          <View style={styles.libraryText}>
            <Text style={styles.libraryTitle}>Pilih kitab</Text>
            <Text style={styles.libraryMeta}>
              {bible.books.length} kitab · {fmt(TOTAL_CHAPTERS)} pasal
            </Text>
          </View>
          <IconChevron size={22} color={colors.lavenderInk} />
        </Pressable>
        </View>
      </ScrollView>
      <OnboardingTourModal
        visible={tourVisible}
        steps={HOME_TOUR_STEPS}
        stepOffset={0}
        totalSteps={HOME_TOUR_STEPS.length + PROGRESS_TOUR_STEPS.length}
        finishLabel="Ke Kemajuan →"
        userName={firstName}
        measureTarget={measureTarget}
        onFinish={handleFinishHomeTour}
        onSkip={handleSkipTour}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.ivory,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingTop: 16,
    paddingBottom: 20,
  },
  headerText: {
    flex: 1,
  },
  greeting: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.goldText,
  },
  title: {
    fontFamily: fonts.extrabold,
    fontSize: 30,
    lineHeight: 34,
    color: colors.indigo,
    marginTop: 4,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.inkMuted,
    marginTop: 6,
  },
  randomCard: {
    marginBottom: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: 4,
    borderBottomColor: colors.goldDeep,
  },
  randomIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  randomText: {
    flex: 1,
  },
  randomTitle: {
    fontFamily: fonts.bold,
    fontSize: 17,
    color: colors.indigo,
  },
  randomBody: {
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: colors.inkMuted,
    marginTop: 2,
  },
  chunkyIndigo: {
    borderBottomWidth: 4,
    borderBottomColor: colors.indigoDeep,
    marginBottom: 16,
  },
  circleLavender: {
    position: "absolute",
    top: -40,
    right: -32,
    width: 144,
    height: 144,
    borderRadius: 72,
    backgroundColor: "rgba(169,159,224,0.25)",
  },
  circleGold: {
    position: "absolute",
    bottom: -48,
    right: 40,
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: "rgba(182,154,87,0.2)",
  },
  cardTop: {
    marginBottom: 16,
  },
  cardText: {
    flex: 1,
  },
  heroName: {
    fontFamily: fonts.extrabold,
    fontSize: 28,
    lineHeight: 32,
    color: colors.ivory,
    marginTop: 12,
  },
  heroChapter: {
    fontFamily: fonts.bold,
    fontSize: 20,
    color: colors.gold,
    marginTop: 2,
  },
  heroMeta: {
    fontSize: 14,
    color: "rgba(247,241,229,0.8)",
    marginTop: 4,
  },
  heroEmptyTitle: {
    fontFamily: fonts.extrabold,
    fontSize: 24,
    lineHeight: 30,
    color: colors.ivory,
    marginTop: 12,
  },
  heroEmptyBody: {
    fontSize: 15,
    lineHeight: 24,
    color: "rgba(247,241,229,0.8)",
    marginTop: 8,
  },
  journey: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    backgroundColor: colors.mintTint,
    borderRadius: radius.lg,
    padding: 16,
    borderBottomWidth: 4,
    borderBottomColor: colors.mint,
  },
  journeyPressed: {
    transform: [{ translateY: 2 }],
    borderBottomWidth: 2,
  },
  journeyPct: {
    fontFamily: fonts.bold,
    fontSize: 17,
    color: colors.mintInk,
  },
  journeyText: {
    flex: 1,
  },
  journeyTitle: {
    fontFamily: fonts.bold,
    fontSize: 18,
    color: colors.indigo,
  },
  journeyCount: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.mintInk,
    marginTop: 2,
  },
  journeyHint: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.inkMuted,
    marginTop: 4,
  },
  library: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    backgroundColor: colors.lavenderTint,
    borderRadius: radius.lg,
    padding: 16,
    marginTop: 16,
    borderBottomWidth: 4,
    borderBottomColor: colors.lavender,
  },
  libraryPressed: {
    transform: [{ translateY: 2 }],
    borderBottomWidth: 2,
  },
  libraryIcon: {
    width: 56,
    height: 56,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  libraryText: {
    flex: 1,
  },
  libraryTitle: {
    fontFamily: fonts.bold,
    fontSize: 20,
    color: colors.indigo,
  },
  libraryMeta: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.lavenderInk,
    marginTop: 2,
  },
  topActionRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginBottom: 8,
  },
  settingsButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.divider,
    borderRadius: radius.full,
  },
  settingsButtonText: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.indigo,
  },
  pressed: {
    opacity: 0.75,
  },
  goalCard: {
    marginBottom: 16,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 16,
    borderWidth: 1.5,
    borderColor: colors.mint,
  },
  goalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  goalEditLink: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.mintInk,
  },
  goalTitle: {
    fontFamily: fonts.extrabold,
    fontSize: 17,
    color: colors.indigo,
  },
  goalNote: {
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 19,
    color: colors.mintInk,
    fontStyle: "italic",
    marginTop: 4,
  },
  goalEmptyText: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: colors.inkMuted,
  },
});
