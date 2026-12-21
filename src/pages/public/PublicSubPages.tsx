import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Send } from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { useToast } from '../../contexts/ToastContext';

interface PublicPageShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

const PublicPageShell: React.FC<PublicPageShellProps> = ({ title, subtitle, children }) => (
  <div className="min-h-screen bg-[#FAF9F6] text-[#172033]">
    <header className="bg-[#04281D] text-white border-b border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        <Link to="/"><BrandLogo variant="light" /></Link>
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-emerald-100">
          <Link to="/features" className="hover:text-white whitespace-nowrap">ফিচারসমূহ</Link>
          <Link to="/pricing" className="hover:text-white whitespace-nowrap">মূল্য তালিকা</Link>
          <Link to="/plugins" className="hover:text-white whitespace-nowrap">প্লাগইন</Link>
          <Link to="/about" className="hover:text-white whitespace-nowrap">আমাদের সম্পর্কে</Link>
          <Link to="/contact" className="hover:text-white whitespace-nowrap">যোগাযোগ</Link>
        </nav>
        <Link
          to="/register"
          className="px-4 py-2 bg-[#13B981] text-[#04281D] text-sm font-bold rounded-lg whitespace-nowrap"
        >
          রেজিস্ট্রেশন করুন
        </Link>
      </div>
    </header>
    <div className="bg-[#04281D] text-white py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto">
        <Link to="/" className="inline-flex items-center gap-1.5 text-xs text-emerald-300 hover:text-white mb-4">
          <ArrowLeft className="w-3.5 h-3.5" /> হোমে ফিরে যান
        </Link>
        <h1 className="text-3xl sm:text-4xl font-bold">{title}</h1>
        <p className="text-emerald-100/80 mt-2 text-base">{subtitle}</p>
      </div>
    </div>
    <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">{children}</main>
  </div>
);

export const FeaturesPage: React.FC = () => (
  <PublicPageShell
    title="ShopManager BD-এর সম্পূর্ণ ফিচারসমূহ"
    subtitle="একটি পরিপূর্ণ ই-কমার্স ব্যবসা পরিচালনার জন্য যা কিছু প্রয়োজন।"
  >
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {[
        ['অর্ডার ও কনফার্মেশন ডেস্ক', 'এক ক্লিকে কল, ফ্রড স্কোর দেখা, কলের হিস্ট্রি ও অটো পরবর্তী অর্ডারে যাওয়া।', 'bg-gradient-to-br from-emerald-100/80 via-emerald-50/75 to-teal-100/65 border-emerald-300/80', 'text-emerald-600'],
        ['কুরিয়ার ও COD রিকনসিলিয়েশন', 'Steadfast, Pathao, RedX, Paperfly ও CarryBee বুকিং এবং পার্সেল অনুযায়ী টাকা মেলানো।', 'bg-gradient-to-br from-orange-100/80 via-orange-50/75 to-amber-100/65 border-orange-300/80', 'text-orange-600'],
        ['ইনভেন্টরি ও ডাবল-কাটা সুরক্ষা', 'ভ্যারিয়েন্ট, কম স্টক অ্যালার্ট, বারকোড ও অর্ডার স্ট্যাটাস ভিত্তিক নিরাপদ স্টক আপডেট।', 'bg-gradient-to-br from-sky-100/80 via-sky-50/75 to-blue-100/65 border-sky-300/80', 'text-sky-600'],
        ['আলো AI ও অটোমেটিক অর্ডার পার্সিং', 'মেসেঞ্জার বা হোয়াটসঅ্যাপ মেসেজ পেস্ট করলেই অর্ডার তৈরি এবং বাংলায় বিজনেস রিপোর্ট।', 'bg-gradient-to-br from-amber-100/80 via-amber-50/75 to-yellow-100/65 border-amber-300/80', 'text-amber-600'],
        ['দোকানে বিক্রি (POS) ও অনলাইন শপ', 'নিজস্ব ওয়েব স্টোরফ্রন্ট (/shop/slug) এবং শোরুম বিক্রির রসিদ প্রিন্ট।', 'bg-gradient-to-br from-fuchsia-100/80 via-fuchsia-50/75 to-pink-100/65 border-fuchsia-300/80', 'text-fuchsia-600'],
        ['টিম রোল ও অ্যাকাউন্টিং', '৮টি আলাদা রোল পারমিশন, কর্মচারীর হাজিরা, বেতন এবং নিট লাভ-ক্ষতির লেজার।', 'bg-gradient-to-br from-violet-100/80 via-violet-50/75 to-indigo-100/65 border-violet-300/80', 'text-violet-600'],
      ].map(([t, d, cardStyle, iconColor]) => (
        <div key={t} className={`border rounded-xl p-6 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${cardStyle}`}>
          <h3 className="text-lg font-bold text-[#172033] flex items-center gap-2">
            <CheckCircle2 className={`w-5 h-5 shrink-0 ${iconColor}`} /> {t}
          </h3>
          <p className="text-sm text-slate-700 mt-2 leading-relaxed">{d}</p>
        </div>
      ))}
    </div>
  </PublicPageShell>
);

export const PricingPage: React.FC = () => {
  const [annual, setAnnual] = useState(false);
  const plans = [
    { name: 'Free Trial', m: 0, y: 0, orders: '১০০ অর্ডার/মাস', staff: '১ জন', features: ['সব মূল মডিউল', 'ফ্রড চেক ও ইনভয়েস', 'Demo স্টোর টেস্ট'] },
    { name: 'Starter', m: 490, y: 4900, orders: '১,০০০ অর্ডার/মাস', staff: '৩ জন', features: ['কুরিয়ার বুকিং ও লেবেল', 'COD টাকা মেলানো', 'আলো AI সহকারী'] },
    { name: 'Business', m: 1290, y: 12900, orders: 'আনলিমিটেড অর্ডার', staff: '১০ জন', features: ['POS + অনলাইন শপ', 'মার্কেটিং ও কুপন', 'এক্সেল ও PDF রিপোর্ট'] },
    { name: 'Enterprise', m: 2990, y: 29900, orders: 'আনলিমিটেড + মাল্টি-স্টোর', staff: 'আনলিমিটেড', features: ['REST API ও Webhook', 'কাস্টম রোল ও অডিট লগ', 'প্রায়োরিটি সাপোর্ট'] },
  ];

  return (
    <PublicPageShell title="মূল্য তালিকা (Pricing)" subtitle="কোনো গোপন চার্জ নেই। bKash, Nagad বা SSLCommerz-এ সহজ পেমেন্ট।">
      <div className="flex items-center justify-center gap-2 mb-8">
        <button
          type="button"
          onClick={() => setAnnual(false)}
          className={`px-4 py-2 text-sm font-semibold rounded-lg ${!annual ? 'bg-[#07865F] text-white' : 'bg-white border border-[#E5E7EB]'}`}
        >
          মাসিক বিলিং
        </button>
        <button
          type="button"
          onClick={() => setAnnual(true)}
          className={`px-4 py-2 text-sm font-semibold rounded-lg ${annual ? 'bg-[#07865F] text-white' : 'bg-white border border-[#E5E7EB]'}`}
        >
          বাৎসরিক (২ মাস ফ্রি)
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {plans.map((p) => (
          <div key={p.name} className="bg-white border border-[#E5E7EB] rounded-2xl p-6 flex flex-col justify-between">
            <div>
              <h3 className="text-lg font-bold text-[#07865F]">{p.name}</h3>
              <p className="text-3xl font-bold font-mono-num mt-3">৳{annual ? p.y.toLocaleString() : p.m.toLocaleString()}</p>
              <p className="text-xs text-slate-500 mt-1">{annual ? 'প্রতি বছর' : 'প্রতি মাস'}</p>
              <ul className="mt-4 pt-4 border-t border-[#E5E7EB] space-y-2 text-sm text-slate-700">
                <li>{p.orders}</li>
                <li>টিম: {p.staff}</li>
                {p.features.map((f) => (
                  <li key={f} className="flex items-center gap-1.5 text-xs">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#07865F]" /> {f}
                  </li>
                ))}
              </ul>
            </div>
            <Link to="/register" className="mt-6 text-center py-2.5 bg-[#07865F] text-white text-sm font-semibold rounded-lg">
              প্যাকেজ বেছে নিন
            </Link>
          </div>
        ))}
      </div>
    </PublicPageShell>
  );
};

export const PluginsPage: React.FC = () => (
  <PublicPageShell title="প্লাগইন ও ইন্টিগ্রেশন" subtitle="আপনার ওয়েবসাইট, কুরিয়ার ও পেমেন্ট মাধ্যম সহজে যুক্ত করুন।">
    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
      {[
        ['WooCommerce Plugin', 'WordPress ওয়েবসাইটের নতুন অর্ডার সরাসরি ShopManager BD ড্যাশবোর্ডে সিঙ্ক করার REST Webhook।'],
        ['Shopify & Custom Website', 'যেকোনো কাস্টম সাইট বা ল্যান্ডিং পেজ থেকে API Key দিয়ে অটো অর্ডার রিসিভ।'],
        ['Steadfast / Pathao / RedX', 'কুরিয়ার API সংযোগ করে ১ ক্লিকে পার্সেল বুকিং ও অটো স্ট্যাটাস সিঙ্ক।'],
        ['Facebook Pixel & CAPI', 'অনলাইন শপের পারচেজ ইভেন্ট সার্ভার ও ব্রাউজারে সঠিকভাবে ট্র্যাকিং।'],
        ['Daraz & Marketplace', 'মার্কেটপ্লেসের অর্ডার ও ইনভেন্টরি সিঙ্ক কাঠামো।'],
        ['bKash / Nagad / SSLCommerz', 'সাবস্ক্রিপশন ও অনলাইন পেমেন্ট গেটওয়ে ভেরিফিকেশন কাঠামো।'],
      ].map(([title, desc]) => (
        <div key={title} className="bg-white border border-[#E5E7EB] rounded-xl p-5">
          <h3 className="font-bold text-[#172033]">{title}</h3>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">{desc}</p>
        </div>
      ))}
    </div>
  </PublicPageShell>
);

export const AboutPage: React.FC = () => (
  <PublicPageShell title="আমাদের সম্পর্কে" subtitle="বাংলাদেশের ডিজিটাল উদ্যোক্তাদের ব্যবসা সহজ করার প্রয়াস।">
    <div className="bg-white border border-[#E5E7EB] rounded-2xl p-6 sm:p-8 space-y-4 text-slate-700 leading-relaxed">
      <p>
        <strong>ShopManager BD</strong> তৈরি করা হয়েছে বাংলাদেশের হাজারো এফ-কমার্স, ওয়েবসাইট বিক্রেতা এবং ছোট-মাঝারি দোকানের বাস্তব সমস্যার সমাধান করতে।
      </p>
      <p>
        অর্ডার হারিয়ে যাওয়া, ফেক অর্ডারের কারণে কুরিয়ার লস, কুরিয়ার থেকে টাকা বুঝে পেতে হিসাবের গরমিল এবং লাভ-ক্ষতির সঠিক চিত্র না জানার সমস্যা দূর করাই আমাদের মূল লক্ষ্য।
      </p>
    </div>
  </PublicPageShell>
);

export const ContactPage: React.FC = () => {
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || !message.trim()) {
      showToast('সবগুলো ঘর পূরণ করুন।', 'error');
      return;
    }
    showToast('আপনার বার্তা পাঠানো হয়েছে!', 'success', 'আমাদের টিম শীঘ্রই যোগাযোগ করবে।');
    setName('');
    setPhone('');
    setMessage('');
  };

  return (
    <PublicPageShell title="যোগাযোগ করুন" subtitle="যেকোনো প্রশ্ন বা কাস্টম ডেমোর জন্য আমাদের বার্তা পাঠান।">
      <form onSubmit={handleSubmit} className="bg-white border border-[#E5E7EB] rounded-2xl p-6 max-w-xl space-y-4">
        <div>
          <label className="block text-sm font-semibold mb-1">আপনার নাম</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3.5 py-2.5 border border-[#E5E7EB] rounded-lg text-sm"
            placeholder="যেমন: রাকিব হাসান"
          />
        </div>
        <div>
          <label className="block text-sm font-semibold mb-1">মোবাইল নম্বর</label>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full px-3.5 py-2.5 border border-[#E5E7EB] rounded-lg text-sm"
            placeholder="01XXXXXXXXX"
          />
        </div>
        <div>
          <label className="block text-sm font-semibold mb-1">আপনার বার্তা</label>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={4}
            className="w-full px-3.5 py-2.5 border border-[#E5E7EB] rounded-lg text-sm"
            placeholder="আপনার ব্যবসার প্রয়োজন সম্পর্কে লিখুন..."
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#07865F] text-white font-semibold text-sm rounded-lg"
        >
          <Send className="w-4 h-4" /> বার্তা পাঠান
        </button>
      </form>
    </PublicPageShell>
  );
};

export const FaqPage: React.FC = () => (
  <PublicPageShell title="সচরাচর জিজ্ঞাসিত প্রশ্ন (FAQ)" subtitle="ShopManager BD ব্যবহার সংক্রান্ত সাধারণ প্রশ্নের উত্তর।">
    <div className="space-y-4">
      {[
        ['অ্যাকাউন্ট খুলতে কি কোনো ফি লাগে?', 'না, একদম ফ্রি-তে রেজিস্ট্রেশন করে ১৪ দিনের ট্রায়াল ও Demo ডাটা দিয়ে সব ফিচার পরীক্ষা করতে পারবেন।'],
        ['মোবাইল থেকে কি ব্যবহার করা যাবে?', 'হ্যাঁ, পুরো ড্যাশবোর্ড মোবাইল ও ট্যাবলেট ফ্রেন্ডলি এবং নিচে সহজ নেভিগেশন বার রয়েছে।'],
        ['আলো AI কীভাবে কাজ করে?', 'আলো AI আপনার দোকানের লাইভ অর্ডার, স্টক ও লাভের সারাংশ বিশ্লেষণ করে বাংলায় তাৎক্ষণিক উত্তর দেয়।'],
      ].map(([q, a]) => (
        <div key={q} className="bg-white border border-[#E5E7EB] rounded-xl p-5">
          <h3 className="font-bold text-[#172033]">{q}</h3>
          <p className="text-sm text-slate-600 mt-1.5">{a}</p>
        </div>
      ))}
    </div>
  </PublicPageShell>
);

export const PrivacyPage: React.FC = () => (
  <PublicPageShell title="Privacy Policy (গোপনীয়তা নীতি)" subtitle="আপনার ব্যবসায়িক তথ্যের সুরক্ষা আমাদের সর্বোচ্চ অগ্রাধিকার।">
    <div className="bg-white border border-[#E5E7EB] rounded-2xl p-6 space-y-4 text-sm text-slate-700 leading-relaxed">
      <p>১. প্রতিটি মার্চেন্টের দোকানের ডেটা Multi-Tenant আইসোলেশন ও Firestore Security Rules দ্বারা সুরক্ষিত।</p>
      <p>২. আপনার কাস্টমারের মোবাইল নম্বর ও ঠিকানা কোনো তৃতীয় পক্ষের কাছে বিক্রি বা শেয়ার করা হয় না।</p>
      <p>৩. কুরিয়ার ও AI API কীসমূহ নিরাপদে সার্ভার-সাইডে প্রক্রিয়াজাত করা হয়।</p>
    </div>
  </PublicPageShell>
);

export const TermsPage: React.FC = () => (
  <PublicPageShell title="Terms & Conditions (ব্যবহারের শর্তাবলী)" subtitle="ShopManager BD প্ল্যাটফর্ম ব্যবহারের নীতিমালা।">
    <div className="bg-white border border-[#E5E7EB] rounded-2xl p-6 space-y-4 text-sm text-slate-700 leading-relaxed">
      <p>১. বাংলাদেশের প্রচলিত আইন অনুযায়ী বৈধ ই-কমার্স ও রিটেইল পণ্য বিক্রয়ের জন্য এই প্ল্যাটফর্ম ব্যবহার করতে হবে।</p>
      <p>২. কুরিয়ার ডেলিভারি ও পেমেন্ট গেটওয়ে চার্জ সংশ্লিষ্ট সেবাদাতার নীতিমালা অনুযায়ী প্রযোজ্য হবে।</p>
      <p>৩. সাবস্ক্রিপশন ফি মাসিক বা বাৎসরিক ভিত্তিতে প্রযোজ্য ও বাতিলযোগ্য।</p>
    </div>
  </PublicPageShell>
);
