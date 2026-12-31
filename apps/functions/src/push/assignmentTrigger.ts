import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { createNewAssignmentDeps } from './assignmentDeps';
import { announceAssignment } from './newAssignment';

const deps = createNewAssignmentDeps();

// Sem retry, como o aviso de repertório novo: se falhar, a indicação na aba Escala continua lá.
export const onAssignmentCreated = onDocumentCreated(
  {
    document: 'ministries/{ministryId}/schedules/{scheduleId}/assignments/{assignmentId}',
    region: 'southamerica-east1',
    retry: false,
  },
  (event) => announceAssignment(deps, event.id, event.params.ministryId, event.data?.data()),
);
