import {createFileRoute} from '@tanstack/react-router';
import {useSuspenseQuery} from '@tanstack/react-query';
import {aditamentosOptions,workspaceOptions} from '@/features/workspace/queries';
import {AditamentoModule} from '@/features/workspace/aditamento-module';
import {moduleHead} from '@/features/workspace/modules';

export const Route=createFileRoute('/_authenticated/aditamento')({
  head:()=>moduleHead('aditamento'),
  loader:async({context})=>{
    const workspace=await context.queryClient.ensureQueryData(workspaceOptions);
    if(workspace.unit) await context.queryClient.ensureQueryData(aditamentosOptions);
  },
  component:Page,
});

function Page(){
  const {data}=useSuspenseQuery(workspaceOptions);
  return <AditamentoModule workspace={data}/>;
}
