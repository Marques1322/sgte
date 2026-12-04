import {createFileRoute} from '@tanstack/react-router';
import {useSuspenseQuery} from '@tanstack/react-query';
import {workspaceOptions} from '@/features/workspace/queries';
import {Dashboard} from '@/features/workspace/dashboard';
import {SetupUnit} from '@/features/workspace/setup-unit';
import {moduleHead} from '@/features/workspace/modules';
export const Route=createFileRoute('/_authenticated/dashboard')({head:()=>moduleHead('dashboard'),loader:({context})=>context.queryClient.ensureQueryData(workspaceOptions),component:Page});
function Page(){const {data}=useSuspenseQuery(workspaceOptions);return data.unit?<Dashboard workspace={data}/>:<SetupUnit workspace={data}/>;}
