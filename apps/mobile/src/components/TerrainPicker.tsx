import { TERRAIN_LABEL, TERRAINS, type Session, type Terrain } from '@tvc/engine';
import { View } from 'react-native';
import { Segmented, T } from './ui';

/** "Onde você vai treinar?" — troca entre as versões trilha, esteira e rua de um treino de trail. */
export function TerrainPicker({ session, onChange }: { session: Session; onChange: (t: Terrain) => void }) {
  if (!session.variants || session.status === 'done') return null;
  const options = TERRAINS.filter(t => session.variants![t]).map(t => [t, TERRAIN_LABEL[t]] as [Terrain, string]);
  return (
    <View style={{ gap: 8 }}>
      <T muted size={12}>Onde você vai treinar?</T>
      <Segmented options={options} value={session.terrain ?? 'trail'} onChange={t => { if (t !== session.terrain) onChange(t); }} />
    </View>
  );
}
