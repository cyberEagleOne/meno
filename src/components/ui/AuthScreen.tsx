import { useEffect, useRef, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAccount } from "../../data/accountContext";
import {
  validateEmailInput,
  validateLoginInput,
  validateNewPasswordInput,
  validateSignUpInput,
} from "../../domain/account";
import { colors, fonts, radius, space } from "../../theme/colors";
import { Button } from "./Button";
import { Card } from "./Card";
import { MenoMark } from "./MenoMark";

type AuthMode = "login" | "signup" | "forgot";

export function AuthScreen() {
  const {
    busy,
    pendingRecovery,
    login,
    signUp,
    requestPasswordReset,
    resendConfirmation,
    completePasswordRecovery,
    cancelPasswordRecovery,
  } = useAccount();
  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [canResendConfirmation, setCanResendConfirmation] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    if (Platform.OS === "web") return;
    const showSub = Keyboard.addListener("keyboardDidShow", (event) => {
      setKeyboardHeight(event.endCoordinates?.height ?? 280);
    });
    const hideSub = Keyboard.addListener("keyboardDidHide", () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const scrollToEndSoon = () => {
    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 100);
  };

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setNotice(null);
    setCanResendConfirmation(false);
    if (pendingRecovery) {
      cancelPasswordRecovery();
    }
  };

  const handleResendConfirmation = async () => {
    setError(null);
    setNotice(null);
    const check = validateEmailInput(email);
    if (!check.valid) {
      setError(check.error ?? "Masukkan alamat email yang valid.");
      return;
    }
    try {
      await resendConfirmation(email);
      setCanResendConfirmation(false);
      setNotice("Email konfirmasi telah dikirim ulang. Silakan cek kotak masuk Anda.");
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Gagal mengirim ulang email konfirmasi.",
      );
    }
  };

  const handleSubmit = async () => {
    setError(null);
    setNotice(null);
    setCanResendConfirmation(false);

    if (pendingRecovery) {
      const check = validateNewPasswordInput(password, confirmPassword);
      if (!check.valid) {
        setError(check.error ?? "Kata sandi baru belum valid.");
        return;
      }
      try {
        await completePasswordRecovery(password, confirmPassword);
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : "Gagal menyimpan kata sandi baru.",
        );
      }
      return;
    }

    if (mode === "forgot") {
      const check = validateEmailInput(email);
      if (!check.valid) {
        setError(check.error ?? "Masukkan alamat email yang valid.");
        return;
      }
      try {
        await requestPasswordReset(email);
        setNotice("Tautan atur ulang kata sandi telah dikirim ke email Anda.");
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : "Gagal mengirim tautan reset kata sandi.",
        );
      }
      return;
    }

    if (mode === "signup") {
      const check = validateSignUpInput({ name, email, password, confirmPassword });
      if (!check.valid) {
        setError(check.error ?? "Data pendaftaran belum valid.");
        return;
      }
      try {
        await signUp({ name, email, password, confirmPassword });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Pendaftaran gagal. Coba lagi.";
        if (msg.toLowerCase().includes("konfirmasi")) {
          setNotice(msg);
          setCanResendConfirmation(true);
        } else {
          setError(msg);
        }
      }
      return;
    }

    const check = validateLoginInput({ email, password });
    if (!check.valid) {
      setError(check.error ?? "Data masuk belum valid.");
      return;
    }
    try {
      await login({ email, password });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal masuk. Coba lagi.";
      setError(msg);
      if (msg.toLowerCase().includes("konfirmasi")) {
        setCanResendConfirmation(true);
      }
    }
  };

  const isSignUp = !pendingRecovery && mode === "signup";
  const isForgot = !pendingRecovery && mode === "forgot";

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[
            styles.content,
            keyboardHeight > 0 && { paddingBottom: space.xxl + keyboardHeight },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.hero}>
            <View style={styles.logoWrap}>
              <MenoMark size={76} />
            </View>
            <Text style={styles.brand}>Meno</Text>
            <Text style={styles.subtitle}>
              {pendingRecovery
                ? "Masukkan kata sandi baru untuk akun Meno Anda."
                : isForgot
                  ? "Masukkan email terdaftar untuk menerima tautan atur ulang kata sandi."
                  : isSignUp
                    ? "Buat akun untuk mulai mencatat perjalanan bacaanmu."
                    : "Masuk untuk melanjutkan bacaan Kitab Suci harianmu."}
            </Text>
          </View>

          <View style={styles.tabs} accessibilityRole="tablist">
            <Pressable
              onPress={() => switchMode("login")}
              accessibilityRole="tab"
              accessibilityState={{ selected: !isSignUp }}
              accessibilityLabel="Tab Masuk"
              style={[styles.tab, !isSignUp && styles.tabActive]}
            >
              <Text style={[styles.tabText, !isSignUp && styles.tabTextActive]}>Masuk</Text>
            </Pressable>
            <Pressable
              onPress={() => switchMode("signup")}
              accessibilityRole="tab"
              accessibilityState={{ selected: isSignUp }}
              accessibilityLabel="Tab Daftar"
              style={[styles.tab, isSignUp && styles.tabActive]}
            >
              <Text style={[styles.tabText, isSignUp && styles.tabTextActive]}>Daftar</Text>
            </Pressable>
          </View>

          <Card tone="surface" style={styles.card}>
            {isSignUp ? (
              <View style={styles.field}>
                <Text style={styles.label}>NAMA LENGKAP</Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="Contoh: Cyril"
                  placeholderTextColor={colors.stone}
                  autoCapitalize="words"
                  autoComplete="name"
                  accessibilityLabel="Nama lengkap"
                  style={styles.input}
                />
              </View>
            ) : null}

            {!pendingRecovery ? (
              <View style={styles.field}>
                <Text style={styles.label}>EMAIL</Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="nama@contoh.com"
                  placeholderTextColor={colors.stone}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  accessibilityLabel="Email"
                  style={styles.input}
                />
              </View>
            ) : null}

            {!isForgot ? (
              <View style={styles.field}>
                <View style={styles.labelRow}>
                  <Text style={styles.label}>
                    {pendingRecovery ? "KATA SANDI BARU" : "KATA SANDI"}
                  </Text>
                  <Pressable
                    onPress={() => setShowPassword((prev) => !prev)}
                    accessibilityRole="button"
                    accessibilityLabel={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  >
                    <Text style={styles.toggleText}>
                      {showPassword ? "Sembunyikan" : "Tampilkan"}
                    </Text>
                  </Pressable>
                </View>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  onFocus={scrollToEndSoon}
                  placeholder={isSignUp || pendingRecovery ? "Minimal 6 karakter" : "Masukkan kata sandi"}
                  placeholderTextColor={colors.stone}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType={isSignUp || pendingRecovery ? "next" : "done"}
                  onSubmitEditing={() => {
                    if (!isSignUp && !pendingRecovery) void handleSubmit();
                  }}
                  accessibilityLabel="Kata sandi"
                  style={styles.input}
                />
                {!isSignUp && !pendingRecovery ? (
                  <Pressable
                    onPress={() => switchMode("forgot")}
                    accessibilityRole="button"
                    accessibilityLabel="Lupa kata sandi"
                    style={styles.forgotLinkWrap}
                  >
                    <Text style={styles.toggleText}>Lupa kata sandi?</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {isSignUp || pendingRecovery ? (
              <View style={styles.field}>
                <Text style={styles.label}>
                  {pendingRecovery ? "KONFIRMASI KATA SANDI BARU" : "KONFIRMASI KATA SANDI"}
                </Text>
                <TextInput
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  onFocus={scrollToEndSoon}
                  placeholder="Ulangi kata sandi"
                  placeholderTextColor={colors.stone}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="done"
                  onSubmitEditing={() => void handleSubmit()}
                  accessibilityLabel="Konfirmasi kata sandi"
                  style={styles.input}
                />
              </View>
            ) : null}

            {notice ? (
              <View
                style={styles.noticeBox}
                accessibilityLiveRegion="polite"
                accessibilityLabel="Pesan status"
              >
                <Text style={styles.noticeText}>{notice}</Text>
              </View>
            ) : null}

            {error ? (
              <View style={styles.errorBox} accessibilityRole="alert">
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {canResendConfirmation ? (
              <Pressable
                onPress={() => void handleResendConfirmation()}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel="Kirim ulang email konfirmasi"
                style={styles.resendWrap}
              >
                <Text style={styles.footerLink}>Kirim ulang email konfirmasi</Text>
              </Pressable>
            ) : null}

            <Button
              variant="gold"
              disabled={busy}
              onPress={() => void handleSubmit()}
              accessibilityLabel={
                pendingRecovery
                  ? "Simpan kata sandi baru"
                  : isForgot
                    ? "Kirim tautan reset kata sandi"
                    : isSignUp
                      ? "Daftar akun baru"
                      : "Masuk ke akun"
              }
            >
              {busy
                ? "Memproses..."
                : pendingRecovery
                  ? "Simpan Kata Sandi Baru"
                  : isForgot
                    ? "Kirim Tautan Reset"
                    : isSignUp
                      ? "Buat Akun"
                      : "Masuk"}
            </Button>
          </Card>

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>
              {pendingRecovery
                ? "Batal atur ulang?"
                : isForgot
                  ? "Sudah ingat kata sandi?"
                  : isSignUp
                    ? "Sudah punya akun?"
                    : "Belum punya akun?"}
            </Text>
            <Pressable
              onPress={() => switchMode(pendingRecovery || isForgot || isSignUp ? "login" : "signup")}
              accessibilityRole="button"
              accessibilityLabel={
                pendingRecovery || isForgot || isSignUp
                  ? "Pindah ke halaman Masuk"
                  : "Pindah ke halaman Daftar"
              }
            >
              <Text style={styles.footerLink}>
                {pendingRecovery || isForgot || isSignUp ? "Masuk di sini" : "Daftar sekarang"}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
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
  content: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: space.xl,
    paddingVertical: space.xxl,
    gap: space.lg,
  },
  hero: {
    alignItems: "center",
    gap: space.xs,
  },
  logoWrap: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: colors.goldTint,
    borderWidth: 2,
    borderColor: colors.gold,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: space.xs,
  },
  brand: {
    fontFamily: fonts.extrabold,
    fontSize: 32,
    lineHeight: 38,
    color: colors.indigo,
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.inkMuted,
    textAlign: "center",
    maxWidth: 300,
  },
  tabs: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.divider,
    padding: 4,
    gap: 4,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radius.md - 4,
    alignItems: "center",
  },
  tabActive: {
    backgroundColor: colors.indigo,
  },
  tabText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.inkMuted,
  },
  tabTextActive: {
    color: colors.ivory,
  },
  card: {
    gap: space.md,
  },
  field: {
    gap: 6,
  },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  label: {
    fontFamily: fonts.extrabold,
    fontSize: 11,
    letterSpacing: 1,
    color: colors.inkMuted,
  },
  toggleText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.goldText,
  },
  input: {
    minHeight: 48,
    backgroundColor: colors.ivory,
    borderWidth: 1.5,
    borderColor: colors.divider,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.indigo,
  },
  errorBox: {
    backgroundColor: colors.coralTint,
    borderRadius: radius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.coral,
  },
  errorText: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    lineHeight: 18,
    color: colors.coralInk,
    textAlign: "center",
  },
  noticeBox: {
    backgroundColor: colors.mintTint,
    borderRadius: radius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.mint,
  },
  noticeText: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    lineHeight: 18,
    color: colors.mintInk,
    textAlign: "center",
  },
  forgotLinkWrap: {
    alignSelf: "flex-end",
    paddingTop: 2,
  },
  resendWrap: {
    alignSelf: "center",
    paddingVertical: 2,
  },
  footerRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
  },
  footerText: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.inkMuted,
  },
  footerLink: {
    fontFamily: fonts.extrabold,
    fontSize: 14,
    color: colors.indigo,
    textDecorationLine: "underline",
  },
});
