import {createFileRoute} from '@tanstack/react-router';
import {useSuspenseQuery} from '@tanstack/react-query';
import {pernoitesOptions,workspaceOptions} from '@/features/workspace/queries';
import {PernoiteModule} from '@/features/workspace/pernoite-module';
import {moduleHead} from '@/features/workspace/modules';

export const Route=createFileRoute('/_authenticated/pernoite')({
  head:()=>moduleHead('pernoite'),
  loader:async({context})=>{
    const workspace=await context.queryClient.ensureQueryData(workspaceOptions);
    if(workspace.unit) await context.queryClient.ensureQueryData(pernoitesOptions);
  },
  component:Page,
});

function Page(){
  const {data}=useSuspenseQuery(workspaceOptions);
  return <PernoiteModule workspace={data}/>;
}
