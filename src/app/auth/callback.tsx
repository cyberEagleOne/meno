import { Redirect } from "expo-router";

/** Handles `meno://auth/callback` deep links by returning to the root tabs once auth completes. */
export default function AuthCallbackRoute() {
  return <Redirect href="/(tabs)" />;
}
