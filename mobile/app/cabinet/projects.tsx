import { useInfiniteQuery } from '@tanstack/react-query';
import React from 'react';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { get } from '@/api/client';
import { DevelopmentProject, ProjectRow } from '@/components/BusinessDashboard';
import { ArtEmpty, TabHeader } from '@/components/MockKit';
import { mock } from '@/components/Mockup';
import { ErrorState, Loader } from '@/components/ui';
import { useBusinessRole } from '@/lib/cabinet';
import { useSession } from '@/stores/session';

/** D-01: жилые комплексы застройщика. */
export default function ProjectsScreen() {
  const insets = useSafeAreaInsets();
  const { role, loading } = useBusinessRole();
  const workspaceId = useSession((state) => state.cabinet.workspaceId);
  const projects = useInfiniteQuery({
    queryKey: ['development-projects', workspaceId],
    queryFn: ({ pageParam }) => get<{ results: DevelopmentProject[]; next: string | null }>(
      '/crm/development-projects/', { cursor: pageParam },
    ),
    initialPageParam: '',
    getNextPageParam: (page) => page.next ?? undefined,
    enabled: role === 'DEVELOPER',
  });

  return (
    <View style={{ flex: 1, backgroundColor: mock.paper, paddingTop: insets.top }}>
      <TabHeader caption="Застройщик" title="Жилые комплексы" />
      {loading ? <Loader /> : role !== 'DEVELOPER' ? <ArtEmpty art="building" title="Проекты доступны в кабинете застройщика" /> :
        projects.isLoading ? <Loader /> : projects.error ? <ErrorState error={projects.error} onRetry={projects.refetch} /> :
          <FlatList data={projects.data?.pages.flatMap((page) => page.results) ?? []}
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }} keyExtractor={(item) => item.id}
            refreshing={projects.isRefetching} onRefresh={projects.refetch}
            onEndReached={() => { if (projects.hasNextPage && !projects.isFetchingNextPage) void projects.fetchNextPage(); }}
            renderItem={({ item }) => <ProjectRow project={item} />}
            ListEmptyComponent={<ArtEmpty art="building" title="Пока нет жилых комплексов" text="Добавьте ЖК в панели застройщика — он появится здесь" />} />}
    </View>
  );
}
