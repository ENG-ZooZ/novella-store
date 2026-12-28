
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  LogOut,
  LockKeyhole,
  ShoppingBag,
  Truck,
  CreditCard,
  ShieldCheck,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  UserRound,
  Mail,
  Phone,
  CheckCircle2,
  Package,
  CalendarDays,
  ChevronRight,
  Clock3,
} from 'lucide-react';

import { useStore } from '../context/StoreContext';
import type {
  Order,
  UserProfile,
} from '../types';

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

type PasswordFieldProps = {
  value: string;
  onChange: (value: string) => void;
  label: string;
  visible: boolean;
  onToggle: () => void;
  autoComplete: string;
  isArabic: boolean;
};

function PasswordField({
  value,
  onChange,
  label,
  visible,
  onToggle,
  autoComplete,
  isArabic,
}: PasswordFieldProps) {
  return (
    <div dir={isArabic ? 'rtl' : 'ltr'}>
      <label className="block text-[10px] font-semibold tracking-[0.17em] uppercase text-[#746B61] mb-2">
        {label}
      </label>

      <div className="relative">
        <LockKeyhole className={`absolute ${isArabic ? 'right-4' : 'left-4'} top-1/2 -translate-y-1/2 w-4 h-4 text-[#A69B8E]`} />

        <input
          type={visible ? 'text' : 'password'}
          required
          minLength={8}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={isArabic ? "أدخل كلمة المرور" : "Enter your password"}
          className={`w-full min-h-[50px] px-4 py-3 ${isArabic ? 'pr-11 pl-12 text-right' : 'pl-11 pr-12'} bg-[#FAF8F4] border border-[#D9CCBA] text-sm text-[#211D19] outline-none transition-all placeholder:text-[#A69B8E] focus:border-[#C6A15B] focus:bg-white focus:ring-2 focus:ring-[#C6A15B]/10`}
        />

        <button
          type="button"
          onClick={onToggle}
          aria-label={visible ? (isArabic ? 'إخفاء كلمة المرور' : 'Hide password') : (isArabic ? 'إظهار كلمة المرور' : 'Show password')}
          className={`absolute ${isArabic ? 'left-3' : 'right-3'} top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-[#82796F] hover:text-[#211D19]`}
        >
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
    </div>
  );
}

type OrderPaymentInfo = Order & {
  payment_method?: string | null;
  paymentMethod?: string | null;
  currency?: string | null;
};

function getPaymentMethodLabel(order: Order, isArabic: boolean): string {
  const paymentOrder = order as OrderPaymentInfo;

  const method = String(
    paymentOrder.payment_method ??
      paymentOrder.paymentMethod ??
      ''
  )
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

  switch (method) {
    case 'cod':
    case 'cash_on_delivery':
    case 'cash':
      return isArabic ? 'الدفع عند الاستلام' : 'Cash on Delivery';

    case 'instapay':
      return isArabic ? 'إنستا باي' : 'InstaPay';

    case 'wallet':
    case 'cash_wallet':
    case 'mobile_wallet':
      return isArabic ? 'المحفظة الإلكترونية' : 'Cash Wallet';

    default:
      return method
        ? method
            .replace(/_/g, ' ')
            .replace(/\b\w/g, (char) => char.toUpperCase())
        : (isArabic ? 'غير محدد' : 'Not specified');
  }
}

function formatOrderAmount(order: Order): string {
  const amount = Number(order.total_amount ?? 0);

  return new Intl.NumberFormat('en-EG', {
    style: 'currency',
    currency: 'EGP',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

function getOrderStatus(status: unknown, isArabic: boolean) {
  const value = String(status || 'pending').toLowerCase();

  if (['delivered', 'completed'].includes(value)) {
    return {
      label: isArabic ? 'تم التوصيل' : 'Delivered',
      className: 'bg-[#EAF3EC] text-[#386747] border-[#D5E7D9]',
      icon: CheckCircle2,
    };
  }

  if (['shipped', 'out_for_delivery', 'out for delivery'].includes(value)) {
    return {
      label: isArabic ? (value === 'shipped' ? 'تم الشحن' : 'خرج للتوصيل') : (value === 'shipped' ? 'Shipped' : 'Out for delivery'),
      className: 'bg-[#EEF2F8] text-[#49617F] border-[#DCE5F0]',
      icon: Truck,
    };
  }

  if (['cancelled', 'canceled', 'returned'].includes(value)) {
    return {
      label: isArabic ? ({ cancelled: 'ملغي', canceled: 'ملغي', returned: 'مرتجع' }[value] || 'ملغي') : value.charAt(0).toUpperCase() + value.slice(1),
      className: 'bg-[#FBEDEC] text-[#9B4942] border-[#F0D9D6]',
      icon: Package,
    };
  }

  if (['processing', 'confirmed'].includes(value)) {
    return {
      label: isArabic ? (value === 'processing' ? 'قيد التجهيز' : 'تم التأكيد') : value.charAt(0).toUpperCase() + value.slice(1),
      className: 'bg-[#F7F0E2] text-[#96733A] border-[#EADFC7]',
      icon: Package,
    };
  }

  return {
    label: isArabic ? 'قيد الانتظار' : 'Pending',
    className: 'bg-[#F5F0E8] text-[#8A7554] border-[#E7DCCB]',
    icon: Clock3,
  };
}

function getPaymentStatus(paymentStatus: unknown, isArabic: boolean) {
  const value = String(paymentStatus || 'pending').toLowerCase();

  if (['paid', 'completed', 'success', 'collected'].includes(value)) {
    return {
      label: isArabic ? 'تم الدفع' : 'Paid',
      className: 'text-[#386747]',
    };
  }

  if (['failed', 'refunded', 'cancelled', 'canceled'].includes(value)) {
    return {
      label: isArabic ? ({ failed: 'فشل الدفع', refunded: 'تم رد المبلغ', cancelled: 'ملغي', canceled: 'ملغي' }[value] || 'غير ناجح') : value.charAt(0).toUpperCase() + value.slice(1),
      className: 'text-[#9B4942]',
    };
  }

  return {
    label: isArabic ? 'قيد الانتظار' : 'Pending',
    className: 'text-[#96733A]',
  };
}

export function AccountPage() {
  const { i18n } = useTranslation();
  const isArabic = i18n.language.toLowerCase().startsWith('ar');

  const {
    currentPath,
    customerToken,
    customer,
    setCustomerSession,
    apiFetch,
    navigate,
    showToast,
  } = useStore();

  const qs = currentPath.includes('?')
    ? currentPath.split('?')[1]
    : '';

  const urlParams = new URLSearchParams(qs);
  const urlResetToken = urlParams.get('resetToken') || '';
  const requestedReturnTo = urlParams.get('returnTo') || '';

  const postAuthRedirect =
    requestedReturnTo === '/checkout' ? '/checkout' : '';

  const isCheckoutFlow = postAuthRedirect === '/checkout';

  const [authMode, setAuthMode] = useState<AuthMode>(() =>
    urlResetToken ? 'reset' : 'login'
  );

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetTokenInput, setResetTokenInput] = useState(urlResetToken);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [authError, setAuthError] = useState('');
  const [authInfo, setAuthInfo] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<'orders' | 'profile'>('orders');

  const [orders, setOrders] = useState<Order[]>([]);

  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const inputClass =
    'w-full min-h-[50px] px-4 py-3 bg-[#FAF8F4] border border-[#D9CCBA] text-sm text-[#211D19] outline-none transition-all placeholder:text-[#A69B8E] focus:border-[#C6A15B] focus:bg-white focus:ring-2 focus:ring-[#C6A15B]/10';

  const labelClass =
    'block text-[10px] font-semibold tracking-[0.17em] uppercase text-[#746B61] mb-2';

  useEffect(() => {
    if (urlResetToken) {
      setResetTokenInput(urlResetToken);
      setAuthMode('reset');
      setAuthError('');
      setAuthInfo((isArabic ? 'أدخل كلمة المرور الجديدة بالأسفل.' : 'Enter your new password below.'));
    }
  }, [urlResetToken]);

  const changeAuthMode = (mode: AuthMode) => {
    setAuthMode(mode);
    setAuthError('');
    setAuthInfo('');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
  };

  const loadAccountData = useCallback(async () => {
    if (!customerToken) return;

    try {
      const data = await apiFetch<{
        user: UserProfile;
        orders: Order[];
      }>('/api/auth/me');

      setProfileName(data.user?.fullName || '');
      setProfilePhone(data.user?.phone || '');

      setOrders(
        (Array.isArray(data.orders) ? data.orders : []).map((order) => ({
          ...order,
          total_amount: Number(order.total_amount ?? 0),
          items: Array.isArray(order.items) ? order.items : [],
        }))
      );
    } catch {
      setCustomerSession(null, null);
    }
  }, [apiFetch, customerToken, setCustomerSession]);

  useEffect(() => {
    void loadAccountData();
  }, [loadAccountData]);

  const handleAuthSubmit = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    if (submitting) return;

    setAuthError('');
    setAuthInfo('');

    if (authMode === 'register' || authMode === 'reset') {
      if (password !== confirmPassword) {
        setAuthError((isArabic ? 'كلمتا المرور غير متطابقتين. حاول مرة أخرى.' : 'The passwords do not match. Please try again.'));
        return;
      }

      if (password.length < 8) {
        setAuthError(
          (isArabic ? 'يجب ألا تقل كلمة المرور عن 8 أحرف.' : 'Your password must be at least 8 characters long.')
        );
        return;
      }
    }

    if (authMode === 'forgot' && !email.trim()) {
      setAuthError((isArabic ? 'من فضلك أدخل بريدك الإلكتروني.' : 'Please enter your email address.'));
      return;
    }

    if (authMode === 'reset' && !resetTokenInput.trim()) {
      setAuthError(
        (isArabic ? 'رمز إعادة تعيين كلمة المرور غير موجود. افتح الرابط المرسل إلى بريدك الإلكتروني.' : 'Your reset token is missing. Please open the reset link from your email.')
      );
      return;
    }

    setSubmitting(true);

    try {
      if (authMode === 'login') {
        const res = await apiFetch<{
          token: string;
          user: UserProfile;
        }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            email: email.trim(),
            password,
          }),
        });

        setCustomerSession(res.token, res.user);
        showToast((isArabic ? `مرحبًا بعودتك، ${res.user.fullName}.` : `Welcome back, ${res.user.fullName}.`));

        if (postAuthRedirect) navigate(postAuthRedirect);
      } else if (authMode === 'register') {
        const res = await apiFetch<{
          token: string;
          user: UserProfile;
        }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            fullName: fullName.trim(),
            email: email.trim(),
            phone: phone.trim(),
            password,
          }),
        });

        setCustomerSession(res.token, res.user);
        showToast((isArabic ? 'تم إنشاء حسابك في NOVELLA بنجاح.' : 'Your NOVELLA account has been created.'));

        if (postAuthRedirect) navigate(postAuthRedirect);
      } else if (authMode === 'forgot') {
        const res = await apiFetch<{
          message?: string;
          resetToken?: string;
        }>('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({
            email: email.trim(),
          }),
        });

        if (res.resetToken) {
          setResetTokenInput(res.resetToken);
          setAuthMode('reset');
          setAuthInfo(
            res.message ||
              (isArabic ? 'رمز إعادة التعيين جاهز. أدخل كلمة المرور الجديدة بالأسفل.' : 'Your reset token is ready. Enter your new password below.')
          );
        } else {
          setAuthInfo(
            res.message ||
              (isArabic ? 'إذا كان هناك حساب مرتبط بهذا البريد، فستصلك تعليمات إعادة تعيين كلمة المرور.' : 'If an account exists for this email, password reset instructions have been sent.')
          );
        }
      } else if (authMode === 'reset') {
        const res = await apiFetch<{ message?: string }>(
          '/api/auth/reset-password',
          {
            method: 'POST',
            body: JSON.stringify({
              token: resetTokenInput.trim(),
              newPassword: password,
            }),
          }
        );

        setPassword('');
        setConfirmPassword('');
        setShowPassword(false);
        setShowConfirmPassword(false);
        setAuthMode('login');

        setAuthInfo(
          res.message ||
            (isArabic ? 'تم تغيير كلمة المرور بنجاح. يمكنك تسجيل الدخول الآن.' : 'Your password has been reset successfully. You can now sign in.')
        );
      }
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : (isArabic ? 'حدث خطأ أثناء التحقق من بياناتك. حاول مرة أخرى.' : 'Authentication error. Please try again.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateProfile = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    try {
      const res = await apiFetch<{ user: UserProfile }>(
        '/api/auth/profile',
        {
          method: 'PUT',
          body: JSON.stringify({
            fullName: profileName.trim(),
            phone: profilePhone.trim(),
          }),
        }
      );

      setCustomerSession(customerToken, res.user);
      showToast((isArabic ? 'تم تحديث بيانات حسابك بنجاح.' : 'Your profile has been updated.'));
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : (isArabic ? 'تعذر حفظ بيانات الحساب.' : 'Unable to save profile.'),
        'error'
      );
    }
  };

  const handleChangePassword = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    if (newPassword.length < 8) {
      showToast(
        (isArabic ? 'يجب ألا تقل كلمة المرور الجديدة عن 8 أحرف.' : 'Your new password must be at least 8 characters long.'),
        'error'
      );
      return;
    }

    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });

      setCurrentPassword('');
      setNewPassword('');
      showToast((isArabic ? 'تم تحديث كلمة المرور بنجاح.' : 'Password updated successfully.'));
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : (isArabic ? 'تعذر تحديث كلمة المرور.' : 'Unable to update password.'),
        'error'
      );
    }
  };

  if (!customerToken || !customer) {
    const heading =
      authMode === 'login'
        ? (isArabic ? 'مرحبًا بعودتك' : 'Welcome back')
        : authMode === 'register'
          ? (isArabic ? 'أنشئ حسابك' : 'Create your account')
          : authMode === 'reset'
            ? (isArabic ? 'تعيين كلمة مرور جديدة' : 'Set a new password')
            : (isArabic ? 'هل نسيت كلمة المرور؟' : 'Forgot your password?');

    const description =
      authMode === 'login'
        ? isCheckoutFlow
          ? (isArabic ? 'سجّل الدخول لمتابعة خطوات التوصيل والدفع.' : 'Sign in to continue to delivery and payment.')
          : (isArabic ? 'سجّل الدخول للوصول إلى حسابك الخاص في NOVELLA.' : 'Sign in to access your private NOVELLA account.')
        : authMode === 'register'
          ? (isArabic ? 'أنشئ حسابك لتستمتع بتجربة شراء أسهل وأسرع.' : 'Create your account for a smoother checkout experience.')
          : authMode === 'reset'
            ? (isArabic ? 'اختر كلمة مرور جديدة للحفاظ على أمان حسابك.' : 'Choose a new password to secure your account.')
            : (isArabic ? 'أدخل بريدك الإلكتروني وسنرسل إليك تعليمات إعادة تعيين كلمة المرور.' : 'Enter your email address and we will send you instructions to reset your password.');

    return (
      <div lang={isArabic ? "ar" : "en"} dir={isArabic ? "rtl" : "ltr"} className="min-h-[75vh] bg-[#F5F0E8] px-4 py-10 sm:px-6 sm:py-16">
        <div className="max-w-[760px] mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-5 mb-8">
            <div>
              <div className="flex items-center gap-2 text-[10px] tracking-[0.24em] uppercase text-[#9A815B] font-semibold mb-3">
                <ShoppingBag size={14} />
                <span>
                  {isCheckoutFlow
                    ? (isArabic ? 'NOVELLA / إتمام الطلب' : 'NOVELLA / CHECKOUT')
                    : (isArabic ? 'NOVELLA / الحساب' : 'NOVELLA / ACCOUNT')}
                </span>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl text-[#211D19]">
                {isCheckoutFlow
                  ? (isArabic ? 'رحلتك معنا... تبدأ ببساطة وأناقة.' : 'Your journey, beautifully simple.')
                  : (isArabic ? 'مساحة عملائنا الخاصة' : 'Private Client Access')}
              </h1>

              <p className="text-sm text-[#82796F] mt-2 max-w-xl leading-6">
                {isCheckoutFlow
                  ? (isArabic ? 'بعض التفاصيل البسيطة قبل تجهيز طلبك وإرساله إليك.' : 'A few details before your order is on its way.')
                  : (isArabic ? 'مساحتك الخاصة لمتابعة طلباتك وبياناتك وعمليات التوصيل.' : 'Your personal space for orders, details and delivery.')}
              </p>
            </div>

            <div className="inline-flex items-center gap-2 self-start sm:self-auto border border-[#C7B49D]/70 bg-white/60 px-4 py-3 text-[10px] tracking-[0.14em] uppercase text-[#51483E]">
              <ShieldCheck size={17} className="text-[#A88950]" />
              <span>{isArabic ? 'دخول آمن إلى حسابك' : 'Secure account access'}</span>
            </div>
          </div>

          {isCheckoutFlow && (
            <div className="bg-white border border-[#D9CCBA]/80 px-5 py-5 sm:px-8 mb-5">
              <div className="grid grid-cols-3 gap-3">
                {[
                  { number: '01', title: isArabic ? 'الحساب' : 'Account', icon: UserRound, active: true },
                  { number: '02', title: isArabic ? 'التوصيل' : 'Delivery', icon: Truck, active: false },
                  { number: '03', title: isArabic ? 'الدفع' : 'Payment', icon: CreditCard, active: false },
                ].map((step) => {
                  const StepIcon = step.icon;

                  return (
                    <div key={step.number}>
                      <div className="flex items-center gap-2 sm:gap-3">
                        <div
                          className={`w-9 h-9 sm:w-10 sm:h-10 shrink-0 flex items-center justify-center border ${
                            step.active
                              ? 'bg-[#211D19] border-[#211D19] text-[#F5F0E8]'
                              : 'bg-[#FAF8F4] border-[#E5DDD2] text-[#A69B8E]'
                          }`}
                        >
                          {step.active ? (
                            <CheckCircle2 size={17} />
                          ) : (
                            <StepIcon size={16} />
                          )}
                        </div>

                        <div className="min-w-0">
                          <p className="text-[9px] tracking-[0.14em] text-[#A18A65]">
                            {isArabic ? 'الخطوة' : 'STEP'} {step.number}
                          </p>
                          <p className={`text-[11px] sm:text-xs mt-0.5 ${
                            step.active
                              ? 'font-semibold text-[#211D19]'
                              : 'text-[#A69B8E]'
                          }`}>
                            {step.title}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="h-px bg-[#E9E1D7] mt-5">
                <div className="h-px w-1/3 bg-[#C6A15B]" />
              </div>
            </div>
          )}

          <section className="bg-white border border-[#D9CCBA] shadow-[0_18px_55px_rgba(33,29,25,0.07)]">
            <div className="bg-[#211D19] px-6 sm:px-10 py-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 border border-[#C6A15B]/50 flex items-center justify-center">
                  <ShoppingBag size={16} className="text-[#C6A15B]" />
                </div>

                <div>
                  <p className="text-sm tracking-[0.2em] text-[#F5F0E8] font-medium">
                    NOVELLA
                  </p>
                  <p className="text-[9px] tracking-[0.17em] text-[#A69B8E] uppercase mt-1">
                    {isArabic ? 'فن العطور' : 'The Art of Fragrance'}
                  </p>
                </div>
              </div>

              <div className="hidden sm:flex items-center gap-2 text-[9px] tracking-[0.13em] uppercase text-[#C7BEB2]">
                <LockKeyhole size={13} className="text-[#C6A15B]" />
                <span>{isArabic ? 'دخول آمن' : 'Secure Access'}</span>
              </div>
            </div>

            <div className="px-6 py-8 sm:px-12 sm:py-11">
              <div className="max-w-[440px] mx-auto">
                <div className="mb-7">
                  <p className="text-[10px] tracking-[0.2em] uppercase text-[#A88950] font-semibold mb-2">
                    {authMode === 'login'
                      ? (isArabic ? 'تسجيل دخول العملاء' : 'CLIENT SIGN IN')
                      : authMode === 'register'
                        ? (isArabic ? 'عميل جديد' : 'NEW CLIENT')
                        : authMode === 'reset'
                          ? (isArabic ? 'أمان الحساب' : 'ACCOUNT SECURITY')
                          : (isArabic ? 'استعادة الحساب' : 'ACCOUNT RECOVERY')}
                  </p>

                  <h2 className="font-display text-3xl sm:text-4xl text-[#211D19]">
                    {heading}
                  </h2>

                  <p className="text-sm text-[#82796F] mt-2 leading-6">
                    {description}
                  </p>
                </div>

                {(authMode === 'login' || authMode === 'register') && (
                  <div className="grid grid-cols-2 border-b border-[#E8E0D6] mb-7">
                    <button
                      type="button"
                      onClick={() => changeAuthMode('login')}
                      className={`min-h-[46px] border-b-2 text-[10px] tracking-[0.17em] uppercase transition-colors ${
                        authMode === 'login'
                          ? 'border-[#211D19] text-[#211D19] font-semibold'
                          : 'border-transparent text-[#A69B8E] hover:text-[#211D19]'
                      }`}
                    >
                      {isArabic ? 'تسجيل الدخول' : 'Sign In'}
                    </button>

                    <button
                      type="button"
                      onClick={() => changeAuthMode('register')}
                      className={`min-h-[46px] border-b-2 text-[10px] tracking-[0.17em] uppercase transition-colors ${
                        authMode === 'register'
                          ? 'border-[#211D19] text-[#211D19] font-semibold'
                          : 'border-transparent text-[#A69B8E] hover:text-[#211D19]'
                      }`}
                    >
                      {isArabic ? 'إنشاء حساب' : 'Create Account'}
                    </button>
                  </div>
                )}

                {authError && (
                  <div role="alert" className="mb-5 p-4 border border-[#991B1B]/25 bg-[#991B1B]/5 text-sm text-[#991B1B] leading-6">
                    {authError}
                  </div>
                )}

                {authInfo && (
                  <div role="status" className="mb-5 p-4 border border-[#C6A15B]/50 bg-[#F5F0E8] text-sm text-[#51483E] leading-6">
                    {authInfo}
                  </div>
                )}

                <form onSubmit={handleAuthSubmit} className="space-y-5">
                  {authMode === 'register' && (
                    <>
                      <div>
                        <label className={labelClass}>{isArabic ? 'الاسم بالكامل' : 'Full Name'}</label>
                        <div className="relative">
                          <UserRound className={`absolute ${isArabic ? 'right-4' : 'left-4'} top-1/2 -translate-y-1/2 w-4 h-4 text-[#A69B8E]`} />
                          <input
                            type="text"
                            required
                            autoComplete="name"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder={isArabic ? "اكتب اسمك بالكامل" : "Your full name"}
                            className={`${inputClass} ${isArabic ? 'pr-11 text-right' : 'pl-11'}`}
                          />
                        </div>
                      </div>

                      <div>
                        <label className={labelClass}>{isArabic ? 'رقم الهاتف' : 'Phone Number'}</label>
                        <div className="relative">
                          <Phone className={`absolute ${isArabic ? 'right-4' : 'left-4'} top-1/2 -translate-y-1/2 w-4 h-4 text-[#A69B8E]`} />
                          <input
                            type="tel"
                            autoComplete="tel"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder={isArabic ? "اكتب رقم هاتفك" : "Your phone number"}
                            className={`${inputClass} ${isArabic ? 'pr-11 text-right' : 'pl-11'}`}
                          />
                        </div>
                      </div>
                    </>
                  )}

                  {authMode === 'reset' && (
                    <div>
                      <label className={labelClass}>{isArabic ? 'رمز إعادة التعيين' : 'Reset Token'}</label>
                      <input
                        type="text"
                        required
                        value={resetTokenInput}
                        onChange={(e) => setResetTokenInput(e.target.value)}
                        placeholder={isArabic ? "أدخل رمز إعادة التعيين" : "Enter your reset token"}
                        className={inputClass}
                      />
                      <p className="text-[11px] text-[#82796F] mt-2 leading-5">
                        {isArabic ? 'ستجد هذا الرمز عادةً داخل رابط إعادة تعيين كلمة المرور المرسل إلى بريدك الإلكتروني.' : 'This token is normally included in the password reset link sent to your email.'}
                      </p>
                    </div>
                  )}

                  {authMode !== 'reset' && (
                    <div>
                      <label className={labelClass}>{isArabic ? 'البريد الإلكتروني' : 'Email Address'}</label>
                      <div className="relative">
                        <Mail className={`absolute ${isArabic ? 'right-4' : 'left-4'} top-1/2 -translate-y-1/2 w-4 h-4 text-[#A69B8E]`} />
                        <input
                          type="email"
                          required
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="name@example.com"
                          className={`${inputClass} ${isArabic ? 'pr-11 text-right' : 'pl-11'}`}
                        />
                      </div>
                    </div>
                  )}

                  {authMode !== 'forgot' && (
                    <>
                      <PasswordField
                        label={authMode === 'reset' ? (isArabic ? 'كلمة المرور الجديدة (8 أحرف على الأقل)' : 'New Password (Minimum 8 Characters)') : (isArabic ? 'كلمة المرور' : 'Password')}
                        value={password}
                        onChange={setPassword}
                        visible={showPassword}
                        onToggle={() => setShowPassword((value) => !value)}
                        autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                        isArabic={isArabic}
                      />

                      {(authMode === 'register' || authMode === 'reset') && (
                        <PasswordField
                          label={isArabic ? "تأكيد كلمة المرور" : "Confirm Password"}
                          value={confirmPassword}
                          onChange={setConfirmPassword}
                          visible={showConfirmPassword}
                          onToggle={() => setShowConfirmPassword((value) => !value)}
                          autoComplete="new-password"
                          isArabic={isArabic}
                        />
                      )}

                      {(authMode === 'register' || authMode === 'reset') && (
                        <p className="flex items-center gap-2 text-[11px] text-[#82796F]">
                          <ShieldCheck size={14} className="text-[#A88950] shrink-0" />
                          {isArabic ? 'استخدم 8 أحرف على الأقل، وتأكد من تطابق كلمتي المرور.' : 'Use at least 8 characters and make both passwords match.'}
                        </p>
                      )}
                    </>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[52px] px-5 bg-[#211D19] text-white text-[10px] tracking-[0.2em] uppercase font-semibold flex items-center justify-center gap-3 transition-all hover:bg-[#C6A15B] hover:text-[#211D19] disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <span>
                      {submitting
                        ? (isArabic ? 'يرجى الانتظار...' : 'Please Wait...')
                        : authMode === 'login'
                          ? isCheckoutFlow
                            ? (isArabic ? 'متابعة إلى إتمام الطلب' : 'Continue to Checkout')
                            : (isArabic ? 'تسجيل الدخول' : 'Sign In')
                          : authMode === 'register'
                            ? (isArabic ? 'إنشاء حسابي' : 'Create My Account')
                            : authMode === 'reset'
                              ? (isArabic ? 'حفظ كلمة المرور الجديدة' : 'Save New Password')
                              : (isArabic ? 'إرسال رابط إعادة التعيين' : 'Request Reset Link')}
                    </span>
                    {!submitting && (isArabic ? <ArrowLeft size={16} /> : <ArrowRight size={16} />)}
                  </button>
                </form>

                {authMode === 'login' && (
                  <div className="mt-5 text-center">
                    <button
                      type="button"
                      onClick={() => changeAuthMode('forgot')}
                      className="min-h-[40px] px-3 text-xs text-[#82796F] hover:text-[#A88950] underline underline-offset-4"
                    >
                      {isArabic ? 'هل نسيت كلمة المرور؟' : 'Forgot your password?'}
                    </button>
                  </div>
                )}

                {(authMode === 'forgot' || authMode === 'reset') && (
                  <button
                    type="button"
                    onClick={() => changeAuthMode('login')}
                    className="mt-5 min-h-[42px] flex items-center justify-center gap-2 mx-auto text-xs text-[#82796F] hover:text-[#211D19]"
                  >
                    {isArabic ? <ArrowRight size={14} /> : <ArrowLeft size={14} />}
                    {isArabic ? 'العودة إلى تسجيل الدخول' : 'Back to Sign In'}
                  </button>
                )}

                <div className="mt-8 pt-5 border-t border-[#E8E0D6] flex items-center justify-center gap-2 text-[10px] tracking-[0.12em] uppercase text-[#9B9185]">
                  <LockKeyhole size={13} />
                  <span>{isArabic ? 'مساحة عملائنا الخاصة' : 'Private Client Access'}</span>
                </div>
              </div>
            </div>

            <div className="h-1 bg-[#211D19]">
              <div className="h-full w-1/4 bg-[#C6A15B]" />
            </div>
          </section>

          <p className="text-center text-[10px] tracking-[0.12em] text-[#A69B8E] mt-6">
            NOVELLA — {isArabic ? 'فن العطور' : 'THE ART OF FRAGRANCE'}
          </p>
        </div>
      </div>
    );
  }

  const deliveredOrders = orders.filter((order) =>
    ['delivered', 'completed'].includes(String(order.status).toLowerCase())
  ).length;

  return (
    <div lang={isArabic ? "ar" : "en"} dir={isArabic ? "rtl" : "ltr"} className="min-h-screen bg-[#F7F3ED]">
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-9 sm:py-12 lg:py-16">

        {/* Account Header */}
        <section className="relative overflow-hidden bg-[#211D19] text-[#F5F0E8] px-6 sm:px-9 lg:px-12 py-8 sm:py-10 mb-7 shadow-[0_15px_45px_rgba(33,29,25,0.10)]">
          <div className="absolute right-0 top-0 w-64 h-64 rounded-full border border-[#C6A15B]/10 translate-x-1/3 -translate-y-1/3" />
          <div className="absolute right-10 bottom-0 w-40 h-40 rounded-full border border-[#C6A15B]/10 translate-y-1/2" />

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-7">
            <div className="flex items-center gap-5 min-w-0">
              <div className="w-16 h-16 sm:w-[76px] sm:h-[76px] shrink-0 flex items-center justify-center border border-[#C6A15B]/50 bg-[#C6A15B]/10">
                <UserRound className="w-7 h-7 sm:w-8 sm:h-8 text-[#C6A15B]" strokeWidth={1.3} />
              </div>

              <div className="min-w-0">
                <p className="text-[10px] sm:text-[11px] tracking-[0.25em] uppercase text-[#C6A15B] font-medium mb-2">
                  {isArabic ? 'حساب العميل الخاص' : 'Private Client Account'}
                </p>

                <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] leading-tight break-words">
                  {customer.fullName}
                </h1>

                <p className="text-sm text-[#C9BFB2] mt-2 break-all">
                  {customer.email}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setCustomerSession(null, null);
                showToast((isArabic ? 'تم تسجيل خروجك من الحساب.' : 'Signed out of your account.'));
              }}
              className="inline-flex items-center justify-center gap-3 min-h-[46px] px-6 border border-[#C6A15B]/60 text-[10px] tracking-[0.18em] uppercase text-[#F5F0E8] hover:bg-[#C6A15B] hover:text-[#211D19] transition-all self-start md:self-center"
            >
              <LogOut size={16} />
              {isArabic ? 'تسجيل الخروج' : 'Sign Out'}
            </button>
          </div>

          <div className="relative z-10 mt-8 pt-5 border-t border-white/10 flex flex-wrap items-center gap-x-7 gap-y-3 text-[10px] tracking-[0.12em] uppercase text-[#C9BFB2]">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck size={14} className="text-[#C6A15B]" />
              {isArabic ? 'منطقة عملاء آمنة' : 'Secure Client Area'}
            </span>

            <span className="inline-flex items-center gap-2">
              <ShoppingBag size={14} className="text-[#C6A15B]" />
              {orders.length} {isArabic ? 'طلب' : (orders.length === 1 ? 'Order' : 'Orders')}
            </span>
          </div>
        </section>

        {/* Account Overview */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mb-8">
          <div className="bg-white border border-[#E4DACE] p-5 flex items-center gap-4">
            <div className="w-11 h-11 flex items-center justify-center bg-[#F5F0E8] text-[#A88950]">
              <ShoppingBag size={19} />
            </div>

            <div>
              <p className="text-[9px] tracking-[0.16em] uppercase text-[#9B9185]">
                {isArabic ? 'إجمالي الطلبات' : 'Total Orders'}
              </p>
              <p className="text-2xl font-display text-[#211D19] mt-1">
                {orders.length}
              </p>
            </div>
          </div>

          <div className="bg-white border border-[#E4DACE] p-5 flex items-center gap-4">
            <div className="w-11 h-11 flex items-center justify-center bg-[#F5F0E8] text-[#A88950]">
              <CheckCircle2 size={19} />
            </div>

            <div>
              <p className="text-[9px] tracking-[0.16em] uppercase text-[#9B9185]">
                {isArabic ? 'الطلبات المستلمة' : 'Delivered Orders'}
              </p>
              <p className="text-2xl font-display text-[#211D19] mt-1">
                {deliveredOrders}
              </p>
            </div>
          </div>
        </section>

        {/* Luxury Navigation */}
        <nav className="relative mb-8" aria-label={isArabic ? "التنقل داخل الحساب" : "Account navigation"}>
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            {(
              [
                {
                  key: 'orders',
                  label: (isArabic ? 'سجل الطلبات' : 'Order History'),
                  description: (isArabic ? 'مشترياتك ومتابعة الشحنات' : 'Your purchases & tracking'),
                  count: orders.length,
                  icon: ShoppingBag,
                },
                {
                  key: 'profile',
                  label: (isArabic ? 'بياناتك الشخصية' : 'Personal Details'),
                  description: (isArabic ? 'بياناتك وأمان حسابك' : 'Your information & security'),
                  count: null,
                  icon: UserRound,
                },
              ] as const
            ).map((tab) => {
              const TabIcon = tab.icon;
              const isActive = activeTab === tab.key;

              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`group relative min-w-0 min-h-[104px] sm:min-h-[116px] overflow-hidden border p-4 sm:p-5 ${isArabic ? 'text-right' : 'text-left'} transition-all duration-300 ${
                    isActive
                      ? 'bg-[#211D19] border-[#211D19] shadow-[0_12px_28px_rgba(33,29,25,0.12)]'
                      : 'bg-white border-[#E4DACE] hover:border-[#C6A15B]/70 hover:shadow-[0_8px_24px_rgba(33,29,25,0.05)]'
                  }`}
                >
                  <span
                    className={`absolute top-0 left-0 w-full h-[3px] transition-all duration-300 ${
                      isActive
                        ? 'bg-[#C6A15B]'
                        : 'bg-transparent group-hover:bg-[#C6A15B]/50'
                    }`}
                  />

                  <span className="flex items-start justify-between gap-3">
                    <span
                      className={`w-10 h-10 sm:w-11 sm:h-11 shrink-0 flex items-center justify-center transition-colors ${
                        isActive
                          ? 'bg-[#C6A15B]/15 text-[#C6A15B]'
                          : 'bg-[#F5F0E8] text-[#A88950] group-hover:bg-[#C6A15B]/15'
                      }`}
                    >
                      <TabIcon size={19} strokeWidth={1.7} />
                    </span>

                    {tab.count !== null && (
                      <span
                        className={`min-w-7 h-7 px-2 flex items-center justify-center text-[10px] font-semibold ${
                          isActive
                            ? 'bg-white/10 text-[#F5F0E8]'
                            : 'bg-[#F5F0E8] text-[#82796F]'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </span>

                  <span className="block mt-3">
                    <span
                      className={`block text-[10px] sm:text-[11px] tracking-[0.12em] uppercase font-semibold ${
                        isActive ? 'text-[#F5F0E8]' : 'text-[#211D19]'
                      }`}
                    >
                      {tab.label}
                    </span>

                    <span
                      className={`hidden sm:block text-[11px] mt-1 ${
                        isActive ? 'text-[#C9BFB2]' : 'text-[#9B9185]'
                      }`}
                    >
                      {tab.description}
                    </span>
                  </span>

                  <ChevronRight
                    size={15}
                    className={`absolute ${isArabic ? 'rotate-180' : ''} ${isArabic ? 'left-4' : 'right-4'} bottom-4 transition-all ${
                      isActive
                        ? 'text-[#C6A15B] translate-x-0'
                        : 'text-[#B5AA9D] -translate-x-1 group-hover:translate-x-0 group-hover:text-[#A88950]'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </nav>

        {/* Orders */}
        {activeTab === 'orders' && (
          <section>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
              <div>
                <p className="text-[10px] tracking-[0.2em] uppercase text-[#A88950] font-semibold mb-1">
                  {isArabic ? 'تجربتك مع NOVELLA' : 'Your NOVELLA Experience'}
                </p>

                <h2 className="font-display text-2xl sm:text-3xl text-[#211D19]">
                  {isArabic ? 'سجل الطلبات' : 'Order History'}
                </h2>
              </div>

              <p className="text-xs text-[#8C8277]">
                {isArabic ? 'استعرض مشترياتك وتابع حالة طلباتك.' : 'Review and track your purchases.'}
              </p>
            </div>

            {orders.length === 0 ? (
              <div className="bg-white border border-[#E4DACE] px-6 py-14 sm:py-20 text-center">
                <div className="w-16 h-16 mx-auto mb-5 flex items-center justify-center bg-[#F5F0E8] text-[#A88950]">
                  <ShoppingBag size={25} strokeWidth={1.4} />
                </div>

                <p className="font-display text-2xl text-[#211D19]">
                  {isArabic ? 'لم تقم بأي طلبات حتى الآن' : 'No orders placed yet'}
                </p>

                <p className="text-sm text-[#82796F] mt-2 mb-6">
                  {isArabic ? 'عطرك المفضل القادم في انتظارك لتكتشفه.' : 'Your next favourite fragrance is waiting to be discovered.'}
                </p>

                <button
                  type="button"
                  onClick={() => navigate('/perfumes')}
                  className="min-h-[48px] px-7 py-3 bg-[#211D19] text-white text-[10px] tracking-[0.17em] uppercase hover:bg-[#C6A15B] hover:text-[#211D19] transition-colors"
                >
                  {isArabic ? 'اكتشف العطور' : 'Explore Perfumes'}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {orders.map((ord) => {
                  const status = getOrderStatus(ord.status, isArabic);
                  const payment = getPaymentStatus(ord.payment_status, isArabic);
                  const StatusIcon = status.icon;

                  return (
                    <article
                      key={ord.id}
                      className="group bg-white border border-[#E4DACE] hover:border-[#C6A15B]/70 transition-all duration-300 hover:shadow-[0_12px_35px_rgba(33,29,25,0.06)]"
                    >
                      <div className="p-5 sm:p-7">
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 mb-3">
                              <span className="text-[9px] tracking-[0.17em] uppercase text-[#A88950] font-semibold">
                                {isArabic ? 'رقم الطلب' : 'Order Reference'}
                              </span>

                              <span className="w-1 h-1 rounded-full bg-[#C6A15B]" />

                              <span className="text-[10px] text-[#9B9185]">
                                {new Date(ord.created_at).toLocaleDateString(isArabic ? 'ar-EG' : 'en-GB', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                })}
                              </span>
                            </div>

                            <h3 className="font-display text-xl sm:text-2xl text-[#211D19] break-all">
                              {ord.order_number}
                            </h3>

                            <div className="flex flex-wrap items-center gap-2 mt-4">
                              <span className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-[9px] tracking-[0.08em] uppercase ${status.className}`}>
                                <StatusIcon size={12} />
                                {status.label}
                              </span>

                              <span className="inline-flex items-center gap-1.5 border border-[#E9E2D9] bg-[#FAF8F5] px-2.5 py-1.5 text-[9px] tracking-[0.08em] uppercase text-[#746B61]">
                                <CreditCard size={12} />
                                {getPaymentMethodLabel(ord, isArabic)}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-4 text-xs text-[#82796F]">
                              <span className="inline-flex items-center gap-1.5">
                                <Package size={13} className="text-[#A88950]" />
                                {Array.isArray(ord.items) ? ord.items.length : 0} {isArabic ? 'منتج' : 'item(s)'}
                              </span>

                              <span className="inline-flex items-center gap-1.5">
                                <CalendarDays size={13} className="text-[#A88950]" />
                                {new Date(ord.created_at).toLocaleDateString(isArabic ? 'ar-EG' : undefined)}
                              </span>

                              <span className="inline-flex items-center gap-1.5">
                                {isArabic ? 'حالة الدفع:' : 'Payment:'}
                                <strong className={`font-semibold ${payment.className}`}>
                                  {payment.label}
                                </strong>
                              </span>
                            </div>
                          </div>

                          <div className={`lg:min-w-[235px] ${isArabic ? 'lg:border-r lg:border-[#EEE8DF] lg:pr-7' : 'lg:border-l lg:border-[#EEE8DF] lg:pl-7'} flex flex-row lg:flex-col items-center lg:items-end justify-between gap-4 pt-4 lg:pt-0 border-t lg:border-t-0 border-[#EEE8DF]`}>
                            <div className={isArabic ? 'lg:text-left' : 'lg:text-right'}>
                              <p className="text-[9px] tracking-[0.16em] uppercase text-[#9B9185] mb-1">
                                {isArabic ? 'إجمالي الطلب' : 'Order Total'}
                              </p>

                              <p className="text-xl sm:text-2xl font-semibold text-[#211D19] tabular-nums">
                                {formatOrderAmount(ord)}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                navigate(
                                  `/order/${encodeURIComponent(ord.order_number)}`
                                )
                              }
                              className="min-h-[45px] px-4 sm:px-5 border border-[#211D19] text-[9px] sm:text-[10px] tracking-[0.14em] uppercase text-[#211D19] inline-flex items-center justify-center gap-2 hover:bg-[#211D19] hover:text-white transition-all shrink-0"
                            >
                              {isArabic ? 'متابعة الطلب والفاتورة' : 'Track & Receipt'}
                              <ChevronRight size={14} />
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="h-[2px] bg-[#F3EEE7] group-hover:bg-[#C6A15B]/60 transition-colors" />
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Profile */}
        {activeTab === 'profile' && (
          <section>
            <div className="mb-5">
              <p className="text-[10px] tracking-[0.2em] uppercase text-[#A88950] font-semibold mb-1">
                {isArabic ? 'إعدادات الحساب' : 'Account Preferences'}
              </p>

              <h2 className="font-display text-2xl sm:text-3xl text-[#211D19]">
                {isArabic ? 'بياناتك الشخصية' : 'Personal Details'}
              </h2>

              <p className="text-xs text-[#82796F] mt-2">
                {isArabic ? 'احرص على تحديث بيانات التواصل الخاصة بك.' : 'Keep your contact information up to date.'}
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
              <form
                onSubmit={handleUpdateProfile}
                className="bg-white border border-[#E4DACE] p-5 sm:p-8 space-y-5"
              >
                <div className="flex items-center gap-3 pb-5 border-b border-[#EEE8DF]">
                  <div className="w-10 h-10 bg-[#F5F0E8] text-[#A88950] flex items-center justify-center">
                    <UserRound size={18} />
                  </div>

                  <div>
                    <h3 className="font-display text-xl text-[#211D19]">
                      {isArabic ? 'معلومات التواصل' : 'Contact Information'}
                    </h3>

                    <p className="text-[11px] text-[#82796F] mt-1">
                      {isArabic ? 'بياناتك الشخصية' : 'Your personal details'}
                    </p>
                  </div>
                </div>

                <div>
                  <label className={labelClass}>{isArabic ? 'الاسم بالكامل' : 'Full Name'}</label>

                  <input
                    type="text"
                    required
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>{isArabic ? 'رقم الهاتف' : 'Phone Number'}</label>

                  <input
                    type="tel"
                    value={profilePhone}
                    onChange={(e) => setProfilePhone(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <button
                  type="submit"
                  className="w-full sm:w-auto min-h-[48px] px-7 py-3 bg-[#211D19] text-white text-[10px] tracking-[0.16em] uppercase hover:bg-[#C6A15B] hover:text-[#211D19] transition-colors"
                >
                  {isArabic ? 'حفظ التغييرات' : 'Save Changes'}
                </button>
              </form>

              <form
                onSubmit={handleChangePassword}
                className="bg-white border border-[#E4DACE] p-5 sm:p-8 space-y-5"
              >
                <div className="flex items-center gap-3 pb-5 border-b border-[#EEE8DF]">
                  <div className="w-10 h-10 bg-[#F5F0E8] text-[#A88950] flex items-center justify-center">
                    <LockKeyhole size={18} />
                  </div>

                  <div>
                    <h3 className="font-display text-xl text-[#211D19]">
                      {isArabic ? 'أمان الحساب' : 'Account Security'}
                    </h3>

                    <p className="text-[11px] text-[#82796F] mt-1">
                      {isArabic ? 'تحديث كلمة المرور' : 'Update your password'}
                    </p>
                  </div>
                </div>

                <div>
                  <label className={labelClass}>{isArabic ? 'كلمة المرور الحالية' : 'Current Password'}</label>

                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>
                    {isArabic ? 'كلمة المرور الجديدة (8 أحرف على الأقل)' : 'New Password (Minimum 8 Characters)'}
                  </label>

                  <input
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <button
                  type="submit"
                  className="w-full sm:w-auto min-h-[48px] px-7 py-3 bg-[#211D19] text-white text-[10px] tracking-[0.16em] uppercase hover:bg-[#C6A15B] hover:text-[#211D19] transition-colors"
                >
                  {isArabic ? 'تغيير كلمة المرور' : 'Change Password'}
                </button>
              </form>
            </div>
          </section>
        )}

        {/* Footer */}
        <footer className="mt-12 pt-6 border-t border-[#DED4C7] flex flex-col sm:flex-row items-center justify-between gap-3 text-[9px] tracking-[0.16em] uppercase text-[#A69B8E]">
          <span>NOVELLA — {isArabic ? 'فن العطور' : 'The Art of Fragrance'}</span>

          <span className="inline-flex items-center gap-2">
            <ShieldCheck size={13} className="text-[#A88950]" />
            {isArabic ? 'حساب العميل الخاص' : 'Private Client Account'}
          </span>
        </footer>
      </div>
    </div>
  );
}
