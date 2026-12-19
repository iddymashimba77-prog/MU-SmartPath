import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { libraryApi } from '../services/libraryApi'
import type { ListParams } from '../types'

export const libKeys = {
  all: ['library'] as const,
  categories: () => ['library','categories'] as const,
  myCourses: () => ['library','my-courses'] as const,
  materials: (p?: ListParams) => ['library','materials',p] as const,
  myLibrary: (p?: ListParams) => ['library','my-library',p] as const,
  material: (id?: number) => ['library','material',id] as const,
}
function useInv() { const qc = useQueryClient(); return () => { void qc.invalidateQueries({queryKey: libKeys.all}); void qc.invalidateQueries({queryKey:['dashboards']}); void qc.invalidateQueries({queryKey:['notifications']}) } }

export function useLibraryCategories() { return useQuery({ queryKey: libKeys.categories(), queryFn: () => libraryApi.listCategories() }) }
export function useMyLibraryCourses() { return useQuery({ queryKey: libKeys.myCourses(), queryFn: () => libraryApi.myCourses() }) }
export function useLibraryMaterials(params?: ListParams, enabled=true) { return useQuery({ queryKey: libKeys.materials(params), queryFn: () => libraryApi.listMaterials(params), enabled }) }
export function useMyLibrary(params?: ListParams, enabled=true) { return useQuery({ queryKey: libKeys.myLibrary(params), queryFn: () => libraryApi.myLibrary(params), enabled }) }
export function useLibraryMaterial(id: number | null) { return useQuery({ queryKey: libKeys.material(id ?? undefined), queryFn: () => libraryApi.getMaterial(id as number), enabled: id !== null }) }

export function useCreateMaterial() { const inv = useInv(); return useMutation({ mutationFn: libraryApi.createMaterial, onSuccess: inv }) }
export function useUpdateMaterial() { const inv = useInv(); return useMutation({ mutationFn: ({id,payload}:{id:number;payload:Record<string,unknown>}) => libraryApi.updateMaterial(id,payload), onSuccess: inv }) }
export function useDeleteMaterial() { const inv = useInv(); return useMutation({ mutationFn: (id:number) => libraryApi.deleteMaterial(id), onSuccess: inv }) }
export function useUploadAttachment() { const inv = useInv(); return useMutation({ mutationFn: ({id,file}:{id:number;file:File}) => libraryApi.uploadAttachment(id,file), onSuccess: inv }) }
export function useSubmitMaterial() { const inv = useInv(); return useMutation({ mutationFn: (id:number) => libraryApi.submit(id), onSuccess: inv }) }
export function useReviewMaterial() { const inv = useInv(); return useMutation({ mutationFn: ({id,approve,reason}:{id:number;approve:boolean;reason?:string}) => libraryApi.review(id,approve,reason), onSuccess: inv }) }
export function usePublishMaterial() { const inv = useInv(); return useMutation({ mutationFn: (id:number) => libraryApi.publish(id), onSuccess: inv }) }
export function useUnpublishMaterial() { const inv = useInv(); return useMutation({ mutationFn: (id:number) => libraryApi.unpublish(id), onSuccess: inv }) }
export function useArchiveMaterial() { const inv = useInv(); return useMutation({ mutationFn: (id:number) => libraryApi.archive(id), onSuccess: inv }) }
