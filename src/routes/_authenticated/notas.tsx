import {createFileRoute} from '@tanstack/react-router';
import {useSuspenseQuery} from '@tanstack/react-query';
import {workspaceOptions} from '@/features/workspace/queries';
import {PlannedModule} from '@/features/workspace/planned-module';
import {moduleHead} from '@/features/workspace/modules';

export const Route=createFileRoute('/_authenticated/notas')({
  head:()=>moduleHead('notas'),
  loader:({context})=>context.queryClient.ensureQueryData(workspaceOptions),
  component:Page,
});

function Page(){
  const {data}=useSuspenseQuery(workspaceOptions);
  return <PlannedModule workspace={data} moduleKey="notas"/>;
}
