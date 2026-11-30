import { Alert, Platform } from 'react-native';

/** Aviso simples que funciona no celular e no navegador (Alert.alert não aparece no react-native-web). */
export function notify(title: string, message?: string) {
  if (Platform.OS === 'web') window.alert(message ? `${title}\n\n${message}` : title);
  else Alert.alert(title, message);
}

/** Pede confirmação antes de uma ação; chama onConfirm se o usuário aceitar. */
export function confirmAction(title: string, message: string, confirmLabel: string, onConfirm: () => void) {
  if (Platform.OS === 'web') { if (window.confirm(`${title}\n\n${message}`)) onConfirm(); return; }
  Alert.alert(title, message, [{ text: 'Cancelar', style: 'cancel' }, { text: confirmLabel, style: 'destructive', onPress: onConfirm }]);
}
