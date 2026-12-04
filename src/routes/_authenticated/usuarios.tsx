import {createFileRoute} from '@tanstack/react-router';
import {useSuspenseQuery} from '@tanstack/react-query';
import {workspaceOptions} from '@/features/workspace/queries';
import {UsersPage} from '@/features/workspace/users-page';
import {moduleHead} from '@/features/workspace/modules';

export const Route=createFileRoute('/_authenticated/usuarios')({head:()=>moduleHead('usuarios'),loader:({context})=>context.queryClient.ensureQueryData(workspaceOptions),component:Page});
function Page(){const {data}=useSuspenseQuery(workspaceOptions);return <UsersPage workspace={data}/>}
