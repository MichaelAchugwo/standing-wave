import { roomData } from './listening-room';

// Safe item rehearsal; chapter-six placement is still authored separately.
export const cloakRoomData = { ...roomData, id: 'cloak-room', cloak: { ...roomData.spawn } };
