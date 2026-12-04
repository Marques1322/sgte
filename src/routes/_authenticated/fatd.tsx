import {createFileRoute} from '@tanstack/react-router';
import {useSuspenseQuery} from '@tanstack/react-query';
import {FatdModule} from '@/features/workspace/fatd-module';
import {workspaceOptions} from '@/features/workspace/queries';
import {moduleHead} from '@/features/workspace/modules';

export const Route=createFileRoute('/_authenticated/fatd')({
  head:()=>moduleHead('fatd'),
  loader:({context})=>context.queryClient.ensureQueryData(workspaceOptions),
  component:Page,
});

function Page(){
  const {data}=useSuspenseQuery(workspaceOptions);
  return <FatdModule workspace={data}/>;
}
