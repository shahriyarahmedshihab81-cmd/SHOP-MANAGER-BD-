import { getApps, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth } from './firebase';

const PROVISIONER_APP_NAME = 'staffProvisioner';

function getProvisionerAuth() {
  const existing = getApps().find((a) => a.name === PROVISIONER_APP_NAME);
  const secApp = existing || initializeApp(firebaseConfig, PROVISIONER_APP_NAME);
  return getAuth(secApp);
}

export async function sha256Hex(value: string): Promise<string> {
  const normalized = value.trim().toLowerCase();
  const data = new TextEncoder().encode(normalized);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export type ProvisionStaffResult =
  | { ok: true; uid: string; mode: 'created' | 'linked' }
  | {
      ok: false;
      reason: 'PASSWORD_MISMATCH' | 'OPERATION_NOT_ALLOWED' | 'WEAK_PASSWORD' | 'INVALID_EMAIL' | 'UNKNOWN';
      message: string;
    };

export async function provisionStaffAuthAccount(
  email: string,
  password: string,
  displayName: string
): Promise<ProvisionStaffResult> {
  const cleanEmail = email.trim().toLowerCase();
  const secAuth = getProvisionerAuth();

  try {
    const cred = await createUserWithEmailAndPassword(secAuth, cleanEmail, password);
    try {
      if (displayName.trim()) {
        await updateProfile(cred.user, { displayName: displayName.trim() });
      }
      await sendEmailVerification(cred.user);
    } catch {
      // non-blocking profile/verification
    }
    const uid = cred.user.uid;
    await signOut(secAuth);
    return { ok: true, uid, mode: 'created' };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/email-already-in-use') {
      try {
        const cred = await signInWithEmailAndPassword(secAuth, cleanEmail, password);
        const uid = cred.user.uid;
        await signOut(secAuth);
        return { ok: true, uid, mode: 'linked' };
      } catch (signInErr: unknown) {
        await signOut(secAuth).catch(() => {});
        const sCode = (signInErr as { code?: string })?.code || '';
        if (sCode === 'auth/wrong-password' || sCode === 'auth/invalid-credential') {
          return {
            ok: false,
            reason: 'PASSWORD_MISMATCH',
            message: 'এই ইমেইলের আগের পাসওয়ার্ডটি মেলেনি। সঠিক পাসওয়ার্ড দিন অথবা রিসেট ইমেইল পাঠান।',
          };
        }
        return {
          ok: false,
          reason: 'UNKNOWN',
          message: signInErr instanceof Error ? signInErr.message : 'অ্যাকাউন্ট লিংক করা যায়নি।',
        };
      }
    }

    await signOut(secAuth).catch(() => {});
    if (code === 'auth/operation-not-allowed') {
      return {
        ok: false,
        reason: 'OPERATION_NOT_ALLOWED',
        message: 'ইমেইল ও পাসওয়ার্ড লগইন সিস্টেম চালু নেই।',
      };
    }
    if (code === 'auth/weak-password') {
      return {
        ok: false,
        reason: 'WEAK_PASSWORD',
        message: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।',
      };
    }
    if (code === 'auth/invalid-email') {
      return {
        ok: false,
        reason: 'INVALID_EMAIL',
        message: 'সঠিক ইমেইল ঠিকানা লিখুন।',
      };
    }
    return {
      ok: false,
      reason: 'UNKNOWN',
      message: err instanceof Error ? err.message : 'স্টাফ লগইন অ্যাকাউন্ট তৈরি করা যায়নি।',
    };
  }
}

export async function sendStaffPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim().toLowerCase());
}
