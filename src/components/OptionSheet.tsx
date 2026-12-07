import React, {useMemo, useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {colors, fontSize, radius, spacing} from '../theme/theme';

export type SheetOption = {
  value: string;
  label: string;
  sublabel?: string;
  badges?: string[];
};

type Props = {
  visible: boolean;
  title: string;
  note?: string;
  options: SheetOption[];
  selectedValue: string;
  onSelect: (value: string) => void;
  onClose: () => void;
  loading?: boolean;
  onRefresh?: () => void;
  emptyMessage: string;
  searchPlaceholder?: string;
  /**
   * Optional per-row action. Used by the voice picker to play a sample
   * without selecting the voice.
   */
  trailingAction?: {
    label: string;
    onPress: (value: string) => void;
    activeValue?: string | null;
  };
};

export function OptionSheet({
  visible,
  title,
  note,
  options,
  selectedValue,
  onSelect,
  onClose,
  loading = false,
  onRefresh,
  emptyMessage,
  searchPlaceholder = 'Search',
  trailingAction,
}: Props) {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) {
      return options;
    }
    return options.filter(option => {
      const haystack = `${option.label} ${option.sublabel ?? ''} ${option.value}`.toLowerCase();
      return haystack.includes(needle);
    });
  }, [options, query]);

  const handleClose = () => {
    setQuery('');
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleClose}
      statusBarTranslucent>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={handleClose} />
        <View style={[styles.sheet, {paddingBottom: Math.max(insets.bottom, spacing.lg)}]}>
          <View style={styles.grabber} />
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <View style={styles.headerActions}>
              {onRefresh ? (
                <TouchableOpacity
                  onPress={onRefresh}
                  accessibilityRole="button"
                  accessibilityLabel="Refresh list">
                  <Text style={styles.headerButtonText}>Refresh</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                onPress={handleClose}
                accessibilityRole="button"
                accessibilityLabel="Close">
                <Text style={styles.headerButtonText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>

          {note ? <Text style={styles.note}>{note}</Text> : null}

          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={searchPlaceholder}
            placeholderTextColor={colors.textDim}
            style={styles.search}
            autoCorrect={false}
            autoCapitalize="none"
          />

          {loading ? (
            <View style={styles.state}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.stateText}>Loading from Android…</Text>
            </View>
          ) : filtered.length === 0 ? (
            <View style={styles.state}>
              <Text style={styles.stateText}>{emptyMessage}</Text>
            </View>
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={item => item.value}
              keyboardShouldPersistTaps="handled"
              style={styles.list}
              ItemSeparatorComponent={() => <View style={styles.separator} />}
              renderItem={({item}) => {
                const selected = item.value === selectedValue;
                return (
                  <View style={[styles.row, selected && styles.rowSelected]}>
                    <TouchableOpacity
                      style={styles.rowMain}
                      onPress={() => {
                        setQuery('');
                        onSelect(item.value);
                      }}
                      accessibilityRole="button"
                      accessibilityState={{selected}}>
                      <View style={styles.rowText}>
                        <Text style={styles.rowLabel} numberOfLines={2}>
                          {item.label}
                        </Text>
                        {item.sublabel ? (
                          <Text style={styles.rowSublabel} numberOfLines={1}>
                            {item.sublabel}
                          </Text>
                        ) : null}
                        {item.badges && item.badges.length > 0 ? (
                          <Text style={styles.badges} numberOfLines={2}>
                            {item.badges.join(' · ')}
                          </Text>
                        ) : null}
                      </View>
                      {selected ? <Text style={styles.check}>✓</Text> : null}
                    </TouchableOpacity>

                    {trailingAction ? (
                      <TouchableOpacity
                        style={styles.trailing}
                        onPress={() => trailingAction.onPress(item.value)}
                        accessibilityRole="button"
                        accessibilityLabel={`${trailingAction.label} ${item.label}`}>
                        {trailingAction.activeValue === item.value ? (
                          <ActivityIndicator size="small" color={colors.primary} />
                        ) : (
                          <Text style={styles.trailingText}>{trailingAction.label}</Text>
                        )}
                      </TouchableOpacity>
                    ) : null}
                  </View>
                );
              }}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    maxHeight: '86%',
    gap: spacing.md,
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: '600',
    flex: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  headerButtonText: {
    color: colors.primary,
    fontSize: fontSize.sm,
    fontWeight: '500',
  },
  note: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    lineHeight: 18,
  },
  search: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.text,
    fontSize: fontSize.md,
  },
  list: {
    maxHeight: 420,
  },
  separator: {
    height: 1,
    backgroundColor: colors.border,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowSelected: {
    backgroundColor: colors.primarySoft,
  },
  rowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowLabel: {
    color: colors.text,
    fontSize: fontSize.md,
  },
  rowSublabel: {
    color: colors.textDim,
    fontSize: fontSize.xs,
  },
  badges: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
  },
  check: {
    color: colors.primary,
    fontSize: fontSize.md,
    fontWeight: '600',
  },
  trailing: {
    minWidth: 64,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
  },
  trailingText: {
    color: colors.primary,
    fontSize: fontSize.sm,
    fontWeight: '500',
  },
  state: {
    paddingVertical: spacing.xxl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  stateText: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    textAlign: 'center',
  },
});
