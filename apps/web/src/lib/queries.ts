import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from './api';
import type {
  BusinessInput,
  BusinessQuery,
  GeoClustersQuery,
  GeoPointsQuery,
  NearbyQuery,
} from '../types';

export function useHome() {
  return useQuery({ queryKey: ['home'], queryFn: api.getHome });
}

export function useBusinesses(params: BusinessQuery) {
  return useQuery({
    queryKey: ['businesses', params],
    queryFn: () => api.getBusinesses(params),
    placeholderData: keepPreviousData,
  });
}

export function useBusiness(idOrSlug: string | undefined) {
  return useQuery({
    queryKey: ['business', idOrSlug],
    queryFn: () => api.getBusiness(idOrSlug!),
    enabled: Boolean(idOrSlug),
  });
}

export function usePeople(q: string, page = 1) {
  return useQuery({
    queryKey: ['people', q, page],
    queryFn: () => api.getPeople({ q, page, limit: 30 }),
    placeholderData: keepPreviousData,
  });
}

export function usePerson(id: string | undefined) {
  return useQuery({
    queryKey: ['person', id],
    queryFn: () => api.getPerson(id!),
    enabled: Boolean(id),
  });
}

export function useToggleFollow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => api.toggleFollow(userId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['person'] });
      void queryClient.invalidateQueries({ queryKey: ['people'] });
      void queryClient.invalidateQueries({ queryKey: ['home'] });
      void queryClient.invalidateQueries({ queryKey: ['following-feed'] });
    },
  });
}

export function useFollowingFeed(page = 1, enabled = true) {
  return useQuery({
    queryKey: ['following-feed', page],
    queryFn: () => api.getFollowingFeed(page, 20),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useSearch(q: string) {
  return useQuery({
    queryKey: ['search', q],
    queryFn: () => api.getSearch(q),
    enabled: q.trim().length >= 2,
    placeholderData: keepPreviousData,
  });
}

export function useMeta() {
  return useQuery({ queryKey: ['meta'], queryFn: api.getMeta, staleTime: 5 * 60_000 });
}

/** Individual businesses for a viewport (used at `zoom >= 14`). */
export function useGeoPoints(params: GeoPointsQuery, enabled = true) {
  return useQuery({
    queryKey: ['geo-points', params],
    queryFn: () => api.geoPoints(params),
    enabled: enabled && Boolean(params.bbox),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
}

/** Server-side grid clusters for a viewport (used at `zoom < 14`). */
export function useGeoClusters(params: GeoClustersQuery, enabled = true) {
  return useQuery({
    queryKey: ['geo-clusters', params],
    queryFn: () => api.geoClusters(params),
    enabled: enabled && Boolean(params.bbox),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
}

export function useNearby(params: NearbyQuery | null) {
  return useQuery({
    queryKey: ['nearby', params],
    queryFn: () => api.nearby(params!),
    enabled: Boolean(params),
    staleTime: 30_000,
  });
}

export function useFavorites(enabled: boolean) {
  return useQuery({
    queryKey: ['favorites'],
    queryFn: api.getFavorites,
    enabled,
  });
}

export function useMyBusinesses(enabled: boolean) {
  return useQuery({
    queryKey: ['my-businesses'],
    queryFn: api.getMyBusinesses,
    enabled,
  });
}

export function useCreateBusiness() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: BusinessInput) => api.createBusiness(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['home'] });
      void queryClient.invalidateQueries({ queryKey: ['businesses'] });
      void queryClient.invalidateQueries({ queryKey: ['my-businesses'] });
      void queryClient.invalidateQueries({ queryKey: ['people'] });
    },
  });
}

export function useUpdateBusiness(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<BusinessInput>) => api.updateBusiness(id, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['business', id] });
      void queryClient.invalidateQueries({ queryKey: ['businesses'] });
      void queryClient.invalidateQueries({ queryKey: ['home'] });
      void queryClient.invalidateQueries({ queryKey: ['my-businesses'] });
    },
  });
}

export function useToggleFavorite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (businessId: string) => api.toggleFavorite(businessId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['business'] });
      void queryClient.invalidateQueries({ queryKey: ['favorites'] });
      void queryClient.invalidateQueries({ queryKey: ['businesses'] });
      void queryClient.invalidateQueries({ queryKey: ['home'] });
    },
  });
}

export function useUpsertReview(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { rating: number; body?: string | null }) =>
      api.upsertReview(businessId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['business', businessId] });
      void queryClient.invalidateQueries({ queryKey: ['home'] });
      void queryClient.invalidateQueries({ queryKey: ['people'] });
      void queryClient.invalidateQueries({ queryKey: ['person'] });
      void queryClient.invalidateQueries({ queryKey: ['my-businesses'] });
    },
  });
}

export function useDeleteReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reviewId: string) => api.deleteReview(reviewId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['business'] });
      void queryClient.invalidateQueries({ queryKey: ['home'] });
      void queryClient.invalidateQueries({ queryKey: ['people'] });
      void queryClient.invalidateQueries({ queryKey: ['person'] });
    },
  });
}

function invalidateBusinessMedia(
  queryClient: ReturnType<typeof useQueryClient>,
  businessId: string,
) {
  void queryClient.invalidateQueries({ queryKey: ['business', businessId] });
  void queryClient.invalidateQueries({ queryKey: ['businesses'] });
  void queryClient.invalidateQueries({ queryKey: ['home'] });
  void queryClient.invalidateQueries({ queryKey: ['favorites'] });
  void queryClient.invalidateQueries({ queryKey: ['my-businesses'] });
  void queryClient.invalidateQueries({ queryKey: ['geo-points'] });
  void queryClient.invalidateQueries({ queryKey: ['geo-clusters'] });
}

export function useUploadBusinessImage(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { dataUrl: string; caption?: string | null }) =>
      api.uploadBusinessImage(businessId, input),
    onSuccess: () => invalidateBusinessMedia(queryClient, businessId),
  });
}

export function useDeleteBusinessImage(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (imageId: string) => api.deleteBusinessImage(imageId),
    onSuccess: () => invalidateBusinessMedia(queryClient, businessId),
  });
}

export function useSetBusinessCover(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (imageId: string) => api.setBusinessCover(businessId, imageId),
    onSuccess: () => invalidateBusinessMedia(queryClient, businessId),
  });
}

export function useDebouncedValue<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
