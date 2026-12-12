import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import {
  getUnreadBadgeCount,
  notificationService,
  setUnreadBadgeCount,
  subscribeUnreadBadge,
} from "../services/notificationService";
import { StockyLogo } from "./StockyLogo";

export function TopBar() {
  const [unread, setUnread] = useState(getUnreadBadgeCount());

  useEffect(() => subscribeUnreadBadge(setUnread), []);

  useFocusEffect(
    useCallback(() => {
      notificationService
        .getUnreadCount()
        .then(setUnreadBadgeCount)
        .catch(() => {});
    }, [])
  );

  return (
    <View style={styles.topBar}>
      <View style={styles.logoCenterContainer} pointerEvents="none">
        <StockyLogo height={26} />
      </View>
      <Pressable
        style={styles.bellButton}
        onPress={() => router.push("/notifications")}
        accessibilityLabel="Notifications"
        hitSlop={8}
      >
        <MaterialCommunityIcons name="bell-outline" size={24} color="#000000" />
        {unread > 0 && <View style={styles.dot} />}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    position: "relative",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 2,
    minHeight: 40,
  },
  logoCenterContainer: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    justifyContent: "center",
    alignItems: "center",
  },
  bellButton: {
    padding: 6,
    position: "relative",
  },
  dot: {
    position: "absolute",
    top: 5,
    right: 5,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#EF4444",
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
  },
});
