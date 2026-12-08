import { useCallback, useEffect, useState } from "react";
import { useRouter } from "expo-router";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Chip } from "../components/ui/Chip";
import { IconAlert, IconBack, IconRefresh, IconSpark } from "../components/ui/Icons";
import { StateMessage } from "../components/ui/StateMessage";
import {
  createReadingNote,
  deleteReadingNote,
  loadReadingNotesWithFallback,
  updateReadingNote,
} from "../data/readingNoteRepository";
import {
  validateReadingNoteInput,
  type ReadingNote,
  type ReadingNoteValidationErrors,
} from "../domain/readingNote";
import { colors, fonts, radius } from "../theme/colors";

type LoadStatus = "loading" | "success" | "empty" | "error";

export default function ReadingNotesScreen() {
  const router = useRouter();

  const [notes, setNotes] = useState<ReadingNote[]>([]);
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [source, setSource] = useState<"online_api" | "local_cache">("online_api");
  const [errorMessage, setErrorMessage] = useState<string>("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [bookId, setBookId] = useState<string>("Yohanes");
  const [chapterText, setChapterText] = useState<string>("3");
  const [verseRef, setVerseRef] = useState<string>("16");
  const [title, setTitle] = useState<string>("");
  const [content, setContent] = useState<string>("");
  const [fieldErrors, setFieldErrors] = useState<ReadingNoteValidationErrors>({});
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [noteToDelete, setNoteToDelete] = useState<ReadingNote | null>(null);
  const [busyDeleteId, setBusyDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; message: string } | null>(
    null,
  );

  const [refreshTick, setRefreshTick] = useState<number>(0);

  const handleRefresh = useCallback(() => {
    setStatus("loading");
    setErrorMessage("");
    setRefreshTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;

    loadReadingNotesWithFallback()
      .then((result) => {
        if (!active) return;
        setNotes(result.notes);
        setSource(result.source);

        if (result.source === "local_cache" && result.error && result.notes.length === 0) {
          setStatus("error");
          setErrorMessage(result.error.message);
          return;
        }

        if (result.source === "local_cache" && result.error) {
          setFeedback({
            tone: "error",
            message: `Mode offline (${result.error.message}). Menampilkan cache lokal.`,
          });
        }

        setStatus(result.notes.length === 0 ? "empty" : "success");
      })
      .catch((err: unknown) => {
        if (!active) return;
        setStatus("error");
        setErrorMessage(
          err instanceof Error ? err.message : "Gagal memuat catatan refleksi dari server.",
        );
      });

    return () => {
      active = false;
    };
  }, [refreshTick]);

  const resetForm = useCallback(() => {
    setEditingId(null);
    setBookId("Yohanes");
    setChapterText("3");
    setVerseRef("16");
    setTitle("");
    setContent("");
    setFieldErrors({});
  }, []);

  const startEdit = useCallback((note: ReadingNote) => {
    setEditingId(note.id);
    setBookId(note.bookId);
    setChapterText(String(note.chapter));
    setVerseRef(note.verseRef);
    setTitle(note.title);
    setContent(note.content);
    setFieldErrors({});
    setFeedback(null);
  }, []);

  const handleSubmit = useCallback(async () => {
    setFeedback(null);
    const parsedChapter = Number.parseInt(chapterText.trim(), 10);
    const input = {
      bookId,
      chapter: Number.isNaN(parsedChapter) ? 0 : parsedChapter,
      verseRef,
      title,
      content,
    };

    const validation = validateReadingNoteInput(input);
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      if (editingId) {
        const updated = await updateReadingNote(editingId, input);
        setNotes((prev) => prev.map((n) => (n.id === editingId ? updated : n)));
        setSource("online_api");
        setStatus("success");
        setFeedback({ tone: "success", message: "Catatan berhasil diperbarui ke server." });
        resetForm();
      } else {
        const created = await createReadingNote(input);
        setNotes((prev) => [created, ...prev]);
        setSource("online_api");
        setStatus("success");
        setFeedback({ tone: "success", message: "Catatan baru berhasil disimpan ke server." });
        resetForm();
      }
    } catch (err: unknown) {
      setFeedback({
        tone: "error",
        message: err instanceof Error ? err.message : "Gagal menyimpan catatan ke server.",
      });
    } finally {
      setSubmitting(false);
    }
  }, [bookId, chapterText, content, editingId, resetForm, title, verseRef]);

  const confirmDelete = useCallback((note: ReadingNote) => {
    setNoteToDelete(note);
  }, []);

  const handleConfirmDelete = useCallback(async () => {
    if (!noteToDelete) return;
    const target = noteToDelete;
    setBusyDeleteId(target.id);
    setFeedback(null);
    try {
      await deleteReadingNote(target.id);
      setNotes((prev) => {
        const next = prev.filter((n) => n.id !== target.id);
        setStatus(next.length === 0 ? "empty" : "success");
        return next;
      });
      if (editingId === target.id) {
        resetForm();
      }
      setNoteToDelete(null);
      setFeedback({ tone: "success", message: "Catatan berhasil dihapus dari server." });
    } catch (err: unknown) {
      setNoteToDelete(null);
      setFeedback({
        tone: "error",
        message: err instanceof Error ? err.message : "Gagal menghapus catatan dari server.",
      });
    } finally {
      setBusyDeleteId(null);
    }
  }, [editingId, noteToDelete, resetForm]);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Kembali"
          >
            <IconBack size={22} color={colors.indigo} />
          </Pressable>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>Catatan Refleksi</Text>
            <Chip
              label={source === "online_api" ? "Online • Supabase API" : "Offline • Cache Lokal"}
              tone={source === "online_api" ? "mint" : "gold"}
              icon={
                <IconSpark
                  size={12}
                  color={source === "online_api" ? colors.mintInk : colors.goldText}
                />
              }
            />
          </View>
          <Pressable
            onPress={handleRefresh}
            style={({ pressed }) => [styles.refreshBtn, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Refresh catatan dari server"
          >
            <IconRefresh size={20} color={colors.goldText} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {feedback ? (
            <View
              style={[
                styles.feedbackBanner,
                feedback.tone === "success" ? styles.feedbackSuccess : styles.feedbackError,
              ]}
              accessibilityRole="alert"
            >
              <Text
                style={[
                  styles.feedbackText,
                  feedback.tone === "success"
                    ? styles.feedbackSuccessText
                    : styles.feedbackErrorText,
                ]}
              >
                {feedback.message}
              </Text>
            </View>
          ) : null}

          <Card tone="surface" style={styles.formCard}>
            <Text style={styles.sectionTitle}>
              {editingId ? "Edit Catatan Refleksi" : "Tulis Catatan Baru"}
            </Text>

            <View style={styles.rowInputs}>
              <View style={styles.inputHalf}>
                <Text style={styles.label}>Kitab</Text>
                <TextInput
                  value={bookId}
                  onChangeText={setBookId}
                  placeholder="Mis. Yohanes"
                  placeholderTextColor={colors.stone}
                  style={styles.input}
                  accessibilityLabel="Nama kitab"
                />
                {fieldErrors.bookId ? (
                  <Text style={styles.fieldError}>{fieldErrors.bookId}</Text>
                ) : null}
              </View>

              <View style={styles.inputQuarter}>
                <Text style={styles.label}>Pasal</Text>
                <TextInput
                  value={chapterText}
                  onChangeText={setChapterText}
                  keyboardType="number-pad"
                  placeholder="3"
                  placeholderTextColor={colors.stone}
                  style={styles.input}
                  accessibilityLabel="Nomor pasal"
                />
                {fieldErrors.chapter ? (
                  <Text style={styles.fieldError}>{fieldErrors.chapter}</Text>
                ) : null}
              </View>

              <View style={styles.inputQuarter}>
                <Text style={styles.label}>Ayat</Text>
                <TextInput
                  value={verseRef}
                  onChangeText={setVerseRef}
                  placeholder="16"
                  placeholderTextColor={colors.stone}
                  style={styles.input}
                  accessibilityLabel="Nomor ayat (opsional)"
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Judul Refleksi</Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="Apa pesan utama yang kamu dapat?"
                placeholderTextColor={colors.stone}
                style={styles.input}
                accessibilityLabel="Judul catatan refleksi"
              />
              {fieldErrors.title ? <Text style={styles.fieldError}>{fieldErrors.title}</Text> : null}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Isi Catatan</Text>
              <TextInput
                value={content}
                onChangeText={setContent}
                placeholder="Tuliskan doa atau perenunganmu hari ini..."
                placeholderTextColor={colors.stone}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                style={[styles.input, styles.textArea]}
                accessibilityLabel="Isi catatan refleksi"
              />
              {fieldErrors.content ? (
                <Text style={styles.fieldError}>{fieldErrors.content}</Text>
              ) : null}
            </View>

            <View style={styles.formActions}>
              {editingId ? (
                <View style={styles.cancelActionWrap}>
                  <Button
                    variant="secondary"
                    onPress={resetForm}
                    disabled={submitting}
                    accessibilityLabel="Batalkan edit catatan"
                  >
                    Batal
                  </Button>
                </View>
              ) : null}
              <View style={styles.submitActionWrap}>
                <Button
                  variant="primary"
                  onPress={() => void handleSubmit()}
                  disabled={submitting}
                  accessibilityLabel={editingId ? "Simpan perubahan catatan" : "Simpan catatan baru"}
                >
                  {submitting
                    ? "Menyimpan..."
                    : editingId
                      ? "Perbarui Catatan"
                      : "Simpan Catatan"}
                </Button>
              </View>
            </View>
          </Card>

          {status === "loading" ? (
            <View style={styles.centerState}>
              <ActivityIndicator size="large" color={colors.indigo} />
              <Text style={styles.loadingText}>Memuat catatan dari Supabase...</Text>
            </View>
          ) : null}

          {status === "error" ? (
            <StateMessage
              tone="error"
              title="Gagal Memuat Catatan"
              body={errorMessage}
              action={
                <Button onPress={handleRefresh} accessibilityLabel="Coba lagi memuat catatan">
                  Coba Lagi
                </Button>
              }
            />
          ) : null}

          {status === "empty" ? (
            <StateMessage
              title="Belum ada catatan refleksi"
              body="Tuliskan catatan pertamamu di atas untuk menyimpannya secara online ke Supabase."
            />
          ) : null}

          {status === "success" ? (
            <View style={styles.listSection}>
              <Text style={styles.listHeading}>Daftar Catatan ({notes.length})</Text>
              {notes.map((note) => (
                <Card key={note.id} tone="surface" style={styles.noteCard}>
                  <View style={styles.noteHeader}>
                    <Chip
                      label={
                        note.verseRef
                          ? `${note.bookId} ${note.chapter}:${note.verseRef}`
                          : `${note.bookId} ${note.chapter}`
                      }
                      tone="lavender"
                    />
                    <View style={styles.noteActions}>
                      <Pressable
                        onPress={() => startEdit(note)}
                        style={({ pressed }) => [styles.actionPill, pressed && styles.pressed]}
                        accessibilityRole="button"
                        accessibilityLabel={`Edit catatan ${note.title}`}
                      >
                        <Text style={styles.editText}>Edit</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => confirmDelete(note)}
                        disabled={busyDeleteId === note.id}
                        style={({ pressed }) => [
                          styles.actionPill,
                          styles.deletePill,
                          pressed && styles.pressed,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={`Hapus catatan ${note.title}`}
                      >
                        <Text style={styles.deleteText}>
                          {busyDeleteId === note.id ? "..." : "Hapus"}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                  <Text style={styles.noteTitle}>{note.title}</Text>
                  <Text style={styles.noteBody}>{note.content}</Text>
                </Card>
              ))}
            </View>
          ) : null}
        </ScrollView>

        <Modal
          visible={noteToDelete !== null}
          transparent
          animationType="fade"
          onRequestClose={() => {
            if (!busyDeleteId) setNoteToDelete(null);
          }}
        >
          <View style={styles.modalOverlay}>
            <Card tone="surface" style={styles.modalCard}>
              <View style={styles.modalIconWrap}>
                <IconAlert size={28} color={colors.coralInk} />
              </View>
              <Text style={styles.modalTitle}>Hapus Catatan?</Text>
              <Text style={styles.modalBody}>
                Catatan{" "}
                <Text style={styles.modalHighlight}>“{noteToDelete?.title ?? ""}”</Text> akan
                dihapus permanen dari server Supabase dan perangkat ini.
              </Text>
              <View style={styles.modalActions}>
                <View style={styles.modalBtnHalf}>
                  <Button
                    variant="secondary"
                    onPress={() => setNoteToDelete(null)}
                    disabled={busyDeleteId !== null}
                    accessibilityLabel="Batal menghapus catatan"
                  >
                    Batal
                  </Button>
                </View>
                <View style={styles.modalBtnHalf}>
                  <Pressable
                    onPress={() => void handleConfirmDelete()}
                    disabled={busyDeleteId !== null}
                    style={({ pressed }) => [
                      styles.modalDeleteBtn,
                      busyDeleteId !== null && styles.disabledBtn,
                      pressed && busyDeleteId === null && styles.pressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Ya, hapus catatan"
                  >
                    <Text style={styles.modalDeleteBtnText}>
                      {busyDeleteId !== null ? "Menghapus..." : "Ya, Hapus"}
                    </Text>
                  </Pressable>
                </View>
              </View>
            </Card>
          </View>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.ivory,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    gap: 10,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCenter: {
    flex: 1,
    minWidth: 0,
    alignItems: "flex-start",
    gap: 4,
  },
  headerTitle: {
    fontFamily: fonts.bold,
    fontSize: 18,
    color: colors.indigo,
  },
  refreshBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.goldTint,
    borderWidth: 1,
    borderColor: colors.gold,
  },
  pressed: {
    opacity: 0.75,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
    gap: 16,
  },
  feedbackBanner: {
    padding: 12,
    borderRadius: radius.md,
  },
  feedbackSuccess: {
    backgroundColor: colors.mintTint,
  },
  feedbackError: {
    backgroundColor: colors.coralTint,
  },
  feedbackText: {
    fontFamily: fonts.medium,
    fontSize: 13,
  },
  feedbackSuccessText: {
    color: colors.mintInk,
  },
  feedbackErrorText: {
    color: colors.coralInk,
  },
  formCard: {
    gap: 12,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.indigo,
  },
  rowInputs: {
    flexDirection: "row",
    gap: 8,
  },
  inputHalf: {
    flex: 2,
    gap: 4,
  },
  inputQuarter: {
    flex: 1,
    gap: 4,
  },
  inputGroup: {
    gap: 4,
  },
  label: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.inkMuted,
  },
  input: {
    backgroundColor: colors.ivory,
    borderWidth: 1,
    borderColor: colors.divider,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.indigo,
  },
  textArea: {
    minHeight: 88,
  },
  fieldError: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.error,
  },
  formActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 4,
  },
  cancelActionWrap: {
    flex: 1,
  },
  submitActionWrap: {
    flex: 2,
  },
  centerState: {
    paddingVertical: 32,
    alignItems: "center",
    gap: 10,
  },
  loadingText: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.inkMuted,
  },
  listSection: {
    gap: 12,
  },
  listHeading: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.indigo,
  },
  noteCard: {
    gap: 8,
  },
  noteHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  noteActions: {
    flexDirection: "row",
    gap: 8,
  },
  actionPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.goldTint,
    borderWidth: 1,
    borderColor: colors.gold,
  },
  deletePill: {
    backgroundColor: colors.coralTint,
    borderColor: colors.coral,
  },
  editText: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.goldText,
  },
  deleteText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.coralInk,
  },
  noteTitle: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.indigo,
  },
  noteBody: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.inkMuted,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(20, 22, 58, 0.45)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  modalCard: {
    width: "100%",
    maxWidth: 360,
    alignItems: "center",
    gap: 12,
    paddingVertical: 24,
  },
  modalIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.coralTint,
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitle: {
    fontFamily: fonts.bold,
    fontSize: 20,
    color: colors.indigo,
    textAlign: "center",
  },
  modalBody: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.inkMuted,
    textAlign: "center",
  },
  modalHighlight: {
    fontFamily: fonts.semibold,
    color: colors.indigo,
  },
  modalActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    width: "100%",
    marginTop: 6,
  },
  modalBtnHalf: {
    flex: 1,
  },
  modalDeleteBtn: {
    minHeight: 52,
    borderRadius: radius.md,
    backgroundColor: colors.coralInk,
    borderBottomWidth: 4,
    borderBottomColor: "#7C2B18",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  modalDeleteBtnText: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: "#FFFFFF",
  },
  disabledBtn: {
    opacity: 0.6,
  },
});
