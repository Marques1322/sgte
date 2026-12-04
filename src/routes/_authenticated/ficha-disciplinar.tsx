import {createFileRoute} from '@tanstack/react-router';
import {useSuspenseQuery} from '@tanstack/react-query';
import {fichaDisciplinarOptions,workspaceOptions} from '@/features/workspace/queries';
import {FichaDisciplinarModule} from '@/features/workspace/ficha-disciplinar-module';
import {moduleHead} from '@/features/workspace/modules';

export const Route=createFileRoute('/_authenticated/ficha-disciplinar')({
  head:()=>moduleHead('ficha-disciplinar'),
  loader:async({context})=>{
    const workspace=await context.queryClient.ensureQueryData(workspaceOptions);
    if(workspace.unit) await context.queryClient.ensureQueryData(fichaDisciplinarOptions);
  },
  component:Page,
});

function Page(){
  const {data}=useSuspenseQuery(workspaceOptions);
  return <FichaDisciplinarModule workspace={data}/>;
}
