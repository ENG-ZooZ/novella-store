
import React from 'react';
import {
  MapPin,
  Phone,
  Mail,
} from 'lucide-react';

import {
  FaWhatsapp,
  FaInstagram,
  FaFacebookF,
} from 'react-icons/fa';

import { useStore } from '../context/StoreContext';
import { useTranslation } from 'react-i18next';

export function Footer() {
  const { settings } = useStore();
  const { t, i18n } = useTranslation();

  const isArabic = i18n.language.startsWith('ar');
  const brandName = settings.brand_name || 'NOVELLA';
  const brandLine = t('footer.brandLine');

  const instagramUrl =
    'https://www.instagram.com/novella.perfumes.eg?knvt=OXlyMm4zcXpodjcy';

  const facebookUrl =
    'https://www.facebook.com/profile.php?id=61594784731793';

  const whatsappGroupUrl =
    'https://chat.whatsapp.com/BsY7QI4hXPZK3amyo3ZED6?s=cl&p=a&iam=2';

  const socialLinks = [
    {
      name: 'Facebook',
      href: facebookUrl,
      icon: FaFacebookF,
      color: 'hover:text-[#1877F2]',
    },
    {
      name: 'WhatsApp',
      href: whatsappGroupUrl,
      icon: FaWhatsapp,
      color: 'hover:text-[#25D366]',
    },
    {
      name: 'Instagram',
      href: instagramUrl,
      icon: FaInstagram,
      color: 'hover:text-[#E1306C]',
    },
  ];

  return (
    <footer
      dir={isArabic ? 'rtl' : 'ltr'}
      className="relative overflow-hidden bg-[#0A0908] text-[#F5F0E8]"
    >
      {/* Top Border */}
      <div className="h-px w-full bg-gradient-to-r from-transparent via-[#C6A15B]/40 to-transparent" />

      <div className="mx-auto max-w-[1440px] px-6 sm:px-10 lg:px-16">

        {/* Main Footer */}
        <div className="grid grid-cols-1 gap-12 py-14 md:grid-cols-12 md:gap-10 lg:py-16">

          {/* Brand Section */}
          <div className="space-y-5 md:col-span-5">

            <a
              href="/"
              className="inline-block font-display text-[42px] leading-none tracking-[0.20em] text-white transition-colors duration-300 hover:text-[#C6A15B]"
            >
              {brandName}
            </a>

            <p className="text-[9px] font-medium uppercase tracking-[0.38em] text-[#C6A15B]">
              {settings.brand_slogan || brandLine}
            </p>

            <p className="max-w-[390px] text-[13px] leading-7 text-[#A9A39B]">
              {t('footer.description')}
            </p>

          </div>

          {/* Contact Section */}
          <div className="space-y-7 md:col-span-4">

            <div>
              <p className="mb-2 text-[10px] uppercase tracking-[0.32em] text-[#C6A15B]">
                {t('footer.here')}
              </p>

              <h3 className="font-display text-[27px] text-[#F5F0E8]">
                {t('footer.contact')}
              </h3>

              <div className="mt-4 h-px w-11 bg-[#C6A15B]" />
            </div>

            <div className="space-y-5">

              {/* Address */}
              <div className="flex items-start gap-4">
                <MapPin
                  size={21}
                  strokeWidth={1.7}
                  className="mt-0.5 shrink-0 text-[#C6A15B]"
                />

                <p className="text-[14px] leading-7 text-[#C7BFB4]">
                  {isArabic ? 'القاهرة، مصر' : 'Cairo, Egypt'}
                </p>
              </div>

              {/* Phone */}
              <a
                href="tel:+201061645921"
                className="group flex items-center gap-4"
              >
                <Phone
                  size={21}
                  strokeWidth={1.7}
                  className="shrink-0 text-[#C6A15B]"
                />

                <span
                  dir="ltr"
                  className="text-[14px] text-[#C7BFB4] transition-colors duration-300 group-hover:text-[#C6A15B]"
                >
                  +20 1061645921
                </span>
              </a>

              {/* Email */}
              <a
                href="mailto:info@novella.com"
                className="group flex items-center gap-4"
              >
                <Mail
                  size={21}
                  strokeWidth={1.7}
                  className="shrink-0 text-[#C6A15B]"
                />

                <span
                  dir="ltr"
                  className="break-all text-[14px] text-[#C7BFB4] transition-colors duration-300 group-hover:text-[#C6A15B]"
                >
                  ahmedatia01061645@gmail.com
                </span>
              </a>

            </div>
          </div>

          {/* Social Media */}
          <div className="space-y-7 md:col-span-3">

            <div>
              <p className="mb-2 text-[10px] uppercase tracking-[0.32em] text-[#C6A15B]">
                {t('footer.connected')}
              </p>

              <h3 className="font-display text-[27px] text-[#F5F0E8]">
                {t('footer.follow')}
              </h3>

              <div className="mt-4 h-px w-11 bg-[#C6A15B]" />
            </div>

            <div className="space-y-5">

              {socialLinks.map((social) => {
                const Icon = social.icon;

                return (
                  <a
                    key={social.name}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={social.name}
                    className={`group flex w-fit items-center gap-4 text-[#C7BFB4] transition-all duration-300 hover:translate-x-1 ${social.color}`}
                  >
                    <span className="flex h-7 w-7 items-center justify-center">
                      <Icon
                        size={21}
                        aria-hidden="true"
                      />
                    </span>

                    <span className="text-[13px] tracking-wide">
                      {social.name}
                    </span>
                  </a>
                );
              })}

            </div>
          </div>

        </div>

        {/* Bottom Footer */}
        <div className="flex flex-col gap-4 border-t border-white/[0.08] py-6 sm:flex-row sm:items-center sm:justify-between">

          <p className="text-center text-[11px] text-[#77716A] sm:text-start">
            © {new Date().getFullYear()} {brandName} PARFUMS.
            <span className="ms-1">
              {t('footer.rights')}
            </span>
          </p>

          <p className="text-center text-[10px] uppercase tracking-[0.24em] text-[#8D795B]">
            {brandLine}
          </p>

        </div>

      </div>
    </footer>
  );
}
