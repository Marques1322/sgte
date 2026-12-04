import { queryOptions } from '@tanstack/react-query';
import { getWorkspace } from './workspace.functions';
import { getFichaDisciplinar } from './ficha.functions';
export const workspaceOptions = queryOptions({queryKey:['workspace'],queryFn:()=>getWorkspace(),staleTime:30_000});
export const fichaDisciplinarOptions = queryOptions({queryKey:['ficha-disciplinar'],queryFn:()=>getFichaDisciplinar(),staleTime:30_000});
export type Workspace = Awaited<ReturnType<typeof getWorkspace>>;
