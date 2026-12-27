import * as Apple from 'expo-apple-authentication';
import { BorderRadius } from '../../constants/theme';
import type { AppleButtonProps } from './AppleButton';

export const appleAvailable = true;

/** Apple's own button, as its rules ask. */
export default function AppleButton({ onCredential, onError }: AppleButtonProps) {
  const press = async () => {
    try {
      const res = await Apple.signInAsync({
        requestedScopes: [
          Apple.AppleAuthenticationScope.FULL_NAME,
          Apple.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!res.identityToken) throw new Error('No identity token');
      // Apple gives the name the first time only
      const name = [res.fullName?.givenName, res.fullName?.familyName].filter(Boolean).join(' ');
      onCredential(res.identityToken, name);
    } catch (err) {
      if ((err as { code?: string }).code === 'ERR_REQUEST_CANCELED') return;
      onError('Apple sign-in did not work. Please try again.');
    }
  };

  return (
    <Apple.AppleAuthenticationButton
      buttonType={Apple.AppleAuthenticationButtonType.CONTINUE}
      buttonStyle={Apple.AppleAuthenticationButtonStyle.BLACK}
      cornerRadius={BorderRadius.md}
      style={{ height: 48 }}
      onPress={press}
    />
  );
}
