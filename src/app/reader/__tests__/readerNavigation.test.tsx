import React from "react";
import { BackHandler } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

import ReaderScreen from "../[book]/[chapter]";

const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockNavigate = jest.fn();
const mockDismissAll = jest.fn();
let mockCanDismiss = true;
let mockRouteParams = { book: "kejadian", chapter: "1" };

jest.mock("../../../services/hapticService", () => ({
  triggerSuccessHaptic: jest.fn(),
}));

const mockRouter = {
  back: mockBack,
  replace: mockReplace,
  navigate: mockNavigate,
  dismissAll: mockDismissAll,
  canDismiss: () => mockCanDismiss,
};

jest.mock("expo-router", () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => mockRouteParams,
  useRouter: () => mockRouter,
}));

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock("../../../data/bibleContext", () => {
  const { placeholderBible } = jest.requireActual("../../../data/placeholderBible");
  const bible = {
    ...placeholderBible,
    translation: {
      shortName: "ILT3",
      longName: "Indonesian Literal Translation 3",
      description: "Copyright Yayasan Lentera Bangsa.",
      locale: "in",
      copyright: "Yayasan Lentera Bangsa",
    },
  };
  const getChapter = async (bookId: string, chapter: number) => {
    const book = placeholderBible.books.find((candidate: { id: string }) => candidate.id === bookId);
    return book?.chapters[chapter - 1] ?? null;
  };
  return {
    useBibleData: () => bible,
    useBible: () => ({ getChapter }),
  };
});

jest.mock("../../../data/progressContext", () => ({
  useProgress: () => ({
    completed: {},
    lastRead: null,
    openChapter: jest.fn(),
    saveScroll: jest.fn(),
    setCompleted: jest.fn(),
  }),
}));

describe("reader back navigation", () => {
  let renderer: ReactTestRenderer;
  let hardwareBackHandler: Parameters<typeof BackHandler.addEventListener>[1] | undefined;
  let removeMock: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockCanDismiss = true;
    mockRouteParams = { book: "kejadian", chapter: "1" };
    hardwareBackHandler = undefined;
    removeMock = jest.fn();
    jest.spyOn(BackHandler, "addEventListener").mockImplementation((_event, handler) => {
      hardwareBackHandler = handler;
      return { remove: removeMock };
    });
  });

  afterEach(async () => {
    if (renderer) await act(async () => renderer.unmount());
    jest.restoreAllMocks();
  });

  it("navigates back to the chapter selection page when pressing the header back button", async () => {
    await act(async () => {
      renderer = create(<ReaderScreen />);
      await Promise.resolve();
    });

    const backButton = renderer.root.findByProps({ accessibilityLabel: "Kembali" });
    act(() => {
      backButton.props.onPress();
    });

    expect(mockDismissAll).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith({
      pathname: "/chapters/[book]",
      params: { book: "kejadian" },
    });
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("replaces with the chapter selection page when the reader cannot dismiss", async () => {
    mockCanDismiss = false;
    await act(async () => {
      renderer = create(<ReaderScreen />);
      await Promise.resolve();
    });

    const backButton = renderer.root.findByProps({ accessibilityLabel: "Kembali" });
    act(() => {
      backButton.props.onPress();
    });

    expect(mockDismissAll).not.toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: "/chapters/[book]",
      params: { book: "kejadian" },
    });
  });

  it("intercepts Android hardware back and returns to the chapter selection page", async () => {
    await act(async () => {
      renderer = create(<ReaderScreen />);
      await Promise.resolve();
    });

    expect(hardwareBackHandler).toBeDefined();
    let handled: boolean | null | undefined;
    act(() => {
      handled = hardwareBackHandler?.({} as never);
    });

    expect(handled).toBe(true);
    expect(mockDismissAll).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith({
      pathname: "/chapters/[book]",
      params: { book: "kejadian" },
    });

    await act(async () => renderer.unmount());
    renderer = undefined as unknown as ReactTestRenderer;
    expect(removeMock).toHaveBeenCalledTimes(1);
  });
});
