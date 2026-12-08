import { useParams } from '@solidjs/router';
import OwnerWorkspace from '../../components/OwnerWorkspace';

export default function PlanDetail() {
  const params = useParams();
  return <OwnerWorkspace view="detail" planId={params.id} />;
}
