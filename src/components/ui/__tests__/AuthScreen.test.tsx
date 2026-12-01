import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

import { AuthScreen } from "../AuthScreen";

const mockLogin = jest.fn();
const mockSignUp = jest.fn();

jest.mock("../../../data/accountContext", () => ({
  useAccount: () => ({
    status: "ready",
    user: null,
    busy: false,
    login: mockLogin,
    signUp: mockSignUp,
    logout: jest.fn(),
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
    mockLogin.mockResolvedValue({ id: 1, name: "Cyril", email: "c@example.com", createdAt: "" });
    mockSignUp.mockResolvedValue({ id: 1, name: "Cyril", email: "c@example.com", createdAt: "" });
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
});
