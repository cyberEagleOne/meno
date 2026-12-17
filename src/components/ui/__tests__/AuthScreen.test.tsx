import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

import { AuthScreen } from "../AuthScreen";

const mockLogin = jest.fn();
const mockSignUp = jest.fn();
const mockRequestPasswordReset = jest.fn();
const mockResendConfirmation = jest.fn();
const mockCompletePasswordRecovery = jest.fn();
const mockCancelPasswordRecovery = jest.fn();
let mockPendingRecovery = false;

jest.mock("../../../data/accountContext", () => ({
  useAccount: () => ({
    status: "ready",
    user: null,
    busy: false,
    pendingRecovery: mockPendingRecovery,
    login: mockLogin,
    signUp: mockSignUp,
    logout: jest.fn(),
    requestPasswordReset: mockRequestPasswordReset,
    resendConfirmation: mockResendConfirmation,
    completePasswordRecovery: mockCompletePasswordRecovery,
    cancelPasswordRecovery: mockCancelPasswordRecovery,
    retry: jest.fn(),
  }),
}));

jest.mock("../MenoMark", () => ({
  MenoMark: () => <></>,
}));

describe("AuthScreen", () => {
  let renderer: ReactTestRenderer;

  beforeEach(() => {
    jest.clearAllMocks();
    mockPendingRecovery = false;
    mockLogin.mockResolvedValue({ id: 1, name: "Cyril", email: "c@example.com", createdAt: "" });
    mockSignUp.mockResolvedValue({ id: 1, name: "Cyril", email: "c@example.com", createdAt: "" });
    mockRequestPasswordReset.mockResolvedValue(undefined);
    mockResendConfirmation.mockResolvedValue(undefined);
    mockCompletePasswordRecovery.mockResolvedValue({
      id: 1,
      name: "Cyril",
      email: "c@example.com",
      createdAt: "",
    });
  });

  afterEach(async () => {
    if (renderer) await act(async () => renderer.unmount());
  });

  it("shows validation error on invalid login and calls login when valid", async () => {
    await act(async () => {
      renderer = create(<AuthScreen />);
    });

    await act(async () => {
      renderer.root.findByProps({ accessibilityLabel: "Masuk ke akun" }).props.onPress();
    });
    expect(renderer.root.findByProps({ accessibilityRole: "alert" })).toBeTruthy();
    expect(mockLogin).not.toHaveBeenCalled();

    act(() => {
      renderer.root.findByProps({ accessibilityLabel: "Email" }).props.onChangeText("c@example.com");
      renderer.root.findByProps({ accessibilityLabel: "Kata sandi" }).props.onChangeText("secret123");
    });

    await act(async () => {
      renderer.root.findByProps({ accessibilityLabel: "Masuk ke akun" }).props.onPress();
    });
    expect(mockLogin).toHaveBeenCalledWith({ email: "c@example.com", password: "secret123" });
  });

  it("switches to sign-up tab and submits new account", async () => {
    await act(async () => {
      renderer = create(<AuthScreen />);
    });

    act(() => {
      renderer.root.findByProps({ accessibilityLabel: "Tab Daftar" }).props.onPress();
    });

    act(() => {
      renderer.root.findByProps({ accessibilityLabel: "Nama lengkap" }).props.onChangeText("Cyril");
      renderer.root.findByProps({ accessibilityLabel: "Email" }).props.onChangeText("c@example.com");
      renderer.root.findByProps({ accessibilityLabel: "Kata sandi" }).props.onChangeText("secret123");
      renderer.root
        .findByProps({ accessibilityLabel: "Konfirmasi kata sandi" })
        .props.onChangeText("secret123");
    });

    await act(async () => {
      renderer.root.findByProps({ accessibilityLabel: "Daftar akun baru" }).props.onPress();
    });
    expect(mockSignUp).toHaveBeenCalledWith({
      name: "Cyril",
      email: "c@example.com",
      password: "secret123",
      confirmPassword: "secret123",
    });
  });

  it("submits password reset request from forgot password mode", async () => {
    await act(async () => {
      renderer = create(<AuthScreen />);
    });

    act(() => {
      renderer.root.findByProps({ accessibilityLabel: "Lupa kata sandi" }).props.onPress();
    });

    act(() => {
      renderer.root.findByProps({ accessibilityLabel: "Email" }).props.onChangeText("c@example.com");
    });

    await act(async () => {
      renderer.root
        .findByProps({ accessibilityLabel: "Kirim tautan reset kata sandi" })
        .props.onPress();
    });

    expect(mockRequestPasswordReset).toHaveBeenCalledWith("c@example.com");
    expect(renderer.root.findByProps({ accessibilityLabel: "Pesan status" })).toBeTruthy();
  });

  it("shows resend confirmation button when login fails with unconfirmed email", async () => {
    mockLogin.mockRejectedValueOnce(
      new Error("Email belum dikonfirmasi. Silakan cek kotak masuk Anda."),
    );

    await act(async () => {
      renderer = create(<AuthScreen />);
    });

    act(() => {
      renderer.root.findByProps({ accessibilityLabel: "Email" }).props.onChangeText("c@example.com");
      renderer.root.findByProps({ accessibilityLabel: "Kata sandi" }).props.onChangeText("secret123");
    });

    await act(async () => {
      renderer.root.findByProps({ accessibilityLabel: "Masuk ke akun" }).props.onPress();
    });

    const resendBtn = renderer.root.findByProps({
      accessibilityLabel: "Kirim ulang email konfirmasi",
    });
    await act(async () => {
      resendBtn.props.onPress();
    });

    expect(mockResendConfirmation).toHaveBeenCalledWith("c@example.com");
    expect(renderer.root.findByProps({ accessibilityLabel: "Pesan status" })).toBeTruthy();
  });

  it("renders new password form when pendingRecovery is active and submits new password", async () => {
    mockPendingRecovery = true;

    await act(async () => {
      renderer = create(<AuthScreen />);
    });

    act(() => {
      renderer.root.findByProps({ accessibilityLabel: "Kata sandi" }).props.onChangeText("newpass123");
      renderer.root
        .findByProps({ accessibilityLabel: "Konfirmasi kata sandi" })
        .props.onChangeText("newpass123");
    });

    await act(async () => {
      renderer.root
        .findByProps({ accessibilityLabel: "Simpan kata sandi baru" })
        .props.onPress();
    });

    expect(mockCompletePasswordRecovery).toHaveBeenCalledWith("newpass123", "newpass123");
  });
});
