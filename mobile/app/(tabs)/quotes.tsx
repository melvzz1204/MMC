import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useInfiniteQuery } from '@tanstack/react-query'
import { LEAD_STATUSES } from '@mmc/shared'
import { apiFetch, ApiError } from '@/api/client'
import type { LeadSummary, LeadsPage } from '@/api/types'
import { ScreenHeader } from '@/components/ScreenHeader'
import { LeadCard } from '@/components/LeadCard'
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
} from '@/components/ui'
import { formatNumber } from '@/lib/format'
import { leadStatusLabel } from '@/lib/leadStatus'
import { colors } from '@/theme/colors'

type QuickFilter = 'all' | 'uncontacted' | 'overdue' | 'mine' | 'website'

const QUICK_FILTERS: Array<{ key: QuickFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'uncontacted', label: 'Needs Contact' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'mine', label: 'Assigned to Me' },
  { key: 'website', label: 'From Website' },
]

export default function QuotesScreen() {
  const router = useRouter()
  const params = useLocalSearchParams<{ filter?: string }>()
  const initialFilter = (QUICK_FILTERS.some((item) => item.key === params.filter)
    ? params.filter
    : 'all') as QuickFilter

  const [quickFilter, setQuickFilter] = useState<QuickFilter>(initialFilter)
  const [statusFilter, setStatusFilter] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    if (params.filter && QUICK_FILTERS.some((item) => item.key === params.filter)) {
      setQuickFilter(params.filter as QuickFilter)
    }
  }, [params.filter])

  const filterQuery = useMemo(() => {
    const params = new URLSearchParams()
    params.set('limit', '20')
    if (search.trim()) params.set('search', search.trim())
    if (statusFilter) params.set('status', statusFilter)
    if (quickFilter === 'uncontacted') params.set('uncontacted', '1')
    if (quickFilter === 'overdue') params.set('followUp', 'overdue')
    if (quickFilter === 'mine') params.set('assigneeId', 'me')
    if (quickFilter === 'website') params.set('source', 'website')
    return params.toString()
  }, [search, statusFilter, quickFilter])

  const query = useInfiniteQuery({
    queryKey: ['mobile-leads', filterQuery],
    queryFn: ({ pageParam }) =>
      apiFetch<LeadsPage>(`/leads?${filterQuery}&page=${pageParam}`),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.pagination.page < lastPage.pagination.totalPages
        ? lastPage.pagination.page + 1
        : undefined,
  })

  const leads: LeadSummary[] = useMemo(
    () => query.data?.pages.flatMap((page) => page.items) ?? [],
    [query.data],
  )

  const onRefresh = useCallback(async () => {
    setRefreshing(true)
    try {
      await query.refetch()
    } finally {
      setRefreshing(false)
    }
  }, [query])

  const totalQuotes = query.data?.pages[0]?.pagination.total

  const header = (
    <View>
      <ScreenHeader
        title="Quote Requests"
        subtitle={
          totalQuotes !== undefined
            ? `${formatNumber(totalQuotes)} request${totalQuotes === 1 ? '' : 's'}`
            : 'Incoming requests'
        }
      />
      <View style={styles.controls}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={17} color={colors.steel} />
          <TextInput
            value={searchInput}
            onChangeText={(value) => {
              setSearchInput(value)
              if (!value) setSearch('')
            }}
            onSubmitEditing={() => setSearch(searchInput)}
            placeholder="Search name, service, or location"
            placeholderTextColor="rgba(82,99,116,0.6)"
            autoCapitalize="none"
            returnKeyType="search"
            style={styles.searchInput}
          />
          {searchInput ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              onPress={() => {
                setSearchInput('')
                setSearch('')
              }}
            >
              <Ionicons name="close-circle" size={18} color={colors.steel} />
            </Pressable>
          ) : null}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {QUICK_FILTERS.map((item) => {
            const active = quickFilter === item.key
            return (
              <Pressable
                key={item.key}
                onPress={() => setQuickFilter(item.key)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            )
          })}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          <Pressable
            onPress={() => setStatusFilter('')}
            style={[styles.statusChip, !statusFilter && styles.statusChipActive]}
          >
            <Text style={[styles.statusChipText, !statusFilter && styles.statusChipTextActive]}>
              All Statuses
            </Text>
          </Pressable>
          {LEAD_STATUSES.map((status) => {
            const active = statusFilter === status
            return (
              <Pressable
                key={status}
                onPress={() => setStatusFilter(active ? '' : status)}
                style={[styles.statusChip, active && styles.statusChipActive]}
              >
                <Text style={[styles.statusChipText, active && styles.statusChipTextActive]}>
                  {leadStatusLabel(status, status)}
                </Text>
              </Pressable>
            )
          })}
        </ScrollView>
      </View>
    </View>
  )

  return (
    <Screen>
      {query.isLoading ? (
        <>
          {header}
          <LoadingState />
        </>
      ) : query.isError ? (
        <>
          {header}
          <View style={styles.errorWrap}>
            <ErrorState
              message={
                query.error instanceof ApiError
                  ? query.error.message
                  : 'Could not load quote requests.'
              }
              onRetry={() => void query.refetch()}
            />
          </View>
        </>
      ) : (
        <FlatList
          data={leads}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <LeadCard lead={item} onPress={() => router.push(`/leads/${item.id}`)} />
          )}
          ListHeaderComponent={header}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <EmptyState title="No quote requests found" />
            </View>
          }
          ListFooterComponent={
            query.hasNextPage ? (
              <Button
                label={query.isFetchingNextPage ? 'Loading...' : 'Load more'}
                variant="outline"
                loading={query.isFetchingNextPage}
                onPress={() => void query.fetchNextPage()}
                style={{ marginBottom: 20 }}
              />
            ) : undefined
          }
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void onRefresh()}
              tintColor={colors.blue}
            />
          }
          keyboardShouldPersistTaps="handled"
        />
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  controls: { paddingHorizontal: 16, paddingBottom: 12 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 46,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, fontSize: 14, color: colors.ink, paddingVertical: 10 },
  chipRow: { gap: 7, paddingTop: 10, paddingRight: 16 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  chipActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: {
    fontSize: 10.5,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    color: colors.steel,
  },
  chipTextActive: { color: colors.white },
  statusChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: 'rgba(255,255,255,0.75)',
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  statusChipActive: { backgroundColor: colors.gold, borderColor: colors.gold },
  statusChipText: { fontSize: 11, fontWeight: '700', color: colors.steel },
  statusChipTextActive: { color: colors.ink, fontWeight: '800' },
  listContent: { paddingHorizontal: 16, paddingBottom: 28 },
  errorWrap: { paddingHorizontal: 16 },
  emptyWrap: { paddingVertical: 12 },
})
