import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { Text } from "react-native";

import { VerseRow } from "../VerseRow";

describe("VerseRow", () => {
  let renderer: ReactTestRenderer;

  afterEach(() => {
    if (renderer) act(() => renderer.unmount());
  });

  const verse = { number: 3, text: "Berfirmanlah Allah: Jadilah terang." };

  it("renders pressable verse and triggers onPress when tapped", () => {
    const onPress = jest.fn();
    act(() => {
      renderer = create(<VerseRow verse={verse} onPress={onPress} />);
    });

    const button = renderer.root.findByProps({ accessibilityRole: "button" });
    expect(button.props.accessibilityState).toEqual({ selected: false });
    expect(renderer.root.findAllByType(Text).some((n) => n.props.children === "Dibaca")).toBe(
      false,
    );

    act(() => {
      button.props.onPress();
    });
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("shows highlight badge and selected state when highlighted", () => {
    act(() => {
      renderer = create(<VerseRow verse={verse} highlighted onPress={jest.fn()} />);
    });

    const button = renderer.root.findByProps({ accessibilityRole: "button" });
    expect(button.props.accessibilityState).toEqual({ selected: true });
    expect(button.props.accessibilityLabel).toContain("sudah dibaca");
    expect(renderer.root.findAllByType(Text).some((n) => n.props.children === "Dibaca")).toBe(
      true,
    );
  });

  it("shows favorite badge and triggers onToggleFavorite when star is tapped", () => {
    const onToggleFavorite = jest.fn();
    act(() => {
      renderer = create(
        <VerseRow
          verse={verse}
          favorited
          onPress={jest.fn()}
          onToggleFavorite={onToggleFavorite}
        />,
      );
    });

    expect(renderer.root.findAllByType(Text).some((n) => n.props.children === "★ Favorit")).toBe(
      true,
    );
    const starBtn = renderer.root.findByProps({
      accessibilityLabel: "Hapus ayat 3 dari favorit",
    });
    act(() => {
      starBtn.props.onPress();
    });
    expect(onToggleFavorite).toHaveBeenCalledTimes(1);
  });
});
