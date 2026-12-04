import {createFileRoute} from '@tanstack/react-router';
import {useSuspenseQuery} from '@tanstack/react-query';
import {workspaceOptions} from '@/features/workspace/queries';
import {DocumentsList} from '@/features/workspace/documents-list';
import {moduleHead} from '@/features/workspace/modules';

export const Route=createFileRoute('/_authenticated/agenda')({head:()=>moduleHead('agenda'),loader:({context})=>context.queryClient.ensureQueryData(workspaceOptions),component:Page});
function Page(){const {data}=useSuspenseQuery(workspaceOptions);return <DocumentsList workspace={data} agenda/>}
