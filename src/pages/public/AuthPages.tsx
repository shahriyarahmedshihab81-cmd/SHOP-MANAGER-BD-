import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Eye, EyeOff, Lock, Mail, Phone, Store, User } from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { useAuth, sendPasswordResetEmail } from '../../contexts/AuthContext';
import { auth } from '../../lib/firebase';
import { useToast } from '../../contexts/ToastContext';
import { isValidBDPhone } from '../../lib/formatters';

const REGISTER_CHANNELS = [
  { label: 'ফেসবুক পেজ', count: '১৮টি', pct: 86, color: 'bg-[#1877F2]' },
  { label: 'নিজের ওয়েবসাইট', count: '১২টি', pct: 64, color: 'bg-[#07865F]' },
  { label: 'অনলাইন দোকান', count: '৯টি', pct: 48, color: 'bg-[#13B981]' },
  { label: 'ফোন অর্ডার', count: '৬টি', pct: 34, color: 'bg-amber-500' },
  { label: 'দোকানে বিক্রি (POS)', count: '৩টি', pct: 20, color: 'bg-indigo-500' },
];

const LOGIN_STEPS = [
  ['অর্ডার এসেছে', 'ফেসবুক পেজ'],
  ['ফ্রড চেক', '৯২% নিরাপদ'],
  ['কনফার্ম হয়েছে', 'ফোনে'],
  ['কুরিয়ারে বুক হয়েছে', 'Steadfast'],
  ['ডেলিভারি হয়েছে', 'সম্পন্ন'],
] as const;

const AuthShowcasePanel: React.FC<{ mode: 'login' | 'register' }> = ({ mode }) => {
  const [activeRow, setActiveRow] = useState(0);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const startTimer = window.setTimeout(() => setMounted(true), 120);
    const interval = window.setInterval(() => {
      setActiveRow((prev) => (prev + 1) % 6);
    }, 1400);
    return () => {
      window.clearTimeout(startTimer);
      window.clearInterval(interval);
    };
  }, [mode]);

  const highlightedIdx = activeRow % REGISTER_CHANNELS.length;
  const completedStepCount = mode === 'login' ? (activeRow === 5 ? 5 : activeRow + 1) : 5;

  return (
    <div className="hidden lg:flex lg:w-1/2 bg-emerald-grid text-white p-10 flex-col justify-between overflow-hidden relative">
      {/* Subtle ambient glow */}
      <div className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-[#13B981]/10 blur-3xl animate-pulse" />
      <div className="pointer-events-none absolute -bottom-24 -left-24 w-80 h-80 rounded-full bg-[#13B981]/10 blur-3xl animate-pulse" />

      <div className="relative z-10">
        <Link to="/"><BrandLogo variant="light" /></Link>
        <div className="mt-14 max-w-md">
          <h2 className="text-3xl font-bold leading-snug">
            অর্ডার থেকে টাকা হাতে পাওয়া পর্যন্ত, <span className="text-[#13B981]">সব এক জায়গায়</span>
          </h2>
          <p className="text-emerald-100/80 mt-3 text-sm leading-relaxed">
            ফ্রড চেক, কুরিয়ার বুকিং, পার্সেল ট্র্যাকিং আর কুরিয়ারের টাকা মেলানো — একটাই নিরাপদ প্যানেলে।
          </p>

          <div
            className={`mt-8 bg-white text-[#172033] rounded-2xl p-5 shadow-2xl transition-all duration-700 ${
              mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
            }`}
          >
            {mode === 'register' ? (
              <>
                <div className="flex items-center justify-between pb-3 border-b border-dashed border-slate-200">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#13B981] opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-[#07865F]" />
                      </span>
                      <p className="font-bold text-sm">সব অর্ডার এক জায়গায়</p>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">যেখান থেকেই আসুক, একই লিস্টে</p>
                  </div>
                  <span className="text-lg font-bold font-mono-num text-[#07865F] transition-transform duration-500">
                    ৪৮টি অর্ডার
                  </span>
                </div>

                <div className="mt-4 space-y-2.5 text-xs">
                  {REGISTER_CHANNELS.map((ch, idx) => {
                    const isFocused = highlightedIdx === idx;
                    return (
                      <div
                        key={ch.label}
                        style={{ transitionDelay: `${idx * 70}ms` }}
                        className={`rounded-xl px-2.5 py-2 transition-all duration-500 ${
                          mounted ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-3'
                        } ${isFocused ? 'bg-emerald-50/80 ring-1 ring-[#07865F]/20 scale-[1.01]' : 'bg-transparent'}`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className={`flex items-center gap-2 ${isFocused ? 'font-bold text-[#07865F]' : 'text-slate-600'}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${ch.color} ${isFocused ? 'animate-ping' : ''}`} />
                            {ch.label}
                          </span>
                          <span className={`font-semibold font-mono-num ${isFocused ? 'text-[#07865F]' : 'text-[#172033]'}`}>
                            {ch.count}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            style={{ width: mounted ? `${ch.pct}%` : '0%', transitionDelay: `${idx * 90 + 150}ms` }}
                            className={`h-full rounded-full transition-all duration-700 ${ch.color}`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div
                  className={`mt-4 p-2.5 rounded-lg text-xs font-bold flex justify-between items-center transition-all duration-500 ${
                    activeRow === 5 ? 'bg-[#07865F] text-white shadow-md' : 'bg-emerald-50 text-[#07865F]'
                  }`}
                >
                  <span>আজকের মোট অর্ডার</span>
                  <span className="font-mono-num">৪৮টি</span>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between pb-3 border-b border-dashed border-slate-200">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#13B981] opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-[#07865F]" />
                      </span>
                      <p className="font-bold text-sm">কুরিয়ার বুকিং ও ট্র্যাকিং</p>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">নাসরিন আক্তার, মিরপুর ১০, ঢাকা</p>
                  </div>
                  <span className="text-lg font-bold font-mono-num text-[#172033]">৳১,২৫০</span>
                </div>

                <div className="mt-4 space-y-2 text-xs">
                  {LOGIN_STEPS.map(([k, v], idx) => {
                    const done = idx < completedStepCount;
                    const activeNow = idx === completedStepCount - 1;
                    return (
                      <div
                        key={k}
                        className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg transition-all duration-500 ${
                          activeNow
                            ? 'bg-emerald-50 ring-1 ring-[#07865F]/20'
                            : done
                              ? 'opacity-100'
                              : 'opacity-40'
                        }`}
                      >
                        <span className={`inline-flex items-center gap-1.5 ${done ? 'text-slate-800 font-medium' : 'text-slate-400'}`}>
                          <CheckCircle2
                            className={`w-3.5 h-3.5 transition-transform duration-300 ${
                              done ? 'text-[#07865F] scale-100' : 'text-slate-300 scale-90'
                            }`}
                          />
                          {k}
                        </span>
                        <span className={`font-medium ${activeNow ? 'text-[#07865F] font-bold' : 'text-slate-500'}`}>
                          {v}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div
                  className={`mt-4 p-2.5 rounded-lg text-xs font-bold flex justify-between items-center transition-all duration-500 ${
                    completedStepCount >= 5 ? 'bg-[#07865F] text-white shadow-md' : 'bg-emerald-50 text-[#07865F]'
                  }`}
                >
                  <span>কুরিয়ারের টাকা মিলেছে</span>
                  <span className="font-mono-num">৳১,২৫০</span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      <p className="relative z-10 text-xs text-emerald-200/70">Asia/Dhaka · BDT (৳) · Multi-Tenant SaaS</p>
    </div>
  );
};

export const LoginPage: React.FC = () => {
  const { signInWithGoogle, loginWithEmail } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);

  const handleGoogleLogin = async () => {
    setLoading(true);
    try {
      await signInWithGoogle();
      showToast('সফলভাবে লগইন হয়েছে!', 'success');
      navigate('/dashboard');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        showToast('Google লগইন ব্যর্থ হয়েছে।', 'error', msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      showToast('ইমেইল এবং পাসওয়ার্ড দিন।', 'error');
      return;
    }
    setLoading(true);
    try {
      await loginWithEmail(email, password);
      showToast('স্বাগতম! লগইন সফল হয়েছে।', 'success');
      navigate('/dashboard');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'EMAIL_NOT_VERIFIED') {
        showToast(
          'ইমেইল ভেরিফিকেশন বাকি আছে',
          'info',
          'আপনার ইমেইলে ভেরিফিকেশন লিংক পাঠানো হয়েছে। ভেরিফাই করে লগইন করুন অথবা Google দিয়ে সাইন-ইন করুন।'
        );
      } else if (msg.includes('auth/operation-not-allowed')) {
        showToast(
          'ইমেইল/পাসওয়ার্ড লগইন সক্রিয় নেই',
          'info',
          'দ্রুত শুরু করতে নিচের "Google দিয়ে সাইন-ইন করুন" বাটনে ক্লিক করুন।'
        );
      } else {
        showToast('ইমেইল বা পাসওয়ার্ড সঠিক নয়।', 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email.trim()) {
      showToast('পাসওয়ার্ড রিসেট করতে আগে আপনার ইমেইল লিখুন।', 'info');
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email.trim());
      showToast('পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে।', 'success', 'আপনার ইমেইল ইনবক্স চেক করুন।');
    } catch {
      showToast('রিসেট ইমেইল পাঠানো যায়নি।', 'error');
    }
  };

  return (
    <div className="min-h-screen flex bg-[#F4F6F9]">
      <AuthShowcasePanel mode="login" />
      <div className="w-full lg:w-1/2 flex flex-col justify-between p-6 sm:p-10">
        <div className="lg:hidden mb-6">
          <Link to="/"><BrandLogo variant="dark" /></Link>
        </div>

        <div className="max-w-md w-full mx-auto bg-white border border-[#E5E7EB] rounded-2xl p-7 shadow-sm">
          <h1 className="text-2xl font-bold text-[#172033]">লগইন করুন</h1>
          <p className="text-sm text-slate-500 mt-1">আপনার স্টোর ড্যাশবোর্ডে প্রবেশ করুন</p>

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleLogin}
            className="mt-5 w-full py-2.5 px-4 border border-[#E5E7EB] hover:bg-slate-50 rounded-lg text-sm font-semibold text-[#172033] flex items-center justify-center gap-2.5 transition-colors"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
              <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
              <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
            </svg>
            Google দিয়ে দ্রুত লগইন করুন
          </button>

          <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
            <div className="flex-1 h-px bg-[#E5E7EB]" />
            <span>অথবা ইমেইল দিয়ে</span>
            <div className="flex-1 h-px bg-[#E5E7EB]" />
          </div>

          <form onSubmit={handleEmailLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ইমেইল</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2.5 border border-[#E5E7EB] rounded-lg text-sm focus:outline-none focus:border-[#07865F]"
                  placeholder="name@example.com"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">পাসওয়ার্ড</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-10 py-2.5 border border-[#E5E7EB] rounded-lg text-sm focus:outline-none focus:border-[#07865F]"
                  placeholder="আপনার পাসওয়ার্ড লিখুন"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <label className="inline-flex items-center gap-2 text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-slate-300 text-[#07865F]"
                />
                আমাকে মনে রাখুন
              </label>
              <button
                type="button"
                onClick={handleForgotPassword}
                className="text-[#07865F] font-semibold hover:underline"
              >
                পাসওয়ার্ড ভুলে গেছেন?
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-[#07865F] hover:bg-[#066d4d] text-white font-semibold text-sm rounded-lg inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              লগইন করুন <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="text-xs text-center text-slate-500 mt-5 pt-4 border-t border-[#E5E7EB]">
            অ্যাকাউন্ট নেই?{' '}
            <Link to="/register" className="text-[#07865F] font-bold hover:underline">
              নতুন অ্যাকাউন্ট খুলুন
            </Link>
          </p>
        </div>

        <div className="max-w-md w-full mx-auto flex items-center justify-between text-xs text-slate-400 mt-6">
          <span>© ২০২৬ ShopManager BD</span>
          <div className="flex gap-3">
            <Link to="/privacy" className="hover:text-slate-600">গোপনীয়তা নীতি</Link>
            <Link to="/terms" className="hover:text-slate-600">শর্তাবলী</Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export const RegisterPage: React.FC = () => {
  const { signInWithGoogle, registerWithEmail } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleGoogleSignup = async () => {
    setLoading(true);
    try {
      await signInWithGoogle();
      showToast('Google অ্যাকাউন্ট যুক্ত হয়েছে!', 'success');
      navigate('/dashboard');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        showToast('রেজিস্ট্রেশন ব্যর্থ হয়েছে।', 'error', msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !storeName.trim() || !phone.trim() || !email.trim()) {
      showToast('সবগুলো প্রয়োজনীয় ঘর পূরণ করুন।', 'error');
      return;
    }
    if (!isValidBDPhone(phone)) {
      showToast('সঠিক বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 01712345678)।', 'error');
      return;
    }
    if (password.length < 6) {
      showToast('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।', 'error');
      return;
    }
    if (password !== confirmPassword) {
      showToast('পাসওয়ার্ড ও Confirm Password মিলছে না।', 'error');
      return;
    }

    setLoading(true);
    try {
      await registerWithEmail({ name, storeName, phone, email, password });
      showToast(
        'অ্যাকাউন্ট তৈরি হয়েছে!',
        'success',
        'আপনার ইমেইলে ভেরিফিকেশন লিংক পাঠানো হয়েছে। লিংকে ক্লিক করে লগইন করুন।'
      );
      navigate('/login');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('auth/operation-not-allowed')) {
        showToast(
          'ইমেইল রেজিস্ট্রেশন Firebase-এ সক্রিয় নেই',
          'info',
          'এখনই শুরু করতে উপরের "Google দিয়ে অ্যাকাউন্ট খুলুন" বাটন ব্যবহার করুন।'
        );
      } else if (msg.includes('auth/email-already-in-use')) {
        showToast('এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট খোলা আছে।', 'error');
      } else {
        showToast('রেজিস্ট্রেশন সম্পন্ন হয়নি।', 'error', msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-[#F4F6F9]">
      <AuthShowcasePanel mode="register" />
      <div className="w-full lg:w-1/2 flex flex-col justify-between p-6 sm:p-10">
        <div className="lg:hidden mb-6">
          <Link to="/"><BrandLogo variant="dark" /></Link>
        </div>

        <div className="max-w-md w-full mx-auto bg-white border border-[#E5E7EB] rounded-2xl p-7 shadow-sm">
          <h1 className="text-2xl font-bold text-[#172033]">নতুন অ্যাকাউন্ট খুলুন</h1>
          <p className="text-sm text-slate-500 mt-1">কয়েকটি তথ্য দিন, এক মিনিটেই দোকান চালু হবে</p>

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleSignup}
            className="mt-4 w-full py-2.5 px-4 border border-[#E5E7EB] hover:bg-slate-50 rounded-lg text-sm font-semibold text-[#172033] flex items-center justify-center gap-2.5 transition-colors"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
              <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
              <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
            </svg>
            Google দিয়ে দ্রুত অ্যাকাউন্ট খুলুন
          </button>

          <div className="my-4 flex items-center gap-3 text-xs text-slate-400">
            <div className="flex-1 h-px bg-[#E5E7EB]" />
            <span>অথবা ফর্ম পূরণ করুন</span>
            <div className="flex-1 h-px bg-[#E5E7EB]" />
          </div>

          <form onSubmit={handleRegister} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">আপনার নাম</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-[#E5E7EB] rounded-lg text-sm"
                  placeholder="যেমন: রাকিব হাসান"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">দোকানের নাম</label>
              <div className="relative">
                <Store className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-[#E5E7EB] rounded-lg text-sm"
                  placeholder="যেমন: রাকিব ফ্যাশন হাউস"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">মোবাইল নম্বর</label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-[#E5E7EB] rounded-lg text-sm"
                  placeholder="01XXXXXXXXX"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ইমেইল</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-[#E5E7EB] rounded-lg text-sm"
                  placeholder="shop@example.com"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">পাসওয়ার্ড</label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm"
                    placeholder="কমপক্ষে ৬ অক্ষর"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    className="absolute right-2.5 top-2 text-slate-400"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm Password</label>
                <input
                  type={showPass ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm"
                  placeholder="আবার লিখুন"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-2.5 bg-[#07865F] hover:bg-[#066d4d] text-white font-semibold text-sm rounded-lg inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              অ্যাকাউন্ট খুলুন <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="text-xs text-center text-slate-500 mt-4 pt-3 border-t border-[#E5E7EB]">
            আগেই অ্যাকাউন্ট আছে?{' '}
            <Link to="/login" className="text-[#07865F] font-bold hover:underline">
              লগইন করুন
            </Link>
          </p>
        </div>

        <div className="max-w-md w-full mx-auto flex items-center justify-between text-xs text-slate-400 mt-6">
          <span>© ২০২৬ ShopManager BD</span>
          <div className="flex gap-3">
            <Link to="/privacy">গোপনীয়তা নীতি</Link>
            <Link to="/terms">শর্তাবলী</Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export const StoreOnboardingModal: React.FC = () => {
  const { user, completeStoreOnboarding, logout } = useAuth();
  const { showToast } = useToast();

  const defaultName = user?.displayName || user?.email?.split('@')[0] || 'ব্যবসায়ী';
  const [name] = useState(defaultName);
  const [storeName, setStoreName] = useState(`${defaultName} Shop`);
  const [phone, setPhone] = useState('01712345678');
  const [monthlyParcelVolume, setMonthlyParcelVolume] = useState('');
  const [referralSource, setReferralSource] = useState('');
  const [referralOpen, setReferralOpen] = useState(false);
  const [referralQuery, setReferralQuery] = useState('');

  const cleanSlugBase = (storeName || 'my-shop')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'my-shop';

  const [customSlug, setCustomSlug] = useState('');
  const [editingSlug, setEditingSlug] = useState(false);
  const [orderPrefix, setOrderPrefix] = useState('ORD');
  const [editingPrefix, setEditingPrefix] = useState(false);

  const [posEnabled, setPosEnabled] = useState(false);
  const [storefrontEnabled, setStorefrontEnabled] = useState(false);
  const [deliveryManEnabled, setDeliveryManEnabled] = useState(false);
  const [darazEnabled, setDarazEnabled] = useState(false);
  const [panelCallEnabled, setPanelCallEnabled] = useState(false);
  const [autoCallEnabled, setAutoCallEnabled] = useState(true);
  const [saving, setSaving] = useState(false);

  const effectiveSlug = customSlug || cleanSlugBase;

  const referralOptions = [
    'ফেসবুক বিজ্ঞাপন',
    'ফেসবুক পোস্ট বা গ্রুপ',
    'ইনস্টাগ্রাম',
    'ইউটিউব',
    'টিকটক',
    'গুগল সার্চ',
    'বন্ধু বা পরিচিত',
  ].filter((opt) => opt.toLowerCase().includes(referralQuery.trim().toLowerCase()));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeName.trim() || !isValidBDPhone(phone)) {
      showToast('দোকানের নাম এবং সঠিক মোবাইল নম্বর (01XXXXXXXXX) দিন।', 'error');
      return;
    }
    setSaving(true);
    try {
      await completeStoreOnboarding({
        name,
        storeName,
        phone,
        slug: effectiveSlug,
        orderPrefix,
        monthlyParcelVolume: monthlyParcelVolume || 'এখনো শুরু করিনি',
        referralSource: referralSource || 'গুগল সার্চ',
        posEnabled,
        storefrontEnabled,
        deliveryManEnabled,
        darazEnabled,
        panelCallEnabled,
        autoCallEnabled,
      });
      showToast('আপনার দোকান প্রস্তুত হয়েছে!', 'success', 'এখন ড্যাশবোর্ড থেকে অর্ডার নেওয়া শুরু করুন।');
    } catch (err) {
      showToast('দোকান তৈরি করা যায়নি।', 'error', err instanceof Error ? err.message : '');
    } finally {
      setSaving(false);
    }
  };

  const featureToggles: Array<{
    key: string;
    title: string;
    desc: string;
    checked: boolean;
    onChange: (v: boolean) => void;
  }> = [
    {
      key: 'pos',
      title: 'শোরুম/দোকান থেকেও বিক্রি করেন?',
      desc: 'দোকানে বিক্রি আর রিসিট প্রিন্ট করতে পারবেন',
      checked: posEnabled,
      onChange: setPosEnabled,
    },
    {
      key: 'web',
      title: 'নিজের ওয়েবসাইট দোকান চান?',
      desc: 'আমরা আপনার নিজের লিংকে একটা দোকান বানিয়ে দেব',
      checked: storefrontEnabled,
      onChange: setStorefrontEnabled,
    },
    {
      key: 'rider',
      title: 'নিজের ডেলিভারি ম্যান আছে?',
      desc: 'কুরিয়ার ছাড়া নিজের লোক দিয়েও ডেলিভারি দিতে পারবেন',
      checked: deliveryManEnabled,
      onChange: setDeliveryManEnabled,
    },
    {
      key: 'daraz',
      title: 'দারাজেও বিক্রি করেন?',
      desc: 'দারাজের অর্ডার আর স্টক এখানেই দেখতে পাবেন',
      checked: darazEnabled,
      onChange: setDarazEnabled,
    },
    {
      key: 'panelCall',
      title: 'প্যানেল থেকে কল করতে চান?',
      desc: 'প্যানেল থেকেই এক ক্লিকে কাস্টমারকে কল করুন',
      checked: panelCallEnabled,
      onChange: setPanelCallEnabled,
    },
    {
      key: 'autoCall',
      title: 'নতুন অর্ডারে অটো কল চান?',
      desc: 'নতুন অর্ডার এলে কাস্টমারের কাছে নিজে থেকেই কল যাবে',
      checked: autoCallEnabled,
      onChange: setAutoCallEnabled,
    },
  ];

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F4F6F9]">
      {/* Left Emerald Showcase Panel */}
      <div className="lg:w-[44%] bg-[#052e22] text-white p-7 sm:p-10 flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <BrandLogo variant="light" />
          <button
            type="button"
            onClick={logout}
            className="text-xs text-emerald-200 hover:text-white inline-flex items-center gap-1"
          >
            লগআউট
          </button>
        </div>

        <div className="my-10 space-y-5 max-w-md">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold">স্বাগতম, {name}</h1>
            <p className="text-xs sm:text-sm text-emerald-100/80 mt-1.5">
              আপনার দোকান প্রস্তুত। আর মাত্র এক ক্লিক, তারপর অর্ডার নেওয়া শুরু করুন।
            </p>
          </div>

          <div className="bg-white text-[#172033] rounded-xl p-4 shadow-xl space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-lg bg-[#07865F] text-white font-bold text-sm flex items-center justify-center shrink-0">
                  {storeName.trim().charAt(0).toLowerCase() || 's'}
                </span>
                <div className="min-w-0">
                  <p className="font-bold text-sm truncate">{storeName || 'দোকানের নাম'}</p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {effectiveSlug}.shopmanager.bd
                  </p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded bg-emerald-50 text-[#07865F] text-[11px] font-semibold shrink-0">
                প্রস্তুত
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
              {['অর্ডার', 'কুরিয়ার', 'স্টক', 'লাভের হিসাব', autoCallEnabled ? 'অটো কল' : null]
                .filter(Boolean)
                .map((chip) => (
                  <span
                    key={String(chip)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-[11px] font-medium text-slate-700"
                  >
                    <CheckCircle2 className="w-3 h-3 text-[#07865F]" /> {chip}
                  </span>
                ))}
            </div>
          </div>

          <div className="space-y-2 text-xs text-emerald-100/80 pt-2">
            <p className="font-semibold text-white/90">শুরু করার পর ড্যাশবোর্ডে</p>
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-white/10 text-white text-[11px] flex items-center justify-center">১</span>
              <span>প্রোডাক্ট যোগ করুন</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-white/10 text-white text-[11px] flex items-center justify-center">২</span>
              <span>কুরিয়ার যুক্ত করুন</span>
            </div>
          </div>
        </div>

        <p className="text-[11px] text-emerald-200/60">Multi-Tenant SaaS · Asia/Dhaka · BDT (৳)</p>
      </div>

      {/* Right Setup Card */}
      <div className="flex-1 flex items-center justify-center p-5 sm:p-10 overflow-y-auto">
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-[#E5E7EB] rounded-2xl max-w-lg w-full p-6 sm:p-7 shadow-sm space-y-5"
        >
          <div>
            <h2 className="text-xl font-bold text-[#172033]">সব ঠিক আছে তো?</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              আপনার দেওয়া তথ্য বসানো আছে। শুধু প্রশ্ন দুটির উত্তর দিয়ে নিচের বাটনে চাপুন।
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">দোকানের নাম</label>
              <div className="relative">
                <Store className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 border border-[#E5E7EB] rounded-lg text-xs"
                  placeholder="দোকানের নাম"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">দোকানের মোবাইল নম্বর</label>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 border border-[#E5E7EB] rounded-lg text-xs font-mono-num"
                  placeholder="01XXXXXXXXX"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">মাসে কয়টা পার্সেল পাঠান?</label>
              <select
                value={monthlyParcelVolume}
                onChange={(e) => setMonthlyParcelVolume(e.target.value)}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-xs bg-white"
              >
                <option value="">একটা বেছে নিন</option>
                <option value="এখনো শুরু করিনি">এখনো শুরু করিনি</option>
                <option value="1 থেকে 50টা">1 থেকে 50টা</option>
                <option value="51 থেকে 300টা">51 থেকে 300টা</option>
                <option value="300টার বেশি">300টার বেশি</option>
              </select>
            </div>

            <div className="relative">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">আমাদের কোথায় খুঁজে পেয়েছেন?</label>
              <button
                type="button"
                onClick={() => setReferralOpen(!referralOpen)}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-xs bg-white text-left flex items-center justify-between"
              >
                <span className={referralSource ? 'text-[#172033]' : 'text-slate-400'}>
                  {referralSource || 'একটা বেছে নিন'}
                </span>
                <span className="text-slate-400 text-[10px]">▼</span>
              </button>
              {referralOpen && (
                <div className="absolute left-0 right-0 top-14 bg-white border border-[#E5E7EB] rounded-lg shadow-xl z-20 p-1.5">
                  <input
                    value={referralQuery}
                    onChange={(e) => setReferralQuery(e.target.value)}
                    placeholder="লিখে খুঁজুন..."
                    className="w-full px-2.5 py-1.5 border border-[#07865F] rounded text-xs mb-1 focus:outline-none"
                  />
                  <div className="max-h-40 overflow-y-auto divide-y divide-slate-50">
                    {referralOptions.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setReferralSource(opt);
                          setReferralOpen(false);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 text-xs rounded hover:bg-emerald-50 ${
                          referralSource === opt ? 'font-bold text-[#07865F]' : 'text-slate-700'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Store Link & Order Prefix Editable Rows */}
          <div className="border border-[#E5E7EB] rounded-xl divide-y divide-[#E5E7EB] text-xs">
            <div className="p-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-[10px] text-slate-400">দোকানের লিংক</p>
                {editingSlug ? (
                  <input
                    value={customSlug || cleanSlugBase}
                    onChange={(e) => setCustomSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                    className="mt-0.5 px-2 py-1 border border-[#07865F] rounded text-xs font-mono-num"
                  />
                ) : (
                  <p className="font-semibold text-[#172033]">{effectiveSlug}.shopmanager.bd</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setEditingSlug(!editingSlug)}
                className="text-xs font-semibold text-slate-600 hover:text-[#07865F]"
              >
                {editingSlug ? 'ঠিক আছে' : '✎ পরিবর্তন'}
              </button>
            </div>
            <div className="p-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-[10px] text-slate-400">অর্ডার নম্বর</p>
                {editingPrefix ? (
                  <input
                    value={orderPrefix}
                    onChange={(e) => setOrderPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
                    className="mt-0.5 px-2 py-1 border border-[#07865F] rounded text-xs font-mono-num w-28"
                  />
                ) : (
                  <p className="font-semibold font-mono-num text-[#172033]">#{orderPrefix || 'ORD'}-1</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setEditingPrefix(!editingPrefix)}
                className="text-xs font-semibold text-slate-600 hover:text-[#07865F]"
              >
                {editingPrefix ? 'ঠিক আছে' : '✎ পরিবর্তন'}
              </button>
            </div>
          </div>

          {/* 6 Feature Toggles */}
          <div>
            <p className="text-xs font-bold text-[#172033]">আপনার ব্যবসায় কী কী লাগবে?</p>
            <p className="text-[11px] text-slate-500 mb-2.5">
              যে ফিচারগুলো লাগবে সেগুলো চালু রাখুন, বাকিগুলো বন্ধ করে দিন।
            </p>
            <div className="space-y-2">
              {featureToggles.map((item) => (
                <label
                  key={item.key}
                  className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                    item.checked ? 'border-[#07865F] bg-emerald-50/30' : 'border-[#E5E7EB] hover:bg-slate-50'
                  }`}
                >
                  <div>
                    <p className="text-xs font-semibold text-[#172033]">{item.title}</p>
                    <p className="text-[11px] text-slate-500">{item.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={(e) => item.onChange(e.target.checked)}
                    className="w-4 h-4 accent-[#07865F] shrink-0"
                  />
                </label>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 bg-[#07865F] hover:bg-[#066d4d] text-white font-semibold text-sm rounded-lg transition-colors disabled:opacity-60"
          >
            {saving ? 'দোকান তৈরি হচ্ছে...' : 'শুরু করুন →'}
          </button>
          <p className="text-[11px] text-center text-slate-400">এই সবকিছু পরে সেটিংস থেকে বদলাতে পারবেন</p>
        </form>
      </div>
    </div>
  );
};

