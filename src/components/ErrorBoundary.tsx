import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'অপ্রত্যাশিত ত্রুটি ঘটেছে।' };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('App ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'অ্যাপ্লিকেশন লোড করতে সাময়িক সমস্যা হয়েছে। অনুগ্রহ করে পেজটি রিলোড করুন।';
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendly = 'এই তথ্যের জন্য আপনার অনুমোদন (Permission) নেই অথবা আপনার ইমেইল ভেরিফায়েড নয়।';
      } else if (this.state.message.includes('Quota exceeded')) {
        friendly = 'আজকের ফ্রি ডাটাবেজ কোটা শেষ হয়েছে। আগামীকাল কোটা রিসেট হবে।';
      }

      return (
        <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E5E7EB] rounded-xl p-6 text-center shadow-sm">
            <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-red-50 text-red-600 flex items-center justify-center font-bold text-xl">
              !
            </div>
            <h2 className="text-lg font-bold text-[#172033] mb-2">দুঃখিত, একটি সমস্যা হয়েছে</h2>
            <p className="text-sm text-slate-600 mb-5 leading-relaxed">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#07865F] hover:bg-[#066d4d] text-white text-sm font-medium rounded-lg transition-colors"
            >
              পেজ রিলোড করুন
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
