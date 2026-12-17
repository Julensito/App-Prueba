import { STATUS_LABEL, type MissionStatus } from '../../../shared/types';

export function StatusBadge({ status }: { status: MissionStatus }) {
  return <span className={'badge ' + status}>{STATUS_LABEL[status]}</span>;
}
