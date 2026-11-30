import { TERRAIN_LABEL, TERRAINS, type Session, type Terrain } from '@tvc/engine';
import { View } from 'react-native';
import { Chips, P } from './ui';

/** "Onde você vai treinar hoje?" — troca entre as versões trilha, esteira e rua de um treino de trail. */
export function TerrainPicker({ session, onChange }: { session: Session; onChange: (t: Terrain) => void }) {
  if (!session.variants || session.status === 'done') return null;
  const options = TERRAINS.filter(t => session.variants![t]).map(t => [t, TERRAIN_LABEL[t]] as [Terrain, string]);
  return (
    <View style={{ marginTop: 12 }}>
      <P muted small style={{ marginBottom: 6 }}>Onde você vai treinar?</P>
      <Chips options={options} value={session.terrain ?? 'trail'} onChange={t => { if (t !== session.terrain) onChange(t); }} />
    </View>
  );
}
