export const samples: Readonly<{ id_front: string; id_back: string }>;
export function registration(
  url: string | undefined,
  email: string,
  pressSend?: () => Promise<void>,
): Promise<{ otp: string; id_front: string; id_back: string }>;
