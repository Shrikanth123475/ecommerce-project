import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Brand } from "@/constants/theme";
import { useNotifications } from "@/context/NotificationContext";

// Round bell button with an unread badge; opens the notifications list.
export function NotificationBell() {
  const router = useRouter();
  const { unread } = useNotifications();

  return (
    <Pressable
      style={({ pressed }) => [styles.button, styles.pointer, pressed && styles.pressed]}
      onPress={() => router.push("/notifications")}
      accessibilityLabel={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
    >
      <Ionicons name="notifications-outline" size={22} color="#18181B" />
      {unread > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{unread > 9 ? "9+" : unread}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, borderColor: Brand.border, alignItems: "center", justifyContent: "center", backgroundColor: "#fff" },
  pointer: { cursor: "pointer" },
  pressed: { opacity: 0.7 },
  badge: { position: "absolute", top: -3, right: -3, minWidth: 19, height: 19, borderRadius: 10, backgroundColor: Brand.error, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  badgeText: { color: "#fff", fontSize: 10, fontWeight: "800" },
});
