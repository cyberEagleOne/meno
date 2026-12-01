import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { StyleSheet, Text } from "react-native";

import { colors } from "../../../theme/colors";
import { Button } from "../Button";

describe("Button", () => {
  let renderer: ReactTestRenderer;

  afterEach(() => {
    if (renderer) act(() => renderer.unmount());
  });

  function renderLabelColor(props: React.ComponentProps<typeof Button>) {
    act(() => {
      renderer = create(<Button {...props} />);
    });
    const textNode = renderer.root.findByType(Text);
    return StyleSheet.flatten(textNode.props.style).color;
  }

  it("uses dark indigo text on secondary buttons so labels contrast with the light surface", () => {
    expect(renderLabelColor({ variant: "secondary", children: "Acak Lagi" })).toBe(colors.indigo);
  });

  it("uses ivory text on primary buttons", () => {
    expect(renderLabelColor({ variant: "primary", children: "Mulai Membaca" })).toBe(colors.ivory);
  });

  it("uses muted ink text when disabled regardless of variant", () => {
    expect(
      renderLabelColor({ variant: "secondary", disabled: true, children: "Acak Lagi" }),
    ).toBe(colors.inkMuted);
  });
});
