import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ShieldCheck,
  Truck,
  PhoneCall,
  Sparkles,
  BarChart3,
  Package,
  Users,
  MessageSquare,
  Store,
  Code2,
  ChevronDown,
  Menu,
  X,
} from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { useAuth } from '../../contexts/AuthContext';

const PREVIEW_TABS = [
  { id: 'orders', label: 'অর্ডার' },
  { id: 'confirm', label: 'কনফার্মেশন ডেস্ক' },
  { id: 'cod', label: 'COD হিসাব' },
] as const;

interface ChannelBrand {
  id: string;
  name: string;
  subtitle: string;
  href: string;
  external: boolean;
  badgeBg: string;
  renderLogo: () => React.ReactNode;
}

const CHANNELS: ChannelBrand[] = [
  {
    id: 'steadfast',
    name: 'Steadfast',
    subtitle: 'কুরিয়ার',
    href: 'https://steadfast.com.bd/',
    external: true,
    badgeBg: 'bg-emerald-50 border-emerald-200',
    renderLogo: () => (
      <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
        <rect width="32" height="32" rx="8" fill="#00A651" />
        <path d="M8 18.5L14 10H24L18 17.5H23L13 24L16.5 18.5H8Z" fill="white" />
      </svg>
    ),
  },
  {
    id: 'pathao',
    name: 'Pathao',
    subtitle: 'কুরিয়ার',
    href: 'https://pathao.com/courier/',
    external: true,
    badgeBg: 'bg-red-50 border-red-200',
    renderLogo: () => (
      <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
        <rect width="32" height="32" rx="8" fill="#E83338" />
        <path d="M11 23V9.5H17.5C20.5 9.5 22.5 11.4 22.5 14.2C22.5 17 20.5 18.8 17.5 18.8H14.5V23H11ZM14.5 15.8H17.2C18.5 15.8 19.2 15.1 19.2 14.2C19.2 13.2 18.5 12.5 17.2 12.5H14.5V15.8Z" fill="white" />
      </svg>
    ),
  },
  {
    id: 'redx',
    name: 'RedX',
    subtitle: 'কুরিয়ার',
    href: 'https://redx.com.bd/',
    external: true,
    badgeBg: 'bg-rose-50 border-rose-200',
    renderLogo: () => (
      <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
        <rect width="32" height="32" rx="8" fill="#EB2127" />
        <path d="M9.5 10L16 16L9.5 22H13.5L18 17.5L22.5 22H24.5L19.5 16L24.5 10H20.5L16.8 14L13.5 10H9.5Z" fill="white" />
      </svg>
    ),
  },
  {
    id: 'paperfly',
    name: 'Paperfly',
    subtitle: 'কুরিয়ার',
    href: 'https://www.paperfly.com.bd/',
    external: true,
    badgeBg: 'bg-sky-50 border-sky-200',
    renderLogo: () => (
      <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
        <rect width="32" height="32" rx="8" fill="#0EA5E9" />
        <path d="M7 16.5L24.5 8.5L19.5 24L15 18.5L21 12.5L12.5 17.5L7 16.5Z" fill="white" />
      </svg>
    ),
  },
  {
    id: 'carrybee',
    name: 'CarryBee',
    subtitle: 'কুরিয়ার',
    href: 'https://carrybee.com/',
    external: true,
    badgeBg: 'bg-amber-50 border-amber-200',
    renderLogo: () => (
      <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
        <rect width="32" height="32" rx="8" fill="#F59E0B" />
        <ellipse cx="16" cy="17.5" rx="7.5" ry="5.5" fill="#1F2937" />
        <path d="M10.5 15.5H21.5M10 18.5H22" stroke="#FBBF24" strokeWidth="1.8" />
        <ellipse cx="13" cy="11.5" rx="3" ry="2.2" transform="rotate(-20 13 11.5)" fill="white" />
        <ellipse cx="19" cy="11.5" rx="3" ry="2.2" transform="rotate(20 19 11.5)" fill="white" />
      </svg>
    ),
  },
  {
    id: 'facebook',
    name: 'Facebook',
    subtitle: 'সোশ্যাল সেল',
    href: 'https://www.facebook.com/',
    external: true,
    badgeBg: 'bg-blue-50 border-blue-200',
    renderLogo: () => (
      <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
        <rect width="32" height="32" rx="8" fill="#1877F2" />
        <path d="M19.6 17.3L20.2 13.7H16.8V11.4C16.8 10.4 17.3 9.5 18.8 9.5H20.4V6.4C20.4 6.4 18.9 6.1 17.6 6.1C14.7 6.1 12.9 7.8 12.9 11V13.7H9.8V17.3H12.9V26H16.8V17.3H19.6Z" fill="white" />
      </svg>
    ),
  },
  {
    id: 'messenger',
    name: 'Messenger',
    subtitle: 'ইনবক্স অর্ডার',
    href: 'https://www.messenger.com/',
    external: true,
    badgeBg: 'bg-indigo-50 border-indigo-200',
    renderLogo: () => (
      <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
        <defs>
          <linearGradient id="msgGrad" x1="6" y1="26" x2="26" y2="6" gradientUnits="userSpaceOnUse">
            <stop stopColor="#0099FF" />
            <stop offset="0.6" stopColor="#A033FF" />
            <stop offset="1" stopColor="#FF5280" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="8" fill="url(#msgGrad)" />
        <path d="M16 7.5C10.9 7.5 7 11.2 7 15.9C7 18.5 8.3 20.8 10.4 22.3V25.5L13.5 23.8C14.3 24 15.1 24.1 16 24.1C21.1 24.1 25 20.4 25 15.7C25 11.2 21.1 7.5 16 7.5ZM16.9 18.6L14.6 16.2L10.2 18.6L15 13.5L17.3 15.9L21.7 13.5L16.9 18.6Z" fill="white" />
      </svg>
    ),
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    subtitle: 'চ্যাট অর্ডার',
    href: 'https://www.whatsapp.com/',
    external: true,
    badgeBg: 'bg-green-50 border-green-200',
    renderLogo: () => (
      <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
        <rect width="32" height="32" rx="8" fill="#25D366" />
        <path d="M16 7.5C11.3 7.5 7.5 11.3 7.5 16C7.5 17.6 7.9 19.1 8.7 20.4L7.5 24.5L11.7 23.4C13 24.1 14.5 24.5 16 24.5C20.7 24.5 24.5 20.7 24.5 16C24.5 11.3 20.7 7.5 16 7.5ZM20.1 19.5C19.9 20 19 20.4 18.5 20.5C18 20.6 17.4 20.6 15.4 19.8C12.9 18.7 11.4 16.2 11.2 16C11.1 15.8 10.2 14.6 10.2 13.4C10.2 12.2 10.8 11.6 11.1 11.3C11.4 11 11.7 11 12 11H12.7C12.9 11 13.2 11.1 13.4 11.6C13.6 12.2 14.2 13.5 14.3 13.7C14.4 13.9 14.4 14.1 14.2 14.3C14 14.6 13.8 14.8 13.7 15C13.5 15.2 13.4 15.4 13.6 15.7C13.8 16.1 14.5 17.1 15.5 18C16.8 19.1 17.8 19.4 18.2 19.6C18.5 19.7 18.8 19.7 19 19.4C19.2 19.1 19.8 18.4 20 18.1C20.2 17.8 20.5 17.8 20.8 17.9C21.1 18 22.7 18.8 23 19C23.3 19.1 23.5 19.2 23.5 19.4C23.6 19.6 23.4 20.3 20.1 19.5Z" fill="white" />
      </svg>
    ),
  },
  {
    id: 'instagram',
    name: 'Instagram',
    subtitle: 'স্টোর সেল',
    href: 'https://www.instagram.com/',
    external: true,
    badgeBg: 'bg-pink-50 border-pink-200',
    renderLogo: () => (
      <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
        <defs>
          <linearGradient id="igGrad" x1="4" y1="28" x2="28" y2="4" gradientUnits="userSpaceOnUse">
            <stop stopColor="#F58529" />
            <stop offset="0.5" stopColor="#DD2A7B" />
            <stop offset="1" stopColor="#515BD4" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="8" fill="url(#igGrad)" />
        <rect x="8.5" y="8.5" width="15" height="15" rx="4.5" stroke="white" strokeWidth="2" />
        <circle cx="16" cy="16" r="3.5" stroke="white" strokeWidth="2" />
        <circle cx="20.5" cy="11.5" r="1.1" fill="white" />
      </svg>
    ),
  },
  {
    id: 'woocommerce',
    name: 'WooCommerce',
    subtitle: 'প্লাগইন',
    href: 'https://woocommerce.com/',
    external: true,
    badgeBg: 'bg-purple-50 border-purple-200',
    renderLogo: () => (
      <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
        <rect width="32" height="32" rx="8" fill="#7F54B3" />
        <path d="M6.5 12H25.5C26.3 12 27 12.7 27 13.5V19.5C27 20.3 26.3 21 25.5 21H20L17.5 23.5L16.5 21H6.5C5.7 21 5 20.3 5 19.5V13.5C5 12.7 5.7 12 6.5 12Z" fill="white" />
        <text x="16" y="18.3" textAnchor="middle" fill="#7F54B3" fontSize="6.5" fontWeight="800" fontFamily="sans-serif">WOO</text>
      </svg>
    ),
  },
  {
    id: 'shopify',
    name: 'Shopify',
    subtitle: 'ই-কমার্স',
    href: 'https://www.shopify.com/',
    external: true,
    badgeBg: 'bg-lime-50 border-lime-200',
    renderLogo: () => (
      <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
        <rect width="32" height="32" rx="8" fill="#95BF47" />
        <path d="M10.5 11.5L21.5 10.5L23.5 23.5L9 24.5L10.5 11.5Z" fill="#5E8E3E" />
        <path d="M13 11.2C13 9.5 14.3 8 16 8C17.7 8 19 9.5 19 11.2" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M17.5 14.5C17.5 14.5 16.5 14 15.6 14.2C14.7 14.4 14.5 15.1 14.7 15.6C15 16.2 17.5 16.5 17.5 18.2C17.5 19.6 16.3 20.4 14.8 20.4C13.7 20.4 13 20 13 20" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'daraz',
    name: 'Daraz',
    subtitle: 'মার্কেটপ্লেস',
    href: 'https://www.daraz.com.bd/',
    external: true,
    badgeBg: 'bg-orange-50 border-orange-200',
    renderLogo: () => (
      <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
        <rect width="32" height="32" rx="8" fill="#F85606" />
        <path d="M10 10H16C19.9 10 22.5 12.5 22.5 16C22.5 19.5 19.9 22 16 22H10V10ZM13.5 13V19H15.8C17.8 19 19 17.8 19 16C19 14.2 17.8 13 15.8 13H13.5Z" fill="white" />
      </svg>
    ),
  },
  {
    id: 'own-shop',
    name: 'নিজের অনলাইন শপ',
    subtitle: 'নিজস্ব ওয়েবসাইট',
    href: '/register',
    external: false,
    badgeBg: 'bg-emerald-50 border-emerald-200',
    renderLogo: () => (
      <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
        <rect width="32" height="32" rx="8" fill="#07865F" />
        <path d="M8.5 13L10.5 8.5H21.5L23.5 13H8.5Z" fill="#13B981" />
        <path d="M9 13V23.5H23V13M13.5 23.5V17.5H18.5V23.5" stroke="white" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
    ),
  },
];

const CORE_FEATURES = [
  {
    icon: Package,
    title: 'অর্ডার ম্যানেজমেন্ট',
    desc: 'ফেসবুক, ওয়েবসাইট, ইনবক্স ও ফোনের সব অর্ডার এক তালিকায়।',
    cardClass: 'bg-gradient-to-br from-emerald-100/85 via-emerald-50/80 to-teal-100/70 border-emerald-300/80 hover:border-emerald-400',
    iconClass: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/30',
    titleClass: 'text-emerald-950',
  },
  {
    icon: PhoneCall,
    title: 'অটো ও ম্যানুয়াল কনফার্মেশন',
    desc: 'কনফার্মেশন ডেস্ক ও বাংলা অটো কল স্ক্রিপ্টে ভুয়া অর্ডার ছাঁটাই।',
    cardClass: 'bg-gradient-to-br from-sky-100/85 via-sky-50/80 to-blue-100/70 border-sky-300/80 hover:border-sky-400',
    iconClass: 'bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-md shadow-sky-500/30',
    titleClass: 'text-sky-950',
  },
  {
    icon: ShieldCheck,
    title: 'ফ্রড চেক সিস্টেম',
    desc: 'কাস্টমারের আগের ডেলিভারি ও রিটার্ন ইতিহাস দেখে রিস্ক স্কোর।',
    cardClass: 'bg-gradient-to-br from-rose-100/85 via-rose-50/80 to-pink-100/70 border-rose-300/80 hover:border-rose-400',
    iconClass: 'bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-md shadow-rose-500/30',
    titleClass: 'text-rose-950',
  },
  {
    icon: Truck,
    title: 'কুরিয়ার বুকিং',
    desc: 'Steadfast, Pathao, RedX, Paperfly ও CarryBee-তে এক ক্লিকে বুকিং।',
    cardClass: 'bg-gradient-to-br from-orange-100/85 via-orange-50/80 to-amber-100/70 border-orange-300/80 hover:border-orange-400',
    iconClass: 'bg-gradient-to-br from-orange-500 to-amber-600 text-white shadow-md shadow-orange-500/30',
    titleClass: 'text-orange-950',
  },
  {
    icon: BarChart3,
    title: 'COD ও টাকা মেলানো',
    desc: 'কুরিয়ার থেকে পাওনা বনাম হাতে পাওয়া টাকার নিখুঁত হিসাব।',
    cardClass: 'bg-gradient-to-br from-indigo-100/85 via-indigo-50/80 to-blue-100/70 border-indigo-300/80 hover:border-indigo-400',
    iconClass: 'bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-md shadow-indigo-500/30',
    titleClass: 'text-indigo-950',
  },
  {
    icon: Package,
    title: 'ইনভেন্টরি ও স্টক',
    desc: 'ক্রয়মূল্য, কম স্টক অ্যালার্ট ও ডাবল-কাটা ছাড়াই অটো স্টক আপডেট।',
    cardClass: 'bg-gradient-to-br from-teal-100/85 via-teal-50/80 to-cyan-100/70 border-teal-300/80 hover:border-teal-400',
    iconClass: 'bg-gradient-to-br from-teal-500 to-cyan-600 text-white shadow-md shadow-teal-500/30',
    titleClass: 'text-teal-950',
  },
  {
    icon: Users,
    title: 'কাস্টমার ডিরেক্টরি',
    desc: 'কাস্টমারের মোট অর্ডার, রিটার্ন ও নোটসহ পূর্ণাঙ্গ প্রোফাইল।',
    cardClass: 'bg-gradient-to-br from-violet-100/85 via-violet-50/80 to-purple-100/70 border-violet-300/80 hover:border-violet-400',
    iconClass: 'bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-md shadow-violet-500/30',
    titleClass: 'text-violet-950',
  },
  {
    icon: MessageSquare,
    title: 'ইউনিফাইড ইনবক্স',
    desc: 'Messenger, WhatsApp, Instagram ও ওয়েব চ্যাট এক জায়গায়।',
    cardClass: 'bg-gradient-to-br from-blue-100/85 via-blue-50/80 to-indigo-100/70 border-blue-300/80 hover:border-blue-400',
    iconClass: 'bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-md shadow-blue-500/30',
    titleClass: 'text-blue-950',
  },
  {
    icon: Sparkles,
    title: 'আলো AI সহকারী',
    desc: 'বাংলায় জিজ্ঞেস করেই জানুন আজকের বিক্রি, লাভ, স্টক ও রিটার্ন।',
    cardClass: 'bg-gradient-to-br from-amber-100/85 via-amber-50/80 to-yellow-100/70 border-amber-300/80 hover:border-amber-400',
    iconClass: 'bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-md shadow-amber-500/30',
    titleClass: 'text-amber-950',
  },
  {
    icon: BarChart3,
    title: 'রিপোর্ট ও অ্যানালিটিক্স',
    desc: 'বিক্রি, লাভ-ক্ষতি, কুরিয়ার ও স্টক রিপোর্ট CSV/PDF ডাউনলোড।',
    cardClass: 'bg-gradient-to-br from-cyan-100/85 via-cyan-50/80 to-sky-100/70 border-cyan-300/80 hover:border-cyan-400',
    iconClass: 'bg-gradient-to-br from-cyan-500 to-sky-600 text-white shadow-md shadow-cyan-500/30',
    titleClass: 'text-cyan-950',
  },
  {
    icon: Store,
    title: 'দোকানে বিক্রি (POS)',
    desc: 'বারকোড স্ক্যান, ক্যাশ/বিকাশ/নগদ পেমেন্ট ও রসিদ প্রিন্ট।',
    cardClass: 'bg-gradient-to-br from-fuchsia-100/85 via-fuchsia-50/80 to-pink-100/70 border-fuchsia-300/80 hover:border-fuchsia-400',
    iconClass: 'bg-gradient-to-br from-fuchsia-500 to-pink-600 text-white shadow-md shadow-fuchsia-500/30',
    titleClass: 'text-fuchsia-950',
  },
  {
    icon: Code2,
    title: 'API ও Webhook',
    desc: 'নিজের ওয়েবসাইট ও ইআরপি সংযোগের জন্য নিরাপদ REST API।',
    cardClass: 'bg-gradient-to-br from-lime-100/85 via-lime-50/80 to-emerald-100/70 border-lime-300/80 hover:border-lime-400',
    iconClass: 'bg-gradient-to-br from-lime-500 to-emerald-600 text-white shadow-md shadow-lime-500/30',
    titleClass: 'text-lime-950',
  },
];

const FAQS = [
  {
    q: 'ShopManager BD ব্যবহার করতে কি আলাদা কোনো সফটওয়্যার ইনস্টল করতে হবে?',
    a: 'না, এটি সম্পূর্ণ ক্লাউড-ভিত্তিক ওয়েব প্ল্যাটফর্ম। কম্পিউটার, ট্যাবলেট বা মোবাইল ব্রাউজার থেকেই যেকোনো সময় ব্যবহার করতে পারবেন।',
  },
  {
    q: 'একটি অ্যাকাউন্ট থেকে কি একাধিক দোকান পরিচালনা করা যাবে?',
    a: 'হ্যাঁ, Business ও Enterprise প্ল্যানে একটি লগইন থেকেই একাধিক স্টোর তৈরি ও আলাদাভাবে পরিচালনা করা যায়। প্রতিটি স্টোরের ডেটা সম্পূর্ণ পৃথক থাকে।',
  },
  {
    q: 'Steadfast, Pathao ও RedX কুরিয়ার কিভাবে যুক্ত করব?',
    a: 'সেটিংস > কুরিয়ার সেটিংস থেকে আপনার কুরিয়ার API Key যুক্ত করলে সরাসরি লাইভ বুকিং হবে। আর কী না থাকলে Demo Mode-এ পুরো সিস্টেম পরীক্ষা করে দেখতে পারবেন।',
  },
  {
    q: 'আমার দোকানের তথ্য কি অন্য ব্যবসায়ী দেখতে পারবেন?',
    a: 'কখনোই না। প্রতিটি স্টোর Multi-Tenant নিরাপত্তা নিয়ম দিয়ে সুরক্ষিত। আপনার দোকানের অর্ডার, কাস্টমার ও লাভের হিসাব শুধু আপনি ও আপনার অনুমোদিত কর্মচারীরাই দেখতে পারবেন।',
  },
];

export const LandingPage: React.FC = () => {
  const { activeStore } = useAuth();
  const [previewTab, setPreviewTab] = useState<'orders' | 'confirm' | 'cod'>('orders');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [mobileMenu, setMobileMenu] = useState(false);

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#172033]">
      {/* Top Navigation Bar (Strict 3-zone layout) */}
      <header className="sticky top-0 z-40 bg-[#04281D]/95 backdrop-blur border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <Link to="/" className="shrink-0">
            <BrandLogo variant="light" />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-emerald-100/90">
            <Link to="/features" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              ফিচারসমূহ
            </Link>
            <Link to="/pricing" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              মূল্য তালিকা
            </Link>
            <Link to="/plugins" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              প্লাগইন
            </Link>
            <Link to="/about" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              আমাদের কথা
            </Link>
            <Link to="/contact" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              যোগাযোগ
            </Link>
          </nav>

          <div className="hidden md:flex items-center gap-4 shrink-0">
            <Link
              to="/login"
              className="text-sm font-medium text-emerald-100 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              লগইন
            </Link>
            <Link
              to="/register"
              className="px-4 py-2 bg-[#13B981] hover:bg-[#10a371] text-[#04281D] text-sm font-bold rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              রেজিস্ট্রেশন করুন
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenu(!mobileMenu)}
            className="md:hidden text-white p-2 rounded-lg hover:bg-white/10"
            aria-label="মেনু"
          >
            {mobileMenu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileMenu && (
          <div className="md:hidden bg-[#04281D] border-t border-white/10 px-4 py-4 space-y-3">
            <div className="flex flex-col gap-2 text-sm text-emerald-100">
              <Link to="/features" className="py-1.5" onClick={() => setMobileMenu(false)}>ফিচারসমূহ</Link>
              <Link to="/pricing" className="py-1.5" onClick={() => setMobileMenu(false)}>মূল্য তালিকা</Link>
              <Link to="/plugins" className="py-1.5" onClick={() => setMobileMenu(false)}>প্লাগইন</Link>
              <Link to="/about" className="py-1.5" onClick={() => setMobileMenu(false)}>আমাদের কথা</Link>
              <Link to="/contact" className="py-1.5" onClick={() => setMobileMenu(false)}>যোগাযোগ</Link>
            </div>
            <div className="pt-2 border-t border-white/10 flex items-center gap-3">
              <Link to="/login" className="flex-1 text-center py-2 text-sm text-white border border-white/20 rounded-lg">
                লগইন
              </Link>
              <Link to="/register" className="flex-1 text-center py-2 text-sm font-bold bg-[#13B981] text-[#04281D] rounded-lg">
                রেজিস্ট্রেশন
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="bg-emerald-grid text-white pt-14 pb-20 px-4 sm:px-6 lg:px-8 border-b border-emerald-950">
        <div className="max-w-5xl mx-auto text-center">
          <p className="text-xs sm:text-sm font-medium text-emerald-300 mb-4 tracking-wide">
            ফেসবুক, ওয়েবসাইট ও শোরুম বিক্রেতাদের জন্য নির্মিত
          </p>
          <h1 className="text-3xl sm:text-5xl lg:text-[54px] font-bold leading-[1.2] tracking-tight text-white max-w-3xl mx-auto" style={{ textWrap: 'balance' }}>
            আপনার অনলাইন ব্যবসার সবকিছু এখন <span className="text-[#13B981]">এক জায়গায়</span>
          </h1>
          <p className="mt-5 text-base sm:text-lg text-emerald-100/85 max-w-2xl mx-auto leading-relaxed">
            কে অর্ডার করল, কোন পার্সেল রিটার্ন এলো, কুরিয়ার কত টাকা দিল, কত লাভ হলো — এত কিছু মাথায় রাখা যায়? ShopManager BD সব হিসাব রাখে, আপনি শুধু ব্যবসা বড় করুন।
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
            <Link
              to="/register"
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#13B981] hover:bg-[#10a371] text-[#04281D] font-bold text-base rounded-lg transition-colors whitespace-nowrap"
            >
              রেজিস্ট্রেশন করুন
              <ArrowRight className="w-4 h-4" />
            </Link>
            <a
              href="#panel-preview"
              className="inline-flex items-center gap-2 px-6 py-3 bg-white/5 hover:bg-white/10 border border-white/20 text-white font-medium text-base rounded-lg transition-colors whitespace-nowrap"
            >
              ডেমো দেখুন
            </a>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-6 text-xs sm:text-sm text-emerald-200/85">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#13B981]" />
              ফ্রি ট্রায়াল শুরু · কোনো সেটআপ ফি নেই
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#13B981]" />
              প্রতি পার্সেল মাত্র ৳০.৫০ থেকে
            </span>
          </div>

          {/* Interactive Dashboard Preview Window */}
          <div id="panel-preview" className="mt-12 rounded-2xl bg-[#101A2E] p-2 sm:p-3 border border-white/15 shadow-2xl text-left">
            <div className="bg-white rounded-xl overflow-hidden border border-[#E5E7EB]">
              {/* Mock App Topbar inside Preview */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#E5E7EB] bg-white">
                <div className="flex items-center gap-4">
                  <BrandLogo variant="dark" compact />
                  <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                    {PREVIEW_TABS.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setPreviewTab(tab.id)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                          previewTab === tab.id
                            ? 'bg-white text-[#07865F] shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
                  <span>সাপোর্ট: +880 1800-000000</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#07865F] font-semibold">Asia/Dhaka</span>
                </div>
              </div>

              {/* Preview Body */}
              {previewTab === 'orders' && (
                <div className="p-4 sm:p-6 bg-[#F4F6F9]">
                  <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 text-xs text-slate-500 border-b border-[#E5E7EB]">
                        <tr>
                          <th className="py-3 px-4 font-semibold">অর্ডার</th>
                          <th className="py-3 px-4 font-semibold">কাস্টমার</th>
                          <th className="py-3 px-4 font-semibold">প্রোডাক্ট</th>
                          <th className="py-3 px-4 font-semibold">স্ট্যাটাস</th>
                          <th className="py-3 px-4 font-semibold">ফ্রড চেক</th>
                          <th className="py-3 px-4 font-semibold text-right">মোট</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB] text-[#172033]">
                        <tr>
                          <td className="py-3 px-4 font-mono-num font-semibold text-[#07865F]">#ORD-245</td>
                          <td className="py-3 px-4">রহিম উদ্দিন · মিরপুর, ঢাকা</td>
                          <td className="py-3 px-4">অ্যালোভেরা ফেস ক্রিম x1</td>
                          <td className="py-3 px-4 text-emerald-700 font-medium">ডেলিভারি হয়েছে</td>
                          <td className="py-3 px-4 text-emerald-700 font-medium tabular-nums">নিরাপদ ৯৪%</td>
                          <td className="py-3 px-4 text-right font-mono-num font-semibold">৳৭১০</td>
                        </tr>
                        <tr>
                          <td className="py-3 px-4 font-mono-num font-semibold text-[#07865F]">#ORD-244</td>
                          <td className="py-3 px-4">কামাল হাসান · ধানমন্ডি, ঢাকা</td>
                          <td className="py-3 px-4">চামড়ার স্যান্ডেল x1</td>
                          <td className="py-3 px-4 text-amber-700 font-medium">পেন্ডিং</td>
                          <td className="py-3 px-4 text-emerald-700 font-medium tabular-nums">নিরাপদ ৮৮%</td>
                          <td className="py-3 px-4 text-right font-mono-num font-semibold">৳২,০৬০</td>
                        </tr>
                        <tr>
                          <td className="py-3 px-4 font-mono-num font-semibold text-[#07865F]">#ORD-242</td>
                          <td className="py-3 px-4">আরিফ হোসেন · হাটহাজারী, চট্টগ্রাম</td>
                          <td className="py-3 px-4">জামদানি শাড়ি x1</td>
                          <td className="py-3 px-4 text-sky-700 font-medium">কনফার্ম হয়েছে</td>
                          <td className="py-3 px-4 text-amber-700 font-medium tabular-nums">ঝুঁকি ৪৮%</td>
                          <td className="py-3 px-4 text-right font-mono-num font-semibold">৳২,৭১০</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {previewTab === 'confirm' && (
                <div className="p-4 sm:p-6 bg-[#F4F6F9] grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-2.5">
                    <p className="text-xs font-semibold text-slate-500">কল কিউ (৩টি পেন্ডিং)</p>
                    <div className="p-3 rounded-lg bg-emerald-50 border border-[#07865F]/30">
                      <div className="flex justify-between font-semibold text-sm">
                        <span>আরিফ হোসেন</span>
                        <span className="font-mono-num">৳২,৭১০</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">#ORD-251 · চট্টগ্রাম</p>
                    </div>
                    <div className="p-3 rounded-lg border border-[#E5E7EB]">
                      <div className="flex justify-between font-semibold text-sm">
                        <span>তানজিলা আক্তার</span>
                        <span className="font-mono-num">৳২,১৫০</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">#ORD-238 · ধানমন্ডি</p>
                    </div>
                  </div>
                  <div className="lg:col-span-2 bg-white border border-[#E5E7EB] rounded-xl p-5 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-bold text-[#172033]">আরিফ হোসেন</h3>
                        <span className="text-xs font-semibold text-amber-700">ঝুঁকি ৪৮% · ১১ ডেলিভারি / ১০ ফেরত</span>
                      </div>
                      <p className="text-sm text-slate-600 mt-1">কলেজ রোড, হাটহাজারী, চট্টগ্রাম · +8801819345723</p>
                      <div className="mt-4 p-3 rounded-lg bg-slate-50 border border-[#E5E7EB] flex justify-between text-sm">
                        <span>জামদানি শাড়ি (১টি) + ডেলিভারি চার্জ ৳৬০</span>
                        <span className="font-mono-num font-bold">৳২,৭১০</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className="px-4 py-2 bg-[#07865F] text-white text-xs font-semibold rounded-lg">কনফার্ম করুন</span>
                      <span className="px-4 py-2 bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg">ফোন ধরেনি</span>
                      <span className="px-4 py-2 bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg">পরে কল</span>
                    </div>
                  </div>
                </div>
              )}

              {previewTab === 'cod' && (
                <div className="p-4 sm:p-6 bg-[#F4F6F9] grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-white border border-[#E5E7EB] rounded-xl p-5">
                    <p className="text-xs text-slate-500">কুরিয়ার থেকে পাওনা (Expected COD)</p>
                    <p className="text-2xl font-bold font-mono-num text-[#172033] mt-1">৳১,৪৮,৫০০</p>
                  </div>
                  <div className="bg-white border border-[#E5E7EB] rounded-xl p-5">
                    <p className="text-xs text-slate-500">ব্যাংকে/হাতে পেয়েছি</p>
                    <p className="text-2xl font-bold font-mono-num text-[#07865F] mt-1">৳১,৪৭,২০০</p>
                  </div>
                  <div className="bg-white border border-[#E5E7EB] rounded-xl p-5">
                    <p className="text-xs text-slate-500">কম/দাবি করা হয়েছে</p>
                    <p className="text-2xl font-bold font-mono-num text-red-600 mt-1">৳১,৩০০</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Supported Channels & Couriers — Right-to-Left Marquee */}
      <section className="py-12 bg-white border-b border-[#E5E7EB] overflow-hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 text-center mb-7">
          <h2 className="text-xl sm:text-2xl font-bold text-[#172033]">
            যেখান থেকেই অর্ডার আসুক, যেভাবেই ডেলিভারি যাক
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1.5">
            যেকোনো লোগোতে ক্লিক করলেই সরাসরি সেই প্ল্যাটফর্ম বা কুরিয়ার সাইটে চলে যাবেন
          </p>
        </div>

        <div className="relative marquee-wrapper overflow-hidden py-2">
          <div className="pointer-events-none absolute inset-y-0 left-0 w-16 sm:w-28 bg-gradient-to-r from-white to-transparent z-10" />
          <div className="pointer-events-none absolute inset-y-0 right-0 w-16 sm:w-28 bg-gradient-to-l from-white to-transparent z-10" />

          <div className="animate-marquee-rtl">
            {[0, 1].map((dupIdx) => (
              <div key={dupIdx} className="flex items-center gap-4 pr-4 shrink-0" aria-hidden={dupIdx === 1}>
                {CHANNELS.map((ch) => {
                  const internalHref =
                    ch.id === 'own-shop' && activeStore?.slug ? `/shop/${activeStore.slug}` : ch.href;
                  const cardContent = (
                    <div className="group flex items-center gap-3 px-4 py-2.5 bg-[#FAF9F6] hover:bg-white border border-[#E5E7EB] hover:border-[#07865F] rounded-xl shadow-xs hover:shadow-md transition-all cursor-pointer select-none min-w-[175px]">
                      <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${ch.badgeBg}`}>
                        {ch.renderLogo()}
                      </div>
                      <div className="text-left min-w-0 flex-1">
                        <p className="text-sm font-bold text-[#172033] group-hover:text-[#07865F] whitespace-nowrap transition-colors">
                          {ch.name}
                        </p>
                        <p className="text-[11px] text-slate-400 whitespace-nowrap">{ch.subtitle}</p>
                      </div>
                      <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#07865F] shrink-0 transition-colors" />
                    </div>
                  );

                  return ch.external ? (
                    <a
                      key={`${dupIdx}-${ch.id}`}
                      href={ch.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      tabIndex={dupIdx === 1 ? -1 : 0}
                    >
                      {cardContent}
                    </a>
                  ) : (
                    <Link
                      key={`${dupIdx}-${ch.id}`}
                      to={internalHref}
                      tabIndex={dupIdx === 1 ? -1 : 0}
                    >
                      {cardContent}
                    </Link>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Daily Workflow Story */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <p className="text-xs font-semibold text-[#07865F] tracking-wide mb-2">আপনার একটি দিন</p>
          <h2 className="text-2xl sm:text-4xl font-bold text-[#172033]">সকাল থেকে রাত, কাজগুলো যেভাবে সহজ হবে</h2>
          <p className="text-sm sm:text-base text-slate-600 mt-3">
            অর্ডার এন্ট্রি, বুকিং আর কুরিয়ারের হিসাবেই পুরো দিন চলে যায়। এবার সবকিছু স্বয়ংক্রিয়ভাবে সাজানো থাকবে।
          </p>
        </div>

        <div className="space-y-6">
          {[
            {
              time: 'সকাল',
              title: 'মেসেজ পেস্ট করলেই অর্ডার',
              desc: 'ফেসবুক বা হোয়াটসঅ্যাপের মেসেজ পেস্ট করুন—আলো AI নিজেই নাম, মোবাইল নম্বর, ঠিকানা, জেলা ও প্রোডাক্ট আলাদা করে অর্ডার ফর্ম পূরণ করে দেবে।',
              sample: 'নাসরিন আক্তার, 01712345678, মিরপুর ১০, ঢাকা → নাম, নম্বর ও জেলা অটো সেট!',
            },
            {
              time: 'দুপুর',
              title: 'পাঠানোর আগেই ফ্রড চেক',
              desc: 'অর্ডারের পাশেই দেখবেন এই কাস্টমার আগে কতটি পার্সেল নিয়েছেন এবং কতগুলো রিটার্ন করেছেন। ঝুঁকি থাকলে আগেই সতর্ক হবেন।',
              sample: 'নিরাপদ ৯৪% (১৭ ডেলিভারি / ১ রিটার্ন) — কনফার্ম করার আগে পূর্ণ স্বচ্ছতা।',
            },
            {
              time: 'বিকাল',
              title: 'একসাথে বুকিং, একসাথে লেবেল',
              desc: 'Steadfast, Pathao, RedX, Paperfly বা CarryBee-তে এক ক্লিকে বাল্ক পার্সেল বুকিং ও প্রিন্ট-রেডি লেবেল তৈরি করুন।',
              sample: '#ORD-10482 (Steadfast) · #ORD-10483 (Pathao) · #ORD-10484 (RedX)',
            },
            {
              time: 'রাত ও মাস শেষে',
              title: 'COD টাকা মেলানো ও ব্যবসার আসল লাভ',
              desc: 'প্রতিটি পার্সেলের Expected COD বনাম Received COD পাশাপাশি মিলিয়ে নিন এবং ক্রয়মূল্য ও বিজ্ঞাপন খরচ বাদ দিয়ে আসল নিট লাভ দেখুন।',
              sample: 'বিক্রি ৳৪,৮৫,০০০ − ক্রয় ৳২,৯০,৩০০ − কুরিয়ার ও বিজ্ঞাপন ৳৯০,০০০ = নিট লাভ ৳১,০৪,৭০০',
            },
          ].map((step) => (
            <div
              key={step.time}
              className="bg-white border border-[#E5E7EB] rounded-2xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
            >
              <div className="lg:col-span-7">
                <span className="text-xs font-bold text-[#07865F]">{step.time}</span>
                <h3 className="text-xl sm:text-2xl font-bold text-[#172033] mt-1">{step.title}</h3>
                <p className="text-sm sm:text-base text-slate-600 mt-2 leading-relaxed">{step.desc}</p>
              </div>
              <div className="lg:col-span-5 bg-[#FAF9F6] border border-[#E5E7EB] rounded-xl p-4 text-sm text-[#172033] font-medium">
                {step.sample}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 12 Core Features */}
      <section className="py-16 bg-gradient-to-b from-white via-emerald-50/35 to-sky-50/40 border-y border-[#E5E7EB] px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-2xl sm:text-3xl font-bold text-[#172033]">
              ব্যবসা বড় হলে{' '}
              <span className="bg-gradient-to-r from-[#07865F] via-sky-600 to-violet-600 bg-clip-text text-transparent">
                প্যানেলও সাথে বড় হয়
              </span>
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-2">
              ছোট ফেসবুক পেজ থেকে শুরু করে বড় মাল্টি-স্টাফ ই-কমার্স প্রতিষ্ঠানের সব মডিউল।
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {CORE_FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className={`group p-5 rounded-xl border transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${f.cardClass}`}
                >
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center mb-3.5 transition-transform duration-200 group-hover:scale-105 ${f.iconClass}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className={`text-base font-bold ${f.titleClass}`}>{f.title}</h3>
                  <p className="text-sm text-slate-700 mt-1.5 leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Alo AI Spotlight */}
      <section className="bg-dark-grid text-white py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6">
            <p className="text-xs font-semibold text-[#13B981] mb-2">আলো AI (Gemini চালিত)</p>
            <h2 className="text-2xl sm:text-4xl font-bold leading-snug">
              হিসাব জানতে Excel খুলবেন কেন? <span className="text-[#13B981]">আলোকে জিজ্ঞেস করুন।</span>
            </h2>
            <p className="text-slate-300 mt-3 text-sm sm:text-base leading-relaxed">
              বাংলায় বা বাংলিশে লিখুন—উত্তর আসবে আপনার দোকানের প্রকৃত হিসাব দেখে। গুরুত্বপূর্ণ অ্যাকশন নেওয়ার আগে অবশ্যই আপনার অনুমতি নেবে।
            </p>
            <div className="mt-6 space-y-3 text-sm text-slate-300">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#13B981] mt-1 shrink-0" />
                <span>আজ কত অর্ডার, কত লাভ, কুরিয়ারে কত টাকা আটকে আছে — সাথে সাথে উত্তর</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#13B981] mt-1 shrink-0" />
                <span>কোন প্রোডাক্ট বেশি বিক্রি হচ্ছে ও কোন এলাকায় রিটার্ন বেশি তা বিশ্লেষণ</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#13B981] mt-1 shrink-0" />
                <span>স্টাফ কতটা আর্থিক তথ্য দেখবে তা আপনি রোল দিয়ে নিয়ন্ত্রণ করতে পারবেন</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 bg-[#101A2E] border border-white/10 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <span className="font-bold text-sm text-white">আলো AI সহকারী</span>
              <span className="text-xs text-slate-400">নমুনা কথোপকথন</span>
            </div>
            <div className="flex justify-end">
              <div className="bg-[#13B981] text-[#04281D] font-medium text-sm px-4 py-2.5 rounded-xl max-w-xs">
                কোন প্রোডাক্ট বেশি রিটার্ন আসছে?
              </div>
            </div>
            <div className="bg-slate-800/80 text-slate-100 text-sm px-4 py-3 rounded-xl">
              গত ৭ দিনে লাল জামদানি শাড়িটা সবচেয়ে বেশি রিটার্ন এসেছে (৬টি)। এর মধ্যে ৪টি চট্টগ্রাম থেকে।
            </div>
            <div className="flex justify-end">
              <div className="bg-[#13B981] text-[#04281D] font-medium text-sm px-4 py-2.5 rounded-xl max-w-xs">
                এই মাসে সেরা কাস্টমারকে ধন্যবাদ জানাও
              </div>
            </div>
            <div className="bg-slate-800/80 text-slate-100 text-sm px-4 py-3 rounded-xl space-y-2">
              <p className="font-semibold text-[#13B981]">এই মেসেজটি পাঠাব?</p>
              <p className="text-xs text-slate-300">
                "প্রিয় নাসরিন আক্তার, এই মাসে আমাদের সাথে থাকার জন্য ধন্যবাদ!"
              </p>
              <div className="flex gap-2 pt-1">
                <span className="px-3 py-1 bg-[#13B981] text-[#04281D] text-xs font-bold rounded">হ্যাঁ, পাঠান</span>
                <span className="px-3 py-1 bg-slate-700 text-slate-200 text-xs rounded">বদলান</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#172033]">সহজ ও সাশ্রয়ী প্যাকেজ</h2>
          <p className="text-sm text-slate-600 mt-2">ব্যবসার আকার অনুযায়ী প্যাকেজ বেছে নিন, যেকোনো সময় আপগ্রেড করা যাবে।</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            { name: 'Free Trial', price: '৳০', period: '১৪ দিন ফ্রি', limit: 'মাসে ১০০ অর্ডার', target: 'নতুন শুরু করার জন্য' },
            { name: 'Starter', price: '৳৪৯০', period: 'প্রতি মাস', limit: 'মাসে ১,০০০ অর্ডার + ২ স্টাফ', target: 'দ্রুত বর্ধনশীল ফেসবুক শপ' },
            { name: 'Business', price: '৳১,২৯০', period: 'প্রতি মাস', limit: 'আনলিমিটেড অর্ডার + ১০ স্টাফ + POS', target: 'পূর্ণাঙ্গ ই-কমার্স ও শোরুম', featured: true },
            { name: 'Enterprise', price: '৳২,৯৯০', period: 'প্রতি মাস', limit: 'মাল্টি-স্টোর + ডেডিকেটেড API', target: 'বড় ব্র্যান্ড ও টিম' },
          ].map((plan) => (
            <div
              key={plan.name}
              className={`rounded-2xl p-6 bg-white border flex flex-col justify-between ${
                plan.featured ? 'border-[#07865F] ring-1 ring-[#07865F]' : 'border-[#E5E7EB]'
              }`}
            >
              <div>
                <p className="text-sm font-bold text-[#07865F]">{plan.name}</p>
                <p className="text-xs text-slate-500 mt-0.5">{plan.target}</p>
                <p className="text-3xl font-bold font-mono-num text-[#172033] mt-4">{plan.price}</p>
                <p className="text-xs text-slate-500">{plan.period}</p>
                <p className="text-sm text-slate-700 mt-4 pt-4 border-t border-[#E5E7EB] font-medium">
                  {plan.limit}
                </p>
              </div>
              <Link
                to="/register"
                className={`mt-6 text-center py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                  plan.featured
                    ? 'bg-[#07865F] text-white hover:bg-[#066d4d]'
                    : 'bg-slate-100 text-[#172033] hover:bg-slate-200'
                }`}
              >
                শুরু করুন
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Testimonials */}
      <section className="py-12 bg-white border-y border-[#E5E7EB] px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl font-bold text-center text-[#172033] mb-8">বাংলাদেশি উদ্যোক্তাদের অভিজ্ঞতা</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                name: 'রাকিব হাসান',
                role: 'স্বত্বাধিকারী, রাকিব ফ্যাশন হাউস (ঢাকা)',
                quote: 'আগে প্রতিদিন রাত ১২টা পর্যন্ত এক্সেলে কুরিয়ারের টাকা মেলাতে হতো। এখন এক ক্লিকেই বুকিং আর অটো COD হিসাব হয়ে যায়।',
              },
              {
                name: 'সাবিনা ইয়াসমিন',
                role: 'প্রতিষ্ঠাতা, নীলপদ্ম বুটিক (চট্টগ্রাম)',
                quote: 'কনফার্মেশন ডেস্ক ও ফ্রড চেক ব্যবহার করার পর আমাদের রিটার্ন রেট ১৮% থেকে কমে ৭%-এ নেমে এসেছে।',
              },
              {
                name: 'মেহেদী হাসান',
                role: 'ম্যানেজার, আরবান লেদার বিডি (গাজীপুর)',
                quote: 'আলো AI-কে বাংলায় জিজ্ঞেস করলেই বলে দেয় কোন প্রোডাক্টের স্টক কমছে আর এই মাসের নিট লাভ কত।',
              },
            ].map((t) => (
              <div key={t.name} className="p-5 rounded-xl border border-[#E5E7EB] bg-[#FAF9F6]">
                <p className="text-sm text-slate-700 leading-relaxed">"{t.quote}"</p>
                <div className="mt-4 pt-3 border-t border-[#E5E7EB]">
                  <p className="text-sm font-bold text-[#172033]">{t.name}</p>
                  <p className="text-xs text-slate-500">{t.role}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-3xl mx-auto">
        <h2 className="text-2xl sm:text-3xl font-bold text-center text-[#172033] mb-8">সচরাচর জিজ্ঞাসিত প্রশ্ন (FAQ)</h2>
        <div className="space-y-3">
          {FAQS.map((item, idx) => (
            <div key={item.q} className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                className="w-full px-5 py-4 flex items-center justify-between text-left font-semibold text-sm sm:text-base text-[#172033]"
              >
                <span>{item.q}</span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-500 transition-transform ${openFaq === idx ? 'rotate-180' : ''}`}
                />
              </button>
              {openFaq === idx && (
                <div className="px-5 pb-4 text-sm text-slate-600 leading-relaxed border-t border-[#E5E7EB] pt-3">
                  {item.a}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#080E1A] text-slate-300 py-12 px-4 sm:px-6 lg:px-8 border-t border-white/10">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-8">
          <div>
            <BrandLogo variant="light" />
            <p className="text-xs text-slate-400 mt-3 leading-relaxed">
              বাংলাদেশের অনলাইন সেলার ও রিটেইল ব্যবসায়ীদের জন্য পূর্ণাঙ্গ Multi-Tenant ব্যবসা পরিচালনা প্ল্যাটফর্ম।
            </p>
            <p className="text-sm font-semibold text-white mt-4">WhatsApp সাপোর্ট: +880 1800-000000</p>
          </div>
          <div>
            <p className="text-sm font-bold text-emerald-400 mb-3">এক নজরে</p>
            <ul className="space-y-2 text-sm">
              <li><Link to="/" className="hover:text-white">হোম</Link></li>
              <li><Link to="/features" className="hover:text-white">ফিচারসমূহ</Link></li>
              <li><Link to="/pricing" className="hover:text-white">মূল্য তালিকা</Link></li>
              <li><Link to="/about" className="hover:text-white">আমাদের সম্পর্কে</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-bold text-emerald-400 mb-3">সমাধান</p>
            <ul className="space-y-2 text-sm">
              <li><Link to="/plugins" className="hover:text-white">প্লাগইন ও কুরিয়ার</Link></li>
              <li><Link to="/faq" className="hover:text-white">FAQ</Link></li>
              <li><Link to="/contact" className="hover:text-white">যোগাযোগ</Link></li>
              <li><Link to="/login" className="hover:text-white">মার্চেন্ট লগইন</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-bold text-emerald-400 mb-3">নিয়মকানুন</p>
            <ul className="space-y-2 text-sm">
              <li><Link to="/privacy" className="hover:text-white">Privacy Policy</Link></li>
              <li><Link to="/terms" className="hover:text-white">Terms & Conditions</Link></li>
            </ul>
          </div>
        </div>
        <div className="max-w-7xl mx-auto mt-10 pt-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
          <span>© ২০২৬ ShopManager BD. সর্বস্বত্ব সংরক্ষিত।</span>
          <span>আপনার পুরো ব্যবসা, এক জায়গায়।</span>
        </div>
      </footer>
    </div>
  );
};
