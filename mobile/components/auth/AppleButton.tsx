export interface AppleButtonProps {
  onCredential: (credential: string, name: string) => void;
  onError: (message: string) => void;
}

/** iPhone only: see AppleButton.ios.tsx */
export const appleAvailable = false;

export default function AppleButton(_props: AppleButtonProps) {
  return null;
}
