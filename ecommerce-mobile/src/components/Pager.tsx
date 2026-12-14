import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Brand } from "@/constants/theme";

type Props = {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
};

// Previous / page numbers / next, with a "Showing 6-10 of 28" line. Shows at most 5 page numbers.
export function Pager({ page, pageSize, total, onChange }: Props) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = Math.max(1, Math.min(page - 2, totalPages - 4));
  const numbers = Array.from({ length: Math.min(5, totalPages) }, (_, i) => start + i);
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <View style={styles.pager}>
      <Text style={styles.info}>
        Showing {from}-{to} of {total}
      </Text>
      <View style={styles.row}>
        <Pressable
          style={[styles.btn, styles.pointer, page === 1 && styles.disabled]}
          disabled={page === 1}
          onPress={() => onChange(page - 1)}
          accessibilityLabel="Previous page"
        >
          <Ionicons name="chevron-back" size={18} color="#18181B" />
        </Pressable>
        {numbers.map((n) => (
          <Pressable
            key={n}
            style={[styles.btn, styles.pointer, n === page && styles.btnActive]}
            onPress={() => onChange(n)}
            accessibilityLabel={`Page ${n}`}
          >
            <Text style={[styles.text, n === page && styles.textActive]}>{n}</Text>
          </Pressable>
        ))}
        <Pressable
          style={[styles.btn, styles.pointer, page === totalPages && styles.disabled]}
          disabled={page === totalPages}
          onPress={() => onChange(page + 1)}
          accessibilityLabel="Next page"
        >
          <Ionicons name="chevron-forward" size={18} color="#18181B" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pager: { alignItems: "center", gap: 10, paddingTop: 6, paddingBottom: 8 },
  info: { fontSize: 13, color: "#71717A", fontWeight: "600" },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  pointer: { cursor: "pointer" },
  btn: { minWidth: 40, height: 40, borderRadius: 20, paddingHorizontal: 8, alignItems: "center", justifyContent: "center", backgroundColor: Brand.surface },
  btnActive: { backgroundColor: Brand.primary },
  text: { fontSize: 14, fontWeight: "700", color: "#3F3F46" },
  textActive: { color: "#fff" },
  disabled: { opacity: 0.6 },
});
