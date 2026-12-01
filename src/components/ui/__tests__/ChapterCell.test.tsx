import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { Text } from "react-native";

import { ChapterCell } from "../ChapterCell";

describe("ChapterCell", () => {
  let renderer: ReactTestRenderer;

  afterEach(() => {
    if (renderer) act(() => renderer.unmount());
  });

  it("shows partial verse count when chapter is not completed yet", () => {
    act(() => {
      renderer = create(
        <ChapterCell n={1} done={false} current={false} readVerses={10} totalVerses={20} onPress={jest.fn()} />,
      );
    });

    const button = renderer.root.findByProps({ accessibilityRole: "button" });
    expect(button.props.accessibilityLabel).toContain("10 dari 20 ayat dibaca");
    expect(renderer.root.findAllByType(Text).some((n) => n.props.children === "10/20")).toBe(true);
  });

  it("hides partial verse badge once chapter is marked completed", () => {
    act(() => {
      renderer = create(
        <ChapterCell n={1} done current={false} readVerses={20} totalVerses={20} onPress={jest.fn()} />,
      );
    });

    expect(renderer.root.findAllByType(Text).some((n) => n.props.children === "20/20")).toBe(false);
  });
});
