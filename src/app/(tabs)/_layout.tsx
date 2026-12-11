import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { Image } from "expo-image";
import { Tabs } from "expo-router";
import type { BottomTabBarButtonProps } from "expo-router/js-tabs";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { getMediaUrl } from "../../config/api";
import { useAuth } from "../../context/AuthContext";

function TabIcon({
  icon,
  altIcon,
  focused,
}: {
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  altIcon?: keyof typeof Ionicons.glyphMap;
  focused: boolean;
}) {
  return (
    <View style={[styles.iconContainer, focused && styles.iconContainerActive]}>
      {altIcon ?
        <Ionicons
          name={altIcon}
          size={26}
          color="#000000"
        />
        :
        <MaterialCommunityIcons
          name={icon ?? 'chat-question'}
          size={26}
          color="#000000"
        />
      }

    </View>
  );
}

function ProfileIcon({ focused }: { focused: boolean }) {
  const { user } = useAuth();
  const avatarUrl = getMediaUrl(user?.image);

  const initials = (user?.name || "MR")
    .split(" ")
    .map((n: string) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <View
      style={[
        styles.profileAvatarRing,
        focused && styles.profileAvatarRingActive,
      ]}
    >
      {avatarUrl ? (
        <Image
          source={{ uri: avatarUrl }}
          style={styles.profileAvatarImage}
          contentFit="cover"
        />
      ) : (
        <View style={styles.profileAvatarPlaceholder}>
          <Text style={styles.profileAvatarInitials}>{initials}</Text>
        </View>
      )}
    </View>
  );
}

function NoRippleTabButton(props: BottomTabBarButtonProps) {
  const {
    children,
    style,
    onPress,
    onLongPress,
    accessibilityLabel,
    accessibilityState,
    testID,
  } = props;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? props["aria-label"]}
      accessibilityState={
        accessibilityState ?? { selected: props["aria-selected"] }
      }
      testID={testID}
      onPress={onPress}
      onLongPress={onLongPress}
      android_ripple={undefined}
      style={style}
    >
      {children}
    </Pressable>
  );
}

export default function TabLayout() {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.rootContainer}>
      <Tabs
        initialRouteName="orders"
        screenOptions={{
          headerShown: false,
          tabBarShowLabel: false,
          tabBarStyle: [
            styles.tabBar,
            { height: 64 + insets.bottom, paddingBottom: insets.bottom || 8 },
          ],
          tabBarItemStyle: { alignItems: "center", justifyContent: "center" },
          tabBarIconStyle: { width: 48, height: 38 },
          tabBarHideOnKeyboard: true,
          tabBarButton: NoRippleTabButton,
          lazy: false,
        }}
      >
        {/* 1. ORDERS */}
        <Tabs.Screen
          name="orders"
          options={{
            title: "Orders",
            tabBarIcon: ({ focused }) => (
              <TabIcon icon="history" focused={focused} />
            ),
          }}
        />

        {/* 2. STOCKISTS */}
        <Tabs.Screen
          name="stockists"
          options={{
            title: "Stockists",
            tabBarIcon: ({ focused }) => (
              <TabIcon icon="package-variant-closed" focused={focused} />
            ),
          }}
        />

        {/* 3. PRODUCTS */}
        <Tabs.Screen
          name="products"
          options={{
            title: "Products",
            tabBarIcon: ({ focused }) => (
              <TabIcon icon="pill" focused={focused} />
            ),
          }}
        />

        {/* 4. MESSAGING */}
        <Tabs.Screen
          name="messaging"
          options={{
            title: "Messaging",
            tabBarIcon: ({ focused }) => (
              <TabIcon altIcon="chatbubble-outline" focused={focused} />
            ),
          }}
        />

        {/* 5. PROFILE */}
        <Tabs.Screen
          name="profile"
          options={{
            title: "Profile",
            tabBarIcon: ({ focused }) => <ProfileIcon focused={focused} />,
          }}
        />

        {/* HIDDEN AUXILIARY ROUTES */}
        <Tabs.Screen
          name="requests"
          options={{
            href: null,
          }}
        />

        <Tabs.Screen
          name="home"
          options={{
            href: null,
          }}
        />
      </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  tabBar: {
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
    paddingTop: 8,
    elevation: 0,
    shadowOpacity: 0,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  iconContainerActive: {
    backgroundColor: "#BFDBFE",
  },
  /* Profile avatar tab button */
  profileAvatarRing: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  profileAvatarRingActive: {
    borderColor: "#2563EB",
  },
  profileAvatarImage: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  profileAvatarPlaceholder: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
  },
  profileAvatarInitials: {
    fontSize: 13,
    fontWeight: "500",
    color: "#FFFFFF",
  },
});
